/**
 * Positive fixtures: the contract examples from docs/protocol.md sections 5 and 7,
 * written as typed values. If a type drifts from the document, these stop compiling.
 *
 * Section 7 fixture 6 (room isolation) is about who receives a notification, not
 * about payload shape, so it is not representable here and needs server tests.
 */
import type {
  Ack,
  ClientToServerEvents,
  GameOverPayload,
  GameRoundData,
  LinesClearedData,
  LinesClearedPayload,
  PenaltyReceivedPayload,
  PieceRequestData,
  PieceRequestPayload,
  PlayerEliminatedPayload,
  RoomHostChangedPayload,
  RoomJoinData,
  RoomJoinPayload,
  RoomPlayerLeftPayload,
  SpectrumUpdatePayload,
  SpectrumUpdatedPayload,
  TopOutPayload,
} from '../src/index.ts'

const alice = { playerId: 'server-id-1', playerName: 'Alice' }
const bob = { playerId: 'server-id-2', playerName: 'Bob' }
const roundId = 'round-opaque-id'

// Section 5.1: join acknowledgement for the first player, who becomes host.
export const joinPayload = {
  requestId: 'join-1',
  room: 'red',
  playerName: 'Alice',
} satisfies RoomJoinPayload

export const joinAck = {
  ok: true,
  data: {
    room: 'red',
    player: { ...alice, host: true, active: true },
    phase: 'waiting',
    roundId: null,
    players: [{ ...alice, host: true, active: true, spectrum: null }],
  },
} satisfies Ack<RoomJoinData>

// Section 7 fixture 5: joining a running room fails with ROOM_LOCKED.
export const lateJoinAck = {
  ok: false,
  error: { code: 'ROOM_LOCKED', message: 'A round is running in this room.' },
} satisfies Ack<RoomJoinData>

// Section 7 fixture 9: a sixth member is rejected without changing the room roster.
export const fullRoomJoinAck = {
  ok: false,
  error: { code: 'ROOM_FULL', message: 'Room is full (maximum 5 players).' },
} satisfies Ack<RoomJoinData>

// Section 7 fixture 1: solo start, piece request, top-out, game over without a winner.
export const soloStartAck = {
  ok: true,
  data: { roundId, players: [alice] },
} satisfies Ack<GameRoundData>

export const pieceRequest = { roundId, fromIndex: 0, count: 1 } satisfies PieceRequestPayload

export const soloTopOut = {
  requestId: 'topout-alice-1',
  roundId,
  eventId: 'alice-topout-1',
} satisfies TopOutPayload

export const soloGameOver = {
  roundId,
  winner: null,
  reason: 'solo_top_out',
} satisfies GameOverPayload

// Section 7 fixture 2: two players get identical descriptors for the same indices.
export const firstTwoPieces = {
  ok: true,
  data: {
    pieces: [
      { roundId, index: 0, type: 'O', origin: { x: 3, y: 0 }, rotation: 0 },
      { roundId, index: 1, type: 'I', origin: { x: 3, y: 0 }, rotation: 0 },
    ],
  },
} satisfies Ack<PieceRequestData>

// Section 7 fixture 3: one cleared line gives no penalty, two give one.
export const clearOne = {
  requestId: 'clear-alice-1',
  roundId,
  eventId: 'alice-clear-1',
  count: 1,
} satisfies LinesClearedPayload

export const clearOneAck = { ok: true, data: { penaltyCount: 0 } } satisfies Ack<LinesClearedData>

export const clearTwo = {
  requestId: 'clear-alice-2',
  roundId,
  eventId: 'alice-clear-2',
  count: 2,
} satisfies LinesClearedPayload

export const clearTwoAck = { ok: true, data: { penaltyCount: 1 } } satisfies Ack<LinesClearedData>

export const penaltyForBob = {
  roundId,
  fromPlayerId: alice.playerId,
  count: 1,
  indestructible: true,
} satisfies PenaltyReceivedPayload

// Section 5.4: spectrum command and its relayed notification.
export const spectrumUpdate = {
  requestId: 'spectrum-alice-4',
  roundId,
  sequence: 4,
  heights: [0, 2, 5, 8, 10, 7, 3, 1, 0, 0],
} satisfies SpectrumUpdatePayload

export const spectrumUpdated = {
  roundId,
  ...alice,
  sequence: 4,
  heights: [0, 2, 5, 8, 10, 7, 3, 1, 0, 0],
} satisfies SpectrumUpdatedPayload

// Section 5.4: an older sequence is acknowledged as ignored.
export const spectrumIgnoredAck = { ok: true, data: { ignored: true } } satisfies Ack<{ ignored?: true }>

// Section 7 fixture 4: host migration after Alice disconnects.
export const aliceLeft = { ...alice, reason: 'disconnect' } satisfies RoomPlayerLeftPayload
export const bobIsHost = bob satisfies RoomHostChangedPayload

// Section 5.2: a round with every player gone ends without a winner.
export const noActivePlayersOver = {
  roundId,
  winner: null,
  reason: 'no_active_players',
} satisfies GameOverPayload

// Section 7 fixture 7: refresh during a running round leaves Bob as the winner.
export const bobWins = {
  roundId,
  winner: bob,
  reason: 'last_player',
} satisfies GameOverPayload

// Section 5.6 / section 7 fixture 8: elimination notification.
export const aliceEliminated = {
  roundId,
  ...alice,
  reason: 'top_out',
} satisfies PlayerEliminatedPayload

// The event map accepts these values as real handler arguments.
type CommandArgs<E extends keyof ClientToServerEvents> = Parameters<ClientToServerEvents[E]>[0]
export const typedJoin: CommandArgs<'room:join'> = joinPayload
export const typedPieceRequest: CommandArgs<'piece:request'> = pieceRequest
