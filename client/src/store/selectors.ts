import { createSelector } from '@reduxjs/toolkit'
import { lockPiece } from '../engine/board'
import type { PlayState } from './play'
import type { RootState } from './store'

export const isRoundActive = (play: PlayState): boolean =>
  play.roundId !== null && !play.toppedOut && !play.roundOver

export const selectIsPlaying = (state: RootState): boolean => isRoundActive(state.play)

export const selectVisibleBoard = createSelector(
  [(state: RootState) => state.play.board, (state: RootState) => state.play.piece],
  (board, piece) => (piece === null ? board : lockPiece(board, piece)),
)
