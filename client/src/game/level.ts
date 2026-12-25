import { LINES_PER_LEVEL, type BonusMode } from '@red-tetris/shared'
import { TICK_INTERVALS_BY_LEVEL } from './constants'

export const levelAt = (lines: number): number => Math.floor(lines / LINES_PER_LEVEL)

export const linesToNextLevel = (lines: number): number =>
  LINES_PER_LEVEL - (lines % LINES_PER_LEVEL)

export const tickIntervalFor = (mode: BonusMode, lines: number): number => {
  const intervals = TICK_INTERVALS_BY_LEVEL[mode]
  return intervals[Math.min(levelAt(lines), intervals.length - 1)]
}
