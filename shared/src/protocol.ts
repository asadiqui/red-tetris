/**
 * Compile-time shapes for the Red Tetris Socket.IO contract.
 *
 * Source of truth: docs/protocol.md (frozen 2026-12-08). Every type below names
 * the protocol section it mirrors. Do not add an event or field here that the
 * document does not define; change the document first, with both teammates.
 * Error codes are the exception: section 6 permits implementation-specific codes,
 * so a selected code may be added to `ErrorCode` and the fixtures once adopted,
 * without editing the protocol document.
 *
 * Types are erased at runtime. The server must still validate every incoming
 * payload; these types do not do that for it.
 */

// ---------------------------------------------------------------------------
// Vocabulary (sections 4, 5.3, 5.4, 6)
// ---------------------------------------------------------------------------

/** Section 4: room phases. */
export type RoomPhase = 'waiting' | 'running' | 'over'

/** Proposed Section 4 amendment: maximum connected members in a joinable room. */
export const MAX_PLAYERS_PER_ROOM = 5

/** Section 5.3: the seven tetromino types. */
export type PieceType = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z'

/** Section 5.3: clockwise quarter-turn count from the canonical shape. */
export type Rotation = 0 | 1 | 2 | 3

/** Section 5.2: why a round ended. */
export type GameOverReason = 'last_player' | 'no_active_players' | 'solo_top_out'

/** Section 5.1: why a player left. */
export type PlayerLeftReason = 'leave' | 'disconnect'

/** Section 5.6: why a player was eliminated. */
export type EliminationReason = 'top_out'

/**
 * Section 6: the minimum error codes every implementation must support. The union
 * is closed: add a concrete implementation-specific code here, and a fixture, only
 * when both teammates adopt it.
 */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'ALREADY_JOINED'
  | 'NOT_IN_ROOM'
  | 'ROOM_LOCKED'
  | 'ROOM_FULL'
  | 'HOST_ONLY'
  | 'GAME_ALREADY_RUNNING'
  | 'GAME_NOT_OVER'
  | 'GAME_NOT_RUNNING'
  | 'PLAYER_NOT_ACTIVE'
  | 'ROUND_MISMATCH'
  | 'INVALID_SPECTRUM'
  | 'INVALID_LINE_COUNT'
  | 'REQUEST_ID_REUSED'

/**
 * Section 5.4: ten column heights, each an integer 0-20. The tuple enforces the
 * length at compile time; the 0-20 range can only be checked at runtime.
 */
export type Spectrum = readonly [
  number, number, number, number, number,
  number, number, number, number, number,
]

/** Section 5.5: a single locked piece clears at most four rows. */
export type LineClearCount = 1 | 2 | 3 | 4

// ---------------------------------------------------------------------------
// Shared summaries (sections 5.1-5.3)
// ---------------------------------------------------------------------------

/** Section 5.2: the player summary used by start, restart and game over. */
export interface PlayerSummary {
  playerId: string
  playerName: string
}

/** Section 5.1: a room member as sent in join acknowledgements and notifications. */
export interface Player extends PlayerSummary {
  host: boolean
  active: boolean
}

/** Section 5.1: a member in the join acknowledgement roster. `null` = no spectrum published yet (render as ten zeros). */
export interface RoomPlayer extends Player {
  spectrum: Spectrum | null
}

/** Section 5.3: one entry of the shared per-round piece sequence. */
export interface PieceDescriptor {
  roundId: string
  index: number
  type: PieceType
  origin: { x: number; y: number }
  rotation: Rotation
}

// ---------------------------------------------------------------------------
// Acknowledgement envelope (section 2)
// ---------------------------------------------------------------------------

export interface AckSuccess<TData> {
  ok: true
  data: TData
}

export interface AckFailure {
  ok: false
  error: { code: ErrorCode; message: string }
}

export type Ack<TData> = AckSuccess<TData> | AckFailure

// ---------------------------------------------------------------------------
// Command payloads: client -> server (section 5)
//
// After `room:join`, no command carries a room or player ID. Identity and room
// scope come from the socket (section 2), so those fields must not appear below.
// ---------------------------------------------------------------------------

/** Section 2: every command except `piece:request` carries a 1-64 character `requestId`. */
export interface WithRequestId {
  requestId: string
}

/** Section 5.1 */
export interface RoomJoinPayload extends WithRequestId {
  room: string
  playerName: string
}

/** Section 5.1 */
export type RoomLeavePayload = WithRequestId

/** Section 5.2 */
export type GameStartPayload = WithRequestId

/** Section 5.2 */
export type GameRestartPayload = WithRequestId

/** Section 5.3: the only command with no `requestId`. `count` is an integer 1-16. */
export interface PieceRequestPayload {
  roundId: string
  fromIndex: number
  count: number
}

/** Section 5.4: `sequence` starts at 1 per player per round. */
export interface SpectrumUpdatePayload extends WithRequestId {
  roundId: string
  sequence: number
  heights: Spectrum
}

/** Section 5.5 */
export interface LinesClearedPayload extends WithRequestId {
  roundId: string
  eventId: string
  count: LineClearCount
}

/** Section 5.6 */
export interface TopOutPayload extends WithRequestId {
  roundId: string
  eventId: string
}

// ---------------------------------------------------------------------------
// Acknowledgement data: the `data` of a successful command response
// ---------------------------------------------------------------------------

/** Section 5.1 */
export interface RoomJoinData {
  room: string
  player: Player
  phase: RoomPhase
  roundId: string | null
  players: RoomPlayer[]
}

/** Section 5.1 */
export interface RoomLeaveData {
  room: string
}

/** Section 5.2: shared by `game:start` and `game:restart`. */
export interface GameRoundData {
  roundId: string
  players: PlayerSummary[]
}

/** Section 5.3 */
export interface PieceRequestData {
  pieces: PieceDescriptor[]
}

/**
 * Section 5.4 only defines the ignored case (`{ ignored: true }`, for a duplicate
 * or older sequence). What an accepted update returns is NOT specified by the
 * protocol. `ignored` is optional here as a placeholder so that an empty `data`
 * object compiles; this is an implementation choice pending joint agreement, not
 * a frozen contract detail. Callers must only rely on `ignored === true`.
 */
export interface SpectrumUpdateData {
  ignored?: true
}

/** Section 5.5 */
export interface LinesClearedData {
  penaltyCount: number
}

/**
 * Section 5.6 does not define success data for `player:topOut`. An empty object is
 * a placeholder pending joint agreement, not a frozen contract detail. Callers
 * must not read any field from it.
 */
export type TopOutData = Record<string, never>

// ---------------------------------------------------------------------------
// Notification payloads: server -> client (section 5)
// ---------------------------------------------------------------------------

/** Section 5.1 */
export interface RoomPlayerJoinedPayload {
  player: Player
}

/** Section 5.1 */
export interface RoomPlayerLeftPayload extends PlayerSummary {
  reason: PlayerLeftReason
}

/** Section 5.1 */
export type RoomHostChangedPayload = PlayerSummary

/** Section 5.2 */
export type GameStartedPayload = GameRoundData

/** Section 5.2 */
export type GameRestartedPayload = GameRoundData

/**
 * Section 5.2: `last_player` has a winner; `no_active_players` and `solo_top_out`
 * have `winner: null`. Discriminated on `reason` so other pairs do not compile.
 */
export type GameOverPayload =
  | { roundId: string; reason: 'last_player'; winner: PlayerSummary }
  | { roundId: string; reason: 'no_active_players' | 'solo_top_out'; winner: null }

/** Section 5.4 */
export interface SpectrumUpdatedPayload extends PlayerSummary {
  roundId: string
  sequence: number
  heights: Spectrum
}

/** Section 5.5 */
export interface PenaltyReceivedPayload {
  roundId: string
  fromPlayerId: string
  count: number
  indestructible: true
}

/** Section 5.6 */
export interface PlayerEliminatedPayload extends PlayerSummary {
  roundId: string
  reason: EliminationReason
}

// ---------------------------------------------------------------------------
// Socket.IO event maps
//
// Shaped for the generics of `Server<ClientToServerEvents, ServerToClientEvents>`
// and `Socket<ServerToClientEvents, ClientToServerEvents>`.
// ---------------------------------------------------------------------------

/** Section 2: a command is an event with an acknowledgement callback. */
type Command<TPayload, TData> = (payload: TPayload, ack: (response: Ack<TData>) => void) => void

export interface ClientToServerEvents {
  'room:join': Command<RoomJoinPayload, RoomJoinData>
  'room:leave': Command<RoomLeavePayload, RoomLeaveData>
  'game:start': Command<GameStartPayload, GameRoundData>
  'game:restart': Command<GameRestartPayload, GameRoundData>
  'piece:request': Command<PieceRequestPayload, PieceRequestData>
  'spectrum:update': Command<SpectrumUpdatePayload, SpectrumUpdateData>
  'game:linesCleared': Command<LinesClearedPayload, LinesClearedData>
  'player:topOut': Command<TopOutPayload, TopOutData>
}

/** Section 2: notifications have no acknowledgement. */
export interface ServerToClientEvents {
  'room:playerJoined': (payload: RoomPlayerJoinedPayload) => void
  'room:playerLeft': (payload: RoomPlayerLeftPayload) => void
  'room:hostChanged': (payload: RoomHostChangedPayload) => void
  'game:started': (payload: GameStartedPayload) => void
  'game:restarted': (payload: GameRestartedPayload) => void
  'game:over': (payload: GameOverPayload) => void
  'spectrum:updated': (payload: SpectrumUpdatedPayload) => void
  'penalty:received': (payload: PenaltyReceivedPayload) => void
  'player:eliminated': (payload: PlayerEliminatedPayload) => void
}

export type CommandName = keyof ClientToServerEvents
export type NotificationName = keyof ServerToClientEvents
