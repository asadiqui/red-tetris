/** Proposed Bonus A1 shapes that must be rejected by TypeScript. */
import type {
  BonusClientToServerEvents,
  BonusGameOverPayload,
  BonusGameRoundData,
  BonusLinesClearedData,
  BonusMode,
  GameOverPayload,
  LeaderboardEntry,
  RoomSetModePayload,
  ScoreUpdatedPayload,
  SoftDropData,
  SoftDropPayload,
} from '../src/index.ts'

// @ts-expect-error unsupported modes are not part of the shared contract
const invalidMode: BonusMode = 'turbo'

// @ts-expect-error a mode change requires the agreed mode field
const missingMode: RoomSetModePayload = { requestId: 'mode-2' }

// @ts-expect-error a round response must report the selected mode
const missingRoundMode: BonusGameRoundData = { roundId: 'round-8', players: [] }

// @ts-expect-error a bonus line-clear acknowledgement retains penaltyCount and adds both score fields
const missingScoreFields: BonusLinesClearedData = { penaltyCount: 1 }

// @ts-expect-error score notifications require round identity and both score values
const incompleteScoreUpdate: ScoreUpdatedPayload = { playerId: 'p-1', playerName: 'Alice', roundId: 'r-1' }

// @ts-expect-error soft-drop commands require both round and event identity
const incompleteSoftDrop: SoftDropPayload = { requestId: 'soft-1', roundId: 'r-1' }

// @ts-expect-error a soft-drop acknowledgement always awards exactly one point
const invalidSoftDropAward: SoftDropData = { scoreAwarded: 2, totalScore: 20 }

const invalidLeaderboardMode: LeaderboardEntry = {
  playerName: 'Alice',
  score: 100,
  completedAt: '2026-12-20T20:00:00.000Z',
  // @ts-expect-error persisted leaderboard entries must use a supported mode
  mode: 'invisible',
}

// @ts-expect-error highest_score always names a winner
const highestScoreWithoutWinner: BonusGameOverPayload = { roundId: 'r-1', reason: 'highest_score', winner: null }

const mandatoryHighestScore: GameOverPayload = {
  roundId: 'r-1',
  // @ts-expect-error highest_score is not part of the mandatory contract
  reason: 'highest_score',
  winner: { playerId: 'p-1', playerName: 'Alice' },
}

// @ts-expect-error commands outside the proposed contract are not accepted
type UnknownBonusCommand = BonusClientToServerEvents['game:teleport']

void invalidMode
void missingMode
void missingRoundMode
void missingScoreFields
void incompleteScoreUpdate
void incompleteSoftDrop
void invalidSoftDropAward
void invalidLeaderboardMode
void highestScoreWithoutWinner
void mandatoryHighestScore
void (undefined as unknown as UnknownBonusCommand)
