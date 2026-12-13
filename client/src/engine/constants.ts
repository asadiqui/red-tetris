import type { Cell, Rotation } from './types'

export const BOARD_WIDTH = 10
export const BOARD_HEIGHT = 20

export const EMPTY_CELL = 'empty' satisfies Cell
export const PENALTY_CELL = 'penalty' satisfies Cell

// Every shape is drawn inside a square frame of this size.
export const SHAPE_FRAME_SIZE = 4

// Spawn position for every piece type.
export const SPAWN_ORIGIN = { x: 3, y: 0 } as const
export const SPAWN_ROTATION: Rotation = 0
