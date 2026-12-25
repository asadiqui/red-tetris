/**
 * Accepted bonus contract fixtures. Bonus event maps remain separate from the
 * mandatory event maps so the required default protocol is unchanged.
 */
import type {
  Ack,
  BonusClientToServerEvents,
  BonusGameOverPayload,
  BonusGameRoundData,
  BonusLinesClearedData,
  BonusMode,
  BonusServerToClientEvents,
  BonusRoomJoinData,
  LeaderboardErrorResponse,
  LeaderboardQuery,
  LeaderboardResponse,
  RoomModeData,
  RoomSetModePayload,
  ScoreUpdatedPayload,
  SoftDropData,
  SoftDropPayload,
} from '../src/index.ts'

const roundId = 'round-7'
const alice = { playerId: 'server-id-1', playerName: 'Alice' }
const bob = { playerId: 'server-id-2', playerName: 'Bob' }

// Lobby mode is set by the host and acknowledged/broadcast with the same value.
export const setModePayload = {
  requestId: 'mode-1',
  mode: 'increased_gravity',
} satisfies RoomSetModePayload

export const setModeAck = {
  ok: true,
  data: { mode: 'increased_gravity' },
} satisfies Ack<RoomModeData>

export const modeChanged = { mode: 'increased_gravity' } satisfies RoomModeData
export const typedModeChangedNotification: Parameters<BonusServerToClientEvents['room:modeChanged']>[0] = modeChanged

// Late joiners learn the current room mode; start/restart use that same mode.
export const bonusJoinAck = {
  ok: true,
  data: {
    room: 'red',
    player: { ...alice, host: false, active: true },
    phase: 'waiting',
    roundId: null,
    players: [
      { ...bob, host: true, active: true, spectrum: null },
      { ...alice, host: false, active: true, spectrum: null },
    ],
    mode: 'increased_gravity',
  },
} satisfies Ack<BonusRoomJoinData>

export const firstBonusJoinAck = {
  ok: true,
  data: {
    room: 'new-room',
    player: { ...alice, host: true, active: true },
    phase: 'waiting',
    roundId: null,
    players: [{ ...alice, host: true, active: true, spectrum: null }],
    mode: 'classic',
  },
} satisfies Ack<BonusRoomJoinData>

export const bonusStartAck = {
  ok: true,
  data: { roundId, players: [alice, bob], mode: 'increased_gravity' },
} satisfies Ack<BonusGameRoundData>

export const typedStartedNotification: Parameters<BonusServerToClientEvents['game:started']>[0] = {
  roundId,
  players: [alice, bob],
  mode: 'increased_gravity',
}

// Accepted 2-line clear: mandatory penalty is retained and score is server-derived.
export const bonusClearAck = {
  ok: true,
  data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 140 },
} satisfies Ack<BonusLinesClearedData>

export const scoreAwards = [
  { count: 1, scoreAwarded: 40 },
  { count: 2, scoreAwarded: 100 },
  { count: 3, scoreAwarded: 300 },
  { count: 4, scoreAwarded: 1200 },
] as const

export const scoreRushAwards = [
  { linesBefore: 9, count: 2, scoreAwarded: 100, levelAfter: 1 },
  { linesBefore: 10, count: 1, scoreAwarded: 80, levelAfter: 1 },
  { linesBefore: 90, count: 1, scoreAwarded: 400, levelAfter: 9 },
  { linesBefore: 100, count: 1, scoreAwarded: 440, levelAfter: 10 },
] as const

export const invalidLineCountAck = {
  ok: false,
  error: { code: 'INVALID_LINE_COUNT', message: 'Line count must be between 1 and 4.' },
} satisfies Ack<BonusLinesClearedData>

// An identical idempotent retry replays the same acknowledgement and score values.
export const duplicateBonusClearAck = {
  ok: true,
  data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 140 },
} satisfies Ack<BonusLinesClearedData>

export const scoreUpdated = {
  roundId,
  ...bob,
  scoreAwarded: 100,
  totalScore: 140,
} satisfies ScoreUpdatedPayload
export const typedScoreNotification: Parameters<BonusServerToClientEvents['score:updated']>[0] = scoreUpdated

// One successful soft-drop cell awards one unscaled point.
export const softDropPayload = {
  requestId: 'soft-request-1',
  roundId,
  eventId: 'soft-event-1',
} satisfies SoftDropPayload
export const softDropAck = {
  ok: true,
  data: { scoreAwarded: 1, totalScore: 141 },
} satisfies Ack<SoftDropData>
export const typedSoftDropCommand: Parameters<BonusClientToServerEvents['game:softDrop']>[0] = softDropPayload

// A Score Rush round with two or more players ends with the highest score as winner.
export const highestScoreGameOver = {
  roundId,
  reason: 'highest_score',
  winner: alice,
} satisfies BonusGameOverPayload
export const typedGameOver: Parameters<BonusServerToClientEvents['game:over']>[0] = highestScoreGameOver

// The query is parsed and range-checked at runtime; the wire value is text.
export const leaderboardQuery = { limit: '10' } satisfies LeaderboardQuery
export const scoreRushLeaderboardQuery = { mode: 'score_rush', limit: '50' } satisfies LeaderboardQuery
export const emptyLeaderboard: LeaderboardResponse = { entries: [] }
export const leaderboard: LeaderboardResponse = {
  entries: [
    { playerName: 'Bob', score: 400, completedAt: '2026-12-20T20:00:00.000Z', mode: 'classic' },
    { playerName: 'Alice', score: 400, completedAt: '2026-12-20T20:05:00.000Z', mode: 'classic' },
  ],
}

export const invalidModeAck = {
  ok: false,
  error: { code: 'BAD_REQUEST', message: 'Unsupported room mode.' },
} satisfies Ack<RoomModeData>

export const nonHostModeAck = {
  ok: false,
  error: { code: 'HOST_ONLY', message: 'Only the host can change room mode.' },
} satisfies Ack<RoomModeData>

export const runningModeAck = {
  ok: false,
  error: { code: 'GAME_ALREADY_RUNNING', message: 'Room mode cannot change during a round.' },
} satisfies Ack<RoomModeData>

export const invalidLeaderboardLimitResponse = {
  error: { code: 'BAD_REQUEST', message: 'limit must be an integer from 1 through 50.' },
} satisfies LeaderboardErrorResponse

export const leaderboardStorageErrorResponse = {
  error: { code: 'INTERNAL_ERROR', message: 'Unable to read the leaderboard.' },
} satisfies LeaderboardErrorResponse

export const leaderboardLimitBoundaries = [
  { query: undefined, expectedLimit: 10 },
  { query: '1', expectedLimit: 1 },
  { query: '50', expectedLimit: 50 },
] as const

// Invalid values and repeated limit keys all produce HTTP 400 BAD_REQUEST.
export const rejectedLeaderboardLimitQueries: readonly LeaderboardQuery[] = [
  { limit: '0' },
  { limit: '51' },
  { limit: '-1' },
  { limit: 'abc' },
  { limit: '1.5' },
  { limit: '' },
  { limit: ['1', '2'] },
]

// Without a mode the leaderboard is Classic; any other value than these is HTTP 400 BAD_REQUEST.
export const leaderboardModes = [
  { query: undefined, expectedMode: 'classic' },
  { query: 'classic', expectedMode: 'classic' },
  { query: 'increased_gravity', expectedMode: 'increased_gravity' },
  { query: 'score_rush', expectedMode: 'score_rush' },
] as const
export const rejectedLeaderboardModeQueries: readonly LeaderboardQuery[] = [
  { mode: 'turbo' },
  { mode: '' },
  { mode: ['classic', 'classic'] },
]

// Event maps give both implementations one typed source for command/notification arguments.
type BonusCommandArgs<E extends keyof BonusClientToServerEvents> = Parameters<BonusClientToServerEvents[E]>[0]
export const typedSetMode: BonusCommandArgs<'room:setMode'> = setModePayload
export const typedBonusModes: readonly BonusMode[] = ['classic', 'increased_gravity', 'score_rush']
