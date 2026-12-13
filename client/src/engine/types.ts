import type { PieceType, Rotation } from '@red-tetris/shared'

export type { PieceDescriptor, PieceType, Rotation } from '@red-tetris/shared'

export const PIECE_TYPES = [
  'I',
  'J',
  'L',
  'O',
  'S',
  'T',
  'Z',
] as const satisfies readonly PieceType[]

// A board cell is empty, holds a locked piece, or is an indestructible penalty row.
export type Cell = 'empty' | PieceType | 'penalty'

export type BoardGrid = readonly (readonly Cell[])[]

// A filled cell of a shape, relative to the top-left corner of its 4x4 frame.
export type CellOffset = {
  readonly x: number
  readonly y: number
}

// The piece the player is controlling. x and y are the board position of the
// top-left corner of its 4x4 frame: (0, 0) is the board's top-left cell.
export type ActivePiece = {
  readonly type: PieceType
  readonly rotation: Rotation
  readonly x: number
  readonly y: number
}
