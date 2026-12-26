import type {
  Ack,
  AckFailure,
  BonusClientToServerEvents,
  BonusGameOverPayload,
  BonusGameRoundData,
  BonusLinesClearedData,
  BonusMode,
  BonusRoomJoinData,
  BonusServerToClientEvents,
  RoomModeData,
  RoomSetModePayload,
  LineClearCount,
  PieceRequestData,
  PieceType,
  Spectrum,
} from '@red-tetris/shared'
import { createHash, randomInt, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { Server, type Socket } from 'socket.io'
import { DomainError, Game, Player } from './domain/index.js'
import { validateOpaqueId } from './domain/validation.js'
import type { CompletedRoundScore, ScoreStore } from './bonus/score-store.js'
import { scoreAwardForClear } from './bonus/scoring.js'

export type RuntimeClientEvents = BonusClientToServerEvents
export type RuntimeServerEvents = BonusServerToClientEvents
type ServerSocket = Socket<RuntimeClientEvents, RuntimeServerEvents>
type Membership = { game: Game; player: Player }
type RequestCacheEntry = { fingerprint: string; result: Promise<unknown> }
type AcceptedLineClear = { result: BonusLinesClearedData }
type PlayerRoundScore = { playerId: string; playerName: string; score: number; linesCleared: number }
type RoundScoreState = { roundId: string; mode: BonusMode; players: Map<string, PlayerRoundScore>; events: Map<string, Map<string, AcceptedLineClear>>; eliminatedOrder: Map<string, number>; nextEliminationOrder: number; persisted: boolean }

export type PieceTypePicker = () => PieceType

const transportRoom = (room: string) => `red-tetris:${room}`

function connectionAddress(socket: ServerSocket): string {
  // Render's Cloudflare edge supplies the single client address here; X-Forwarded-For is caller-controlled.
  const cloudflareAddress = socket.handshake.headers['cf-connecting-ip']
  if (typeof cloudflareAddress === 'string' && isIP(cloudflareAddress.trim())) {
    return cloudflareAddress.trim()
  }
  const socketAddress = socket.handshake.address.trim()
  return isIP(socketAddress) ? socketAddress : 'unknown-address'
}

const PIECE_TYPES: readonly PieceType[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z']
const MAX_PIECE_LOOKAHEAD = 64
const MAX_PIECES_PER_ROUND = 4096
export const MAX_CACHED_COMMANDS_PER_SOCKET = 16_384
export const MAX_LINE_CLEAR_EVENTS_PER_PLAYER_PER_ROUND = 4096
export const MAX_COMMANDS_PER_SECOND = 120
export const MAX_CONNECTIONS_PER_ADDRESS = 50
export const MAX_ACTIVE_ROOMS = 500

export interface ServerLimits {
  maxCommandsPerSecond: number
  maxConnectionsPerAddress: number
  maxRooms: number
}

export const DEFAULT_SERVER_LIMITS: Readonly<ServerLimits> = {
  maxCommandsPerSecond: MAX_COMMANDS_PER_SECOND,
  maxConnectionsPerAddress: MAX_CONNECTIONS_PER_ADDRESS,
  maxRooms: MAX_ACTIVE_ROOMS,
}
const topOutEventIds = new WeakMap<Game, Map<string, Set<string>>>()
const roundScores = new WeakMap<Game, RoundScoreState>()

function randomPieceType(): PieceType {
  return PIECE_TYPES[randomInt(PIECE_TYPES.length)]
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right))
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function failure(error: unknown): AckFailure {
  if (error instanceof DomainError) {
    return { ok: false, error: { code: error.code, message: error.message } }
  }
  return { ok: false, error: { code: 'BAD_REQUEST', message: 'Invalid command payload' } }
}

function validateRequestId(payload: unknown): asserts payload is { requestId: string } {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    throw new DomainError('BAD_REQUEST', 'Command payload must be an object')
  }
  const requestId = (payload as Record<string, unknown>).requestId
  if (typeof requestId !== 'string' || requestId.length < 1 || requestId.length > 64) {
    throw new DomainError('BAD_REQUEST', 'requestId must contain 1–64 characters')
  }
}

/** Registers room membership transport handlers while keeping room state in Game. */
export function registerRoomHandlers(
  io: Server<RuntimeClientEvents, RuntimeServerEvents>,
  scoreStore: ScoreStore,
  createPlayerId: () => string,
  createRoundId: () => string = randomUUID,
  pickPieceType: PieceTypePicker = randomPieceType,
  limits: Readonly<ServerLimits> = DEFAULT_SERVER_LIMITS,
): void {
  const games = new Map<string, Game>()
  const memberships = new Map<string, Membership>()
  const spectrumSequences = new WeakMap<Game, Map<string, number>>()
  const connectionsByAddress = new Map<string, number>()

  io.on('connection', (socket: ServerSocket) => {
    const address = connectionAddress(socket)
    const existingConnections = connectionsByAddress.get(address) ?? 0
    if (existingConnections >= limits.maxConnectionsPerAddress) {
      socket.disconnect(true)
      return
    }
    connectionsByAddress.set(address, existingConnections + 1)
    let rateWindowStartedAt = Date.now()
    let commandsInWindow = 0
    const rateLimited = () => {
      const now = Date.now()
      if (now - rateWindowStartedAt >= 1000 || now < rateWindowStartedAt) {
        rateWindowStartedAt = now
        commandsInWindow = 0
      }
      commandsInWindow += 1
      return commandsInWindow > limits.maxCommandsPerSecond
    }
    const requests = new Map<string, RequestCacheEntry>()

    const runCommand = <TData>(
      command: string,
      payload: unknown,
      ack: (response: Ack<TData>) => void,
      action: () => Promise<Ack<TData>>,
    ) => {
      if (typeof ack !== 'function') return
      if (rateLimited()) {
        ack(failure(new DomainError('BAD_REQUEST', 'Command rate limit exceeded')))
        return
      }
      let requestId: string
      try {
        validateRequestId(payload)
        requestId = payload.requestId
      } catch (error) {
        ack(failure(error))
        return
      }

      let fingerprint: string
      try {
        fingerprint = `${command}:${createHash('sha256').update(canonicalJson(payload)).digest('hex')}`
      } catch {
        ack(failure(new DomainError('BAD_REQUEST', 'Command payload is invalid')))
        return
      }
      const previous = requests.get(requestId)
      if (previous) {
        if (previous.fingerprint !== fingerprint) {
          ack({ ok: false, error: { code: 'REQUEST_ID_REUSED', message: 'requestId was already used for a different command' } })
          return
        }
        void previous.result.then((result) => ack(result as Ack<TData>))
        return
      }
      if (requests.size >= MAX_CACHED_COMMANDS_PER_SOCKET) {
        ack({ ok: false, error: { code: 'BAD_REQUEST', message: 'Per-connection command limit reached' } })
        return
      }

      const result = action().catch((error: unknown) => failure(error))
      requests.set(requestId, { fingerprint, result })
      void result.then((response) => ack(response))
    }

    socket.on('room:join', (payload, ack) => {
      runCommand('room:join', payload, ack, async () => {
        if (typeof payload.room !== 'string' || typeof payload.playerName !== 'string') {
          throw new DomainError('BAD_REQUEST', 'room and playerName must be strings')
        }
        if (memberships.has(socket.id)) {
          throw new DomainError('ALREADY_JOINED', 'Socket already belongs to a room')
        }

        const candidate = new Game(payload.room)
        const existingGame = games.get(candidate.room)
        if (!existingGame && games.size >= limits.maxRooms) {
          throw new DomainError('BAD_REQUEST', 'Server room capacity reached')
        }
        const game = existingGame ?? candidate
        const player = new Player({ playerId: createPlayerId(), playerName: payload.playerName, room: game.room })
        game.addPlayer(player)
        games.set(game.room, game)
        memberships.set(socket.id, { game, player })
        try {
          await socket.join(transportRoom(game.room))
        } catch (error) {
          memberships.delete(socket.id)
          game.removePlayer(player.playerId)
          if (game.players.length === 0) games.delete(game.room)
          throw error
        }

        const response: Ack<BonusRoomJoinData> = {
          ok: true,
          data: {
            room: game.room,
            player: toRoomPlayer(player),
            phase: game.phase,
            roundId: game.roundId,
            players: game.players.map(toRoomPlayer),
            mode: game.mode,
          },
        }
        socket.to(transportRoom(game.room)).emit('room:playerJoined', { player: toPlayer(player) })
        if (player.host) io.to(transportRoom(game.room)).emit('room:hostChanged', player.toSummary())
        return response
      })
    })

    socket.on('room:setMode', (payload, ack) => {
      runCommand('room:setMode', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')
        const mode = membership.game.setMode(membership.player.playerId, (payload as RoomSetModePayload).mode)
        const data: RoomModeData = { mode }
        io.to(transportRoom(membership.game.room)).emit('room:modeChanged', data)
        return { ok: true, data }
      })
    })

    socket.on('room:leave', (payload, ack) => {
      runCommand('room:leave', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')

        const { game, player } = membership
        const departure = game.removePlayer(player.playerId)
        memberships.delete(socket.id)
        const gameOver = finishRoundIfEnded(game, scoreStore)
        await socket.leave(transportRoom(game.room))
        if (game.players.length === 0) games.delete(game.room)
        io.to(transportRoom(game.room)).emit('room:playerLeft', {
          playerId: player.playerId,
          playerName: player.playerName,
          reason: 'leave',
        })
        if (departure.hostChanged && departure.host) {
          io.to(transportRoom(game.room)).emit('room:hostChanged', departure.host.toSummary())
        }
        if (gameOver) io.to(transportRoom(game.room)).emit('game:over', gameOver)
        return { ok: true, data: { room: game.room } }
      })
    })

    socket.on('game:start', (payload, ack) => {
      runCommand('game:start', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')
        const { game, player } = membership
        const roundId = createRoundId()
        game.startRound(player.playerId, roundId)
        spectrumSequences.set(game, new Map())
        topOutEventIds.set(game, new Map())
        beginScoreRound(game)
        const data: BonusGameRoundData = { roundId, players: game.players.filter((member) => member.active).map((member) => member.toSummary()), mode: game.mode }
        io.to(transportRoom(game.room)).emit('game:started', data)
        return { ok: true, data }
      })
    })

    socket.on('game:restart', (payload, ack) => {
      runCommand('game:restart', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')
        const { game, player } = membership
        const roundId = createRoundId()
        game.restartRound(player.playerId, roundId)
        spectrumSequences.set(game, new Map())
        topOutEventIds.set(game, new Map())
        beginScoreRound(game)
        const data: BonusGameRoundData = { roundId, players: game.players.filter((member) => member.active).map((member) => member.toSummary()), mode: game.mode }
        io.to(transportRoom(game.room)).emit('game:restarted', data)
        return { ok: true, data }
      })
    })

    socket.on('piece:request', (payload, ack) => {
      if (typeof ack !== 'function') return
      if (rateLimited()) {
        ack(failure(new DomainError('BAD_REQUEST', 'Command rate limit exceeded')))
        return
      }
      try {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')
        if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
          throw new DomainError('BAD_REQUEST', 'Piece request must be an object')
        }
        const request = payload as unknown as Record<string, unknown>
        const roundId = validateOpaqueId(request.roundId, 'roundId')
        const fromIndex = request.fromIndex
        const count = request.count
        if (!Number.isSafeInteger(fromIndex) || (fromIndex as number) < 0) {
          throw new DomainError('BAD_REQUEST', 'fromIndex must be a non-negative safe integer')
        }
        if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > 16) {
          throw new DomainError('BAD_REQUEST', 'count must be an integer from 1 through 16')
        }

        const { game } = membership
        if (game.phase !== 'running' || game.roundId === null) {
          throw new DomainError('GAME_NOT_RUNNING', 'Pieces can only be requested during a running round')
        }
        if (game.roundId !== roundId) {
          throw new DomainError('ROUND_MISMATCH', 'Piece request belongs to a different round')
        }
        if (!membership.player.active) {
          throw new DomainError('PLAYER_NOT_ACTIVE', 'Player has already been eliminated from this round')
        }

        const startIndex = fromIndex as number
        const endIndex = startIndex + (count as number)
        if (!Number.isSafeInteger(endIndex) || endIndex > MAX_PIECES_PER_ROUND) {
          throw new DomainError('BAD_REQUEST', `Requested piece range exceeds the ${MAX_PIECES_PER_ROUND}-piece round limit`)
        }
        let sequenceLength = game.pieceCount
        if (startIndex - sequenceLength > MAX_PIECE_LOOKAHEAD) {
          throw new DomainError('BAD_REQUEST', 'Requested index is too far past the cached sequence')
        }

        while (sequenceLength < endIndex) {
          game.appendPiece({
            roundId,
            index: sequenceLength,
            type: pickPieceType(),
            origin: { x: 3, y: 0 },
            rotation: 0,
          })
          sequenceLength += 1
        }

        const pieces = Array.from({ length: count as number }, (_, offset) => {
          const piece = game.pieceAt(startIndex + offset)
          if (!piece) throw new DomainError('BAD_REQUEST', 'Requested piece is unavailable')
          return piece.toDescriptor()
        })
        const response: Ack<PieceRequestData> = { ok: true, data: { pieces } }
        ack(response)
      } catch (error) {
        ack(failure(error))
      }
    })

    socket.on('spectrum:update', (payload, ack) => {
      runCommand('spectrum:update', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')
        const { game, player } = membership
        validateOpaqueId(payload.roundId, 'roundId')
        if (!Number.isSafeInteger(payload.sequence) || payload.sequence < 1) {
          throw new DomainError('BAD_REQUEST', 'sequence must be a positive safe integer')
        }
        if (!Array.isArray(payload.heights) || payload.heights.length !== 10
          || Array.from(payload.heights).some((height) => !Number.isInteger(height) || height < 0 || height > 20)) {
          throw new DomainError('INVALID_SPECTRUM', 'Spectrum must contain ten integer heights from 0 through 20')
        }
        if (game.phase !== 'running' || game.roundId === null) {
          throw new DomainError('GAME_NOT_RUNNING', 'Spectrum can only be updated during a running round')
        }
        if (game.roundId !== payload.roundId) {
          throw new DomainError('ROUND_MISMATCH', 'Spectrum belongs to a different round')
        }
        if (!player.active) throw new DomainError('PLAYER_NOT_ACTIVE', 'Eliminated players cannot publish a spectrum')

        const sequences = spectrumSequences.get(game) ?? new Map<string, number>()
        const previousSequence = sequences.get(player.playerId) ?? 0
        if (payload.sequence <= previousSequence) {
          return { ok: true, data: { ignored: true as const } }
        }
        sequences.set(player.playerId, payload.sequence)
        spectrumSequences.set(game, sequences)
        socket.to(transportRoom(game.room)).emit('spectrum:updated', {
          roundId: payload.roundId,
          ...player.toSummary(),
          sequence: payload.sequence,
          heights: [...payload.heights] as unknown as Spectrum,
        })
        return { ok: true, data: {} }
      })
    })

    socket.on('game:linesCleared', (payload, ack) => {
      runCommand('game:linesCleared', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')
        const { game, player } = membership
        validateOpaqueId(payload.roundId, 'roundId')
        validateOpaqueId(payload.eventId, 'eventId')
        if (!Number.isInteger(payload.count) || payload.count < 1 || payload.count > 4) {
          throw new DomainError('INVALID_LINE_COUNT', 'Cleared line count must be an integer from 1 through 4')
        }
        const scoreState = roundScores.get(game)
        const playerEvents = scoreState?.roundId === payload.roundId
          ? scoreState.events.get(player.playerId) ?? new Map<string, AcceptedLineClear>()
          : undefined
        if (game.phase !== 'running' || game.roundId === null) {
          const previous = game.roundId === payload.roundId ? playerEvents?.get(payload.eventId) : undefined
          if (previous) {
            return { ok: true, data: previous.result }
          }
          throw new DomainError('GAME_NOT_RUNNING', 'Lines can only be reported during a running round')
        }
        if (game.roundId !== payload.roundId) {
          throw new DomainError('ROUND_MISMATCH', 'Line clear belongs to a different round')
        }
        if (!scoreState || !playerEvents) {
          throw new DomainError('ROUND_MISMATCH', 'Line clear belongs to a different round')
        }
        const previous = playerEvents.get(payload.eventId)
        if (previous) {
          return { ok: true, data: previous.result }
        }
        if (!player.active) throw new DomainError('PLAYER_NOT_ACTIVE', 'Eliminated players cannot report line clears')
        if (playerEvents.size >= MAX_LINE_CLEAR_EVENTS_PER_PLAYER_PER_ROUND) {
          throw new DomainError('BAD_REQUEST', 'Per-player line-clear event limit reached for this round')
        }

        const count = payload.count as LineClearCount
        const penaltyCount = Math.max(0, count - 1)
        const playerScore = scoreState.players.get(player.playerId)
        if (!playerScore) throw new DomainError('BAD_REQUEST', 'Player was not part of this round')
        const scoreAwarded = scoreAwardForClear(count, playerScore.linesCleared, scoreState.mode)
        playerScore.score += scoreAwarded
        playerScore.linesCleared += count
        const result = { penaltyCount, scoreAwarded, totalScore: playerScore.score }
        playerEvents.set(payload.eventId, { result })
        scoreState.events.set(player.playerId, playerEvents)
        if (penaltyCount > 0) {
          for (const [socketId, recipient] of memberships) {
            if (recipient.game !== game || !recipient.player.active || recipient.player === player) continue
            io.to(socketId).emit('penalty:received', {
              roundId: payload.roundId,
              fromPlayerId: player.playerId,
              count: penaltyCount,
              indestructible: true,
            })
          }
        }
        io.to(transportRoom(game.room)).emit('score:updated', {
          roundId: payload.roundId,
          playerId: player.playerId,
          playerName: player.playerName,
          scoreAwarded,
          totalScore: playerScore.score,
        })
        const gameOver = scoreState.mode === 'score_rush' && game.roundPlayerCount >= 2
          ? finishRoundIfEnded(game, scoreStore)
          : null
        if (gameOver) io.to(transportRoom(game.room)).emit('game:over', gameOver)
        return { ok: true, data: result }
      })
    })

    socket.on('player:topOut', (payload, ack) => {
      runCommand('player:topOut', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')
        const { game, player } = membership
        validateOpaqueId(payload.roundId, 'roundId')
        validateOpaqueId(payload.eventId, 'eventId')
        const sameRound = game.roundId === payload.roundId
        const playerEventIds = sameRound ? topOutEventIds.get(game)?.get(player.playerId) : undefined
        if (playerEventIds?.has(payload.eventId)) return { ok: true, data: {} }
        if (game.phase !== 'running') {
          throw new DomainError('GAME_NOT_RUNNING', 'Top-out can only be reported during a running round')
        }
        if (!sameRound) {
          throw new DomainError('ROUND_MISMATCH', 'Top-out belongs to a different round')
        }
        if (!player.active) {
          throw new DomainError('PLAYER_NOT_ACTIVE', 'Player has already been eliminated from this round')
        }

        game.eliminatePlayer(player.playerId)
        const events = topOutEventIds.get(game) ?? new Map<string, Set<string>>()
        const eventsForPlayer = events.get(player.playerId) ?? new Set<string>()
        eventsForPlayer.add(payload.eventId)
        events.set(player.playerId, eventsForPlayer)
        topOutEventIds.set(game, events)
        const scoreState = roundScores.get(game)
        if (scoreState?.roundId === payload.roundId) {
          scoreState.nextEliminationOrder += 1
          scoreState.eliminatedOrder.set(player.playerId, scoreState.nextEliminationOrder)
        }
        io.to(transportRoom(game.room)).emit('player:eliminated', {
          roundId: payload.roundId,
          ...player.toSummary(),
          reason: 'top_out',
        })
        const gameOver = finishRoundIfEnded(game, scoreStore, true)
        if (gameOver) io.to(transportRoom(game.room)).emit('game:over', gameOver)
        return { ok: true, data: {} }
      })
    })

    socket.on('disconnect', () => {
      const remainingConnections = (connectionsByAddress.get(address) ?? 1) - 1
      if (remainingConnections <= 0) connectionsByAddress.delete(address)
      else connectionsByAddress.set(address, remainingConnections)
      const membership = memberships.get(socket.id)
      if (!membership) return
      const { game, player } = membership
      const departure = game.removePlayer(player.playerId)
      memberships.delete(socket.id)
      if (game.players.length === 0) games.delete(game.room)
      io.to(transportRoom(game.room)).emit('room:playerLeft', {
        playerId: player.playerId,
        playerName: player.playerName,
        reason: 'disconnect',
      })
      if (departure.hostChanged && departure.host) {
        io.to(transportRoom(game.room)).emit('room:hostChanged', departure.host.toSummary())
      }
      const gameOver = finishRoundIfEnded(game, scoreStore)
      if (gameOver) io.to(transportRoom(game.room)).emit('game:over', gameOver)
    })
  })
}

function beginScoreRound(game: Game): void {
  if (game.roundId === null) throw new Error('Cannot initialize scores without a current round')
  roundScores.set(game, {
    roundId: game.roundId,
    mode: game.mode,
    players: new Map(game.players.map((player) => [player.playerId, {
      playerId: player.playerId,
      playerName: player.playerName,
      score: 0,
      linesCleared: 0,
    }])),
    events: new Map(),
    eliminatedOrder: new Map(),
    nextEliminationOrder: 0,
    persisted: false,
  })
}

function finishRoundIfEnded(game: Game, scoreStore: ScoreStore, soloTopOut = false): BonusGameOverPayload | null {
  const roundId = game.roundId
  if (game.phase !== 'running' || roundId === null) return null
  const activePlayers = game.players.filter((player) => player.active)

  const scoreState = roundScores.get(game)
  if (scoreState?.roundId === roundId && scoreState.mode === 'score_rush' && game.roundPlayerCount >= 2) {
    if (activePlayers.length >= 2) return null

    let winner: Player | null = null
    if (activePlayers.length === 1) {
      const candidate = activePlayers[0]!
      const candidateScore = scoreState.players.get(candidate.playerId)?.score ?? 0
      const bestOtherScore = game.players
        .filter((player) => player !== candidate)
        .reduce((best, player) => Math.max(best, scoreState.players.get(player.playerId)?.score ?? 0), -1)
      if (bestOtherScore > candidateScore) return null
      winner = candidate
    } else if (game.players.length > 0) {
      winner = game.players.reduce((best, player) => {
        if (best === null) return player
        const playerScore = scoreState.players.get(player.playerId)?.score ?? 0
        const bestScore = scoreState.players.get(best.playerId)?.score ?? 0
        if (playerScore > bestScore) return player
        if (playerScore < bestScore) return best
        return (scoreState.eliminatedOrder.get(player.playerId) ?? 0) >
          (scoreState.eliminatedOrder.get(best.playerId) ?? 0)
          ? player
          : best
      }, null as Player | null)
    }

    if (winner) {
      game.finishRound('highest_score', winner.playerId)
      persistRoundScores(game, roundId, scoreStore)
      return { roundId, reason: 'highest_score', winner: winner.toSummary() }
    }

    // An empty room has no recipient for game:over, but completed results still persist.
    game.finishRound('no_active_players', null)
    persistRoundScores(game, roundId, scoreStore)
    return null
  }

  if (activePlayers.length > 1) return null

  const reason = activePlayers.length === 1
    ? 'last_player'
    : soloTopOut && game.roundPlayerCount === 1
      ? 'solo_top_out'
      : 'no_active_players'
  const winnerId = reason === 'last_player' ? activePlayers[0].playerId : null
  game.finishRound(reason, winnerId)
  persistRoundScores(game, roundId, scoreStore)
  return reason === 'last_player'
    ? { roundId, reason, winner: activePlayers[0].toSummary() }
    : { roundId, reason, winner: null }
}

function persistRoundScores(game: Game, roundId: string, scoreStore: ScoreStore): void {
  const scoreState = roundScores.get(game)
  if (scoreState && !scoreState.persisted) {
    scoreState.persisted = true
    const completedAt = new Date().toISOString()
    const entries: CompletedRoundScore[] = [...scoreState.players.values()].map((player) => ({
      roundId,
      playerId: player.playerId,
      playerName: player.playerName,
      score: player.score,
      completedAt,
      mode: scoreState.mode,
    }))
    void Promise.resolve()
      .then(() => scoreStore.recordCompletedRound(entries))
      .catch((error: unknown) => {
        process.stderr.write(`Failed to persist completed round scores: ${error instanceof Error ? error.message : String(error)}\n`)
      })
  }
}

function toRoomPlayer(player: Player) {
  return { ...player.toSummary(), host: player.host, active: player.active, spectrum: null }
}

function toPlayer(player: Player) {
  return { ...player.toSummary(), host: player.host, active: player.active }
}
