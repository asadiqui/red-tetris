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
  [(state: RootState) => state.session.players],
  (players) => [...players].sort((a, b) => b.score - a.score),
)
