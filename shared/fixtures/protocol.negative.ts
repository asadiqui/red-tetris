/**
 * Negative fixtures: every line marked `@ts-expect-error` must fail to compile.
 * If one starts compiling, `tsc` reports an unused directive and the check fails,
 * so a loosened type cannot slip through unnoticed.
 */
import type {
  Ack,
  ClientToServerEvents,
  GameOverPayload,
  LinesClearedPayload,
  PenaltyReceivedPayload,
  PieceRequestPayload,
  RoomJoinData,
  RoomJoinPayload,
  ServerToClientEvents,
  SpectrumUpdatePayload,
  TopOutPayload,
} from '../src/index.ts'

// Missing fields are rejected.
// @ts-expect-error requestId is required on every command except piece:request
export const joinWithoutRequestId: RoomJoinPayload = { room: 'red', playerName: 'Alice' }

// @ts-expect-error playerName is required
export const joinWithoutName: RoomJoinPayload = { requestId: 'join-1', room: 'red' }

// @ts-expect-error roundId is required for round-scoped commands
export const topOutWithoutRound: TopOutPayload = { requestId: 'r', eventId: 'e' }

// @ts-expect-error eventId is required for idempotent line clears
export const clearWithoutEventId: LinesClearedPayload = { requestId: 'r', roundId: 'x', count: 2 }

// piece:request is a pure read and carries no requestId, but still needs all three fields.
// @ts-expect-error count is required
export const pieceWithoutCount: PieceRequestPayload = { roundId: 'x', fromIndex: 0 }

// Invalid values are rejected where the type can express the rule.
// @ts-expect-error a single piece clears at most four rows
export const clearFive: LinesClearedPayload = { requestId: 'r', roundId: 'x', eventId: 'e', count: 5 }

// @ts-expect-error a clear reports at least one row
export const clearZero: LinesClearedPayload = { requestId: 'r', roundId: 'x', eventId: 'e', count: 0 }

export const shortSpectrum: SpectrumUpdatePayload = {
  requestId: 'r',
  roundId: 'x',
  sequence: 1,
  // @ts-expect-error a spectrum has exactly ten heights
  heights: [0, 0, 0],
}

export const longSpectrum: SpectrumUpdatePayload = {
  requestId: 'r',
  roundId: 'x',
  sequence: 1,
  // @ts-expect-error a spectrum has exactly ten heights
  heights: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
}

// Identity comes from the socket after join: later commands must not carry room or player IDs.
export const topOutWithPlayerId: TopOutPayload = {
  requestId: 'r',
  roundId: 'x',
  eventId: 'e',
  // @ts-expect-error clients never supply a player ID after join
  playerId: 'server-id-1',
}

export const clearWithPenaltyCount: LinesClearedPayload = {
  requestId: 'r',
  roundId: 'x',
  eventId: 'e',
  count: 2,
  // @ts-expect-error penaltyCount is computed by the server, never sent by the client
  penaltyCount: 1,
}

// Closed vocabularies reject unknown values.
// @ts-expect-error 'draw' is not a game-over reason
export const badReason: GameOverPayload = { roundId: 'x', winner: null, reason: 'draw' }

// Section 5.2: winner and reason must agree.
// @ts-expect-error last_player requires a winner
export const lastPlayerWithoutWinner: GameOverPayload = { roundId: 'x', winner: null, reason: 'last_player' }

// @ts-expect-error no_active_players has no winner
export const noActivePlayersWithWinner: GameOverPayload = {
  roundId: 'x',
  winner: { playerId: 'p', playerName: 'Bob' },
  reason: 'no_active_players',
}

// @ts-expect-error solo_top_out has no winner
export const soloTopOutWithWinner: GameOverPayload = {
  roundId: 'x',
  winner: { playerId: 'p', playerName: 'Bob' },
  reason: 'solo_top_out',
}

export const badPiece: PenaltyReceivedPayload = {
  roundId: 'x',
  fromPlayerId: 'p',
  count: 1,
  // @ts-expect-error penalty rows are always indestructible
  indestructible: false,
}

// @ts-expect-error 'paused' is not a room phase
export const badPhase: RoomJoinData['phase'] = 'paused'

// Section 6 allows implementation-specific codes, so a new string code is accepted
// (see the positive fixtures). Only non-string codes are rejected.
// @ts-expect-error an error code is a string
export const badError: Ack<RoomJoinData> = { ok: false, error: { code: 42, message: 'x' } }

// The acknowledgement envelope cannot mix the success and failure shapes.
// @ts-expect-error a failure has no data
export const failureWithData: Ack<RoomJoinData> = { ok: false, data: {} }

// Event maps only know the documented event names.
// @ts-expect-error 'action' is the boilerplate event and is not part of this contract
export type BoilerplateEvent = ClientToServerEvents['action']
// @ts-expect-error not a server notification
export type UnknownNotification = ServerToClientEvents['game:paused']
