import type { BonusMode, LineClearCount } from '@red-tetris/shared'

const BASE_AWARDS: Readonly<Record<LineClearCount, number>> = {
  1: 40,
  2: 100,
  3: 300,
  4: 1200,
}

/** Scores a clear at the player's level before those lines are added. */
export const scoreAwardForClear = (
  count: LineClearCount,
  linesCleared: number,
  mode: BonusMode,
): number => {
  const level = mode === 'score_rush' ? Math.floor(linesCleared / 10) : 0
  return BASE_AWARDS[count] * (level + 1)
}
