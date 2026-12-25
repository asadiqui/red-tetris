import type { PieceType } from '@red-tetris/shared'
import { createSelector } from '@reduxjs/toolkit'
import { lockPiece } from '../engine/board'
import type { PlayState } from './play'
import type { SessionPlayer } from './session'
import type { RootState } from './store'

export const isRoundActive = (play: PlayState): boolean =>
  play.roundId !== null && !play.toppedOut && !play.roundOver

export const selectIsPlaying = (state: RootState): boolean =>
  isRoundActive(state.play) && !state.play.paused

export const selectVisibleBoard = createSelector(
  [(state: RootState) => state.play.board, (state: RootState) => state.play.piece],
  (board, piece) => (piece === null ? board : lockPiece(board, piece)),
)

export const selectSelf = (state: RootState): SessionPlayer | null =>
  state.session.players.find((member) => member.playerId === state.session.playerId) ?? null

export const selectIsHost = (state: RootState): boolean => selectSelf(state)?.host ?? false

export const selectOpponents = createSelector(
  [(state: RootState) => state.session.players, (state: RootState) => state.session.playerId],
  (players, playerId) => players.filter((member) => member.playerId !== playerId),
)

export const selectNextPieceType = (state: RootState): PieceType | null =>
  state.play.buffer[0]?.type ?? null

export const selectOwnScore = (state: RootState): number => selectSelf(state)?.score ?? 0

export const selectRankedScores = createSelector(
  [
    (state: RootState) => state.session.players,
    (state: RootState) => state.session.gameOverReason,
    (state: RootState) => state.session.winner,
  ],
  (players, reason, winner) => {
    const topId = reason === 'highest_score' ? winner?.playerId : undefined
    const winnerFirst = (player: SessionPlayer) => (player.playerId === topId ? 0 : 1)
    return [...players].sort((a, b) => b.score - a.score || winnerFirst(a) - winnerFirst(b))
  },
)

export type Chase = {
  readonly chaserId: string
  readonly chaserName: string
  readonly leaderName: string | null
  readonly bestScore: number
  readonly pointsNeeded: number
}

export const selectChase = createSelector(
  [(state: RootState) => state.session, (state: RootState) => state.play.toppedOut],
  ({ mode, phase, players, playerId }, toppedOut): Chase | null => {
    if (mode !== 'score_rush' || phase !== 'running') return null
    const playing = players.filter(
      (player) => player.active && !(toppedOut && player.playerId === playerId),
    )
    if (playing.length !== 1) return null
    const [chaser] = playing
    const others = players.filter((player) => player !== chaser)
    const bestScore = Math.max(0, ...others.map((player) => player.score))
    const pointsNeeded = bestScore - chaser.score
    if (pointsNeeded <= 0) return null
    const leaders = others.filter((player) => player.score === bestScore)
    return {
      chaserId: chaser.playerId,
      chaserName: chaser.playerName,
      leaderName: leaders.length === 1 ? leaders[0].playerName : null,
      bestScore,
      pointsNeeded,
    }
  },
)
