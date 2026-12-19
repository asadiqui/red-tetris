import type {
  Ack,
  AckFailure,
  ClientToServerEvents,
  GameOverPayload,
  PieceRequestData,
  PieceType,
  RoomJoinData,
  ServerToClientEvents,
} from '@red-tetris/shared'
import { randomInt, randomUUID } from 'node:crypto'
import { Server, type Socket } from 'socket.io'
import { DomainError, Game, Player } from './domain/index.js'
import { validateOpaqueId } from './domain/validation.js'

type ServerSocket = Socket<ClientToServerEvents, ServerToClientEvents>
type Membership = { game: Game; player: Player }
type RequestCacheEntry = { fingerprint: string; result: Promise<unknown> }

export type PieceTypePicker = () => PieceType

const transportRoom = (room: string) => `red-tetris:${room}`
const PIECE_TYPES: readonly PieceType[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z']
const MAX_PIECE_LOOKAHEAD = 64
const MAX_PIECES_PER_ROUND = 4096
const topOutEventIds = new WeakMap<Game, Map<string, Set<string>>>()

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
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  createPlayerId: () => string,
  createRoundId: () => string = randomUUID,
  pickPieceType: PieceTypePicker = randomPieceType,
): void {
  const games = new Map<string, Game>()
  const memberships = new Map<string, Membership>()

  io.on('connection', (socket: ServerSocket) => {
    const requests = new Map<string, RequestCacheEntry>()

    const runCommand = <TData>(
      command: string,
      payload: unknown,
      ack: (response: Ack<TData>) => void,
      action: () => Promise<Ack<TData>>,
    ) => {
      if (typeof ack !== 'function') return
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
        fingerprint = `${command}:${canonicalJson(payload)}`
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
        const game = games.get(candidate.room) ?? candidate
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

        const response: Ack<RoomJoinData> = {
          ok: true,
          data: {
            room: game.room,
            player: toRoomPlayer(player),
            phase: game.phase,
            roundId: game.roundId,
            players: game.players.map(toRoomPlayer),
          },
        }
        socket.to(transportRoom(game.room)).emit('room:playerJoined', { player: toPlayer(player) })
        if (player.host) io.to(transportRoom(game.room)).emit('room:hostChanged', player.toSummary())
        return response
      })
    })

    socket.on('room:leave', (payload, ack) => {
      runCommand('room:leave', payload, ack, async () => {
        const membership = memberships.get(socket.id)
        if (!membership) throw new DomainError('NOT_IN_ROOM', 'Socket does not belong to a room')

        const { game, player } = membership
        const departure = game.removePlayer(player.playerId)
        memberships.delete(socket.id)
        const gameOver = finishRoundIfEnded(game)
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
        topOutEventIds.set(game, new Map())
        const data = { roundId, players: game.players.filter((member) => member.active).map((member) => member.toSummary()) }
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
        topOutEventIds.set(game, new Map())
        const data = { roundId, players: game.players.filter((member) => member.active).map((member) => member.toSummary()) }
        io.to(transportRoom(game.room)).emit('game:restarted', data)
        return { ok: true, data }
      })
    })

    socket.on('piece:request', (payload, ack) => {
      if (typeof ack !== 'function') return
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
        io.to(transportRoom(game.room)).emit('player:eliminated', {
          roundId: payload.roundId,
          ...player.toSummary(),
          reason: 'top_out',
        })
        const gameOver = finishRoundIfEnded(game, true)
        if (gameOver) io.to(transportRoom(game.room)).emit('game:over', gameOver)
        return { ok: true, data: {} }
      })
    })

    socket.on('disconnect', () => {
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
      const gameOver = finishRoundIfEnded(game)
      if (gameOver) io.to(transportRoom(game.room)).emit('game:over', gameOver)
    })
  })
}

function finishRoundIfEnded(game: Game, soloTopOut = false): GameOverPayload | null {
  const roundId = game.roundId
  if (game.phase !== 'running' || roundId === null) return null
  const activePlayers = game.players.filter((player) => player.active)
  if (activePlayers.length > 1) return null

  const reason = activePlayers.length === 1
    ? 'last_player'
    : soloTopOut && game.roundPlayerCount === 1
      ? 'solo_top_out'
      : 'no_active_players'
  const winnerId = reason === 'last_player' ? activePlayers[0].playerId : null
  game.finishRound(reason, winnerId)
  return reason === 'last_player'
    ? { roundId, reason, winner: activePlayers[0].toSummary() }
    : { roundId, reason, winner: null }
}

function toRoomPlayer(player: Player) {
  return { ...player.toSummary(), host: player.host, active: player.active, spectrum: null }
}

function toPlayer(player: Player) {
  return { ...player.toSummary(), host: player.host, active: player.active }
}
