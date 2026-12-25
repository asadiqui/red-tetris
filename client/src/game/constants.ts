import type { BonusMode } from '@red-tetris/shared'

// Constant fall speed: one row per tick. A grounded piece locks on the next tick, so a
// shorter tick also shortens the lock delay.
export const TICK_INTERVAL_MS = 500

export const TICK_INTERVALS_BY_LEVEL: Readonly<Record<BonusMode, readonly number[]>> = {
  classic: [TICK_INTERVAL_MS],
  increased_gravity: [250],
  score_rush: [800, 715, 630, 550, 465, 385, 300, 215, 135, 100],
}

// Ask for more pieces when fewer than this many are buffered.
export const REFILL_THRESHOLD = 4

// Pieces asked for per request. The protocol allows 1 to 16.
export const PIECE_BATCH_SIZE = 8
