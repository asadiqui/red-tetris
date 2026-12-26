import { MAX_PLAYERS_PER_ROOM, type BonusGameOverReason, type BonusMode, type PieceDescriptor, type PlayerSummary, type RoomPhase } from '@red-tetris/shared'
import { DomainError } from './domain-error.js'
import { Piece } from './piece.js'
import { Player } from './player.js'
import { normalizeRoomValue, validateOpaqueId } from './validation.js'

export interface PlayerDeparture {
  player: Player
  hostChanged: boolean
  host: Player | null
}

/** State for one named room. It has no transport, board, or randomizer behavior. */
export class Game {
  readonly room: string
  #players = new Map<string, Player>()
  #host: Player | null = null
  #phase: RoomPhase = 'waiting'
  #mode: BonusMode = 'classic'
  #roundId: string | null = null
  #roundPlayerCount = 0
  #winner: PlayerSummary | null = null
  #pieces: Piece[] = []

  constructor(room: string) {
    this.room = normalizeRoomValue(room, 'room')
  }

  get players(): Player[] {
    return [...this.#players.values()]
  }

  get host(): Player | null {
    return this.#host
  }

  get phase(): RoomPhase {
    return this.#phase
  }

  get mode(): BonusMode {
    return this.#mode
  }

  get roundId(): string | null {
    return this.#roundId
  }

  get roundPlayerCount(): number {
    return this.#roundPlayerCount
  }

  get winner(): PlayerSummary | null {
    return this.#winner ? { ...this.#winner } : null
  }

  get pieceSequence(): Piece[] {
    return [...this.#pieces]
  }

  /** Number of cached pieces without copying the sequence. */
  get pieceCount(): number {
    return this.#pieces.length
  }

  /** Change room mode as an authorized host while no round is running. */
  setMode(actorPlayerId: string, mode: unknown): BonusMode {
    this.#assertHost(actorPlayerId)
    if (mode !== 'classic' && mode !== 'increased_gravity' && mode !== 'score_rush') {
      throw new DomainError('BAD_REQUEST', 'Unsupported room mode')
    }
    if (this.#phase === 'running') {
      throw new DomainError('GAME_ALREADY_RUNNING', 'Room mode cannot change during a running round')
    }
    this.#mode = mode
    return this.#mode
  }

  addPlayer(player: Player): void {
    if (this.#phase === 'running') {
      throw new DomainError('ROOM_LOCKED', 'Players cannot join a running round')
    }
    if (player.room !== this.room || !player.connected) {
      throw new DomainError('BAD_REQUEST', 'Player must be connected and belong to this room')
    }
    if (this.#players.has(player.playerId)) {
      throw new DomainError('ALREADY_JOINED', 'Player is already a member of this room')
    }
    if (this.#players.size >= MAX_PLAYERS_PER_ROOM) {
      throw new DomainError('ROOM_FULL', `Room is full (maximum ${MAX_PLAYERS_PER_ROOM} players)`)
    }
    this.#players.set(player.playerId, player)
    if (this.#host === null) this.#setHost(player)
  }

  /** Remove a member and elect the earliest-joined connected survivor if needed. */
  removePlayer(playerId: string): PlayerDeparture {
    const player = this.#players.get(validateOpaqueId(playerId, 'playerId'))
    if (!player) throw new DomainError('NOT_IN_ROOM', 'Player is not a member of this room')

    const hostChanged = this.#host === player
    player.disconnect()
    this.#players.delete(player.playerId)
    if (hostChanged) this.#setHost(this.#players.values().next().value ?? null)
    return { player, hostChanged, host: this.#host }
  }

  /** Mark a connected member inactive but retain them in the room as a spectator. */
  eliminatePlayer(playerId: string): boolean {
    const player = this.#players.get(validateOpaqueId(playerId, 'playerId'))
    if (!player) throw new DomainError('NOT_IN_ROOM', 'Player is not a member of this room')
    if (this.#phase !== 'running') {
      throw new DomainError('GAME_NOT_RUNNING', 'Players can only be eliminated during a running round')
    }
    return player.eliminate()
  }

  startRound(actorPlayerId: string, roundId: string): void {
    if (this.#phase !== 'waiting') {
      throw new DomainError('GAME_ALREADY_RUNNING', 'Game cannot start outside the waiting phase')
    }
    this.#assertHost(actorPlayerId)
    this.#beginRound(roundId)
  }

  restartRound(actorPlayerId: string, roundId: string): void {
    if (this.#phase !== 'over') {
      throw new DomainError('GAME_NOT_OVER', 'Game can only restart after it is over')
    }
    this.#assertHost(actorPlayerId)
    this.#beginRound(roundId)
  }

  finishRound(reason: BonusGameOverReason, winnerPlayerId: string | null): void {
    if (this.#phase !== 'running') {
      throw new DomainError('GAME_NOT_RUNNING', 'Game is not running')
    }

    const activePlayers = this.players.filter((player) => player.active)
    let winner: Player | null = null
    if (winnerPlayerId !== null) {
      winner = this.#players.get(validateOpaqueId(winnerPlayerId, 'winnerPlayerId')) ?? null
      if (winner === null) {
        throw new DomainError('BAD_REQUEST', 'Winner must be a member of this room')
      }
    }

    const validResult = reason === 'last_player'
      ? activePlayers.length === 1 && activePlayers[0] === winner
      : reason === 'no_active_players'
        ? activePlayers.length === 0 && winner === null
        : reason === 'solo_top_out'
          ? this.#roundPlayerCount === 1 && activePlayers.length === 0 && winner === null
          : reason === 'highest_score'
            ? this.#mode === 'score_rush' && this.#roundPlayerCount >= 2 && activePlayers.length <= 1 && winner !== null
          : false
    if (!validResult) {
      throw new DomainError('BAD_REQUEST', 'Winner and game-over reason do not match the current room state')
    }

    this.#phase = 'over'
    this.#winner = winner?.toSummary() ?? null
  }

  appendPiece(descriptor: PieceDescriptor): Piece {
    if (this.#phase !== 'running' || this.#roundId === null) {
      throw new DomainError('GAME_NOT_RUNNING', 'Pieces can only be added during a running round')
    }
    const piece = new Piece(descriptor)
    if (piece.roundId !== this.#roundId) {
      throw new DomainError('ROUND_MISMATCH', 'Piece belongs to a different round')
    }
    if (piece.index !== this.#pieces.length) {
      throw new DomainError('BAD_REQUEST', 'Piece index must be the next index in the shared sequence')
    }
    this.#pieces.push(piece)
    return piece
  }

  pieceAt(index: number): Piece | null {
    if (!Number.isSafeInteger(index) || index < 0) {
      throw new DomainError('BAD_REQUEST', 'Piece index must be a non-negative safe integer')
    }
    return this.#pieces[index] ?? null
  }

  #assertHost(playerId: string): void {
    const id = validateOpaqueId(playerId, 'playerId')
    if (!this.#players.has(id)) throw new DomainError('NOT_IN_ROOM', 'Player is not a member of this room')
    if (this.#host?.playerId !== id) throw new DomainError('HOST_ONLY', 'Only the current host may control the round')
  }

  #beginRound(roundId: string): void {
    const nextRoundId = validateOpaqueId(roundId, 'roundId')
    if (nextRoundId === this.#roundId) {
      throw new DomainError('BAD_REQUEST', 'Each round must use a fresh roundId')
    }
    if (this.#players.size === 0) throw new DomainError('BAD_REQUEST', 'A round requires at least one connected player')
    for (const player of this.#players.values()) player.activateForRound()
    this.#roundId = nextRoundId
    this.#roundPlayerCount = this.#players.size
    this.#phase = 'running'
    this.#winner = null
    this.#pieces = []
  }

  #setHost(player: Player | null): void {
    if (this.#host) this.#host.setHost(false)
    this.#host = player
    if (player) player.setHost(true)
  }
}
