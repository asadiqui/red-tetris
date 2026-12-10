export const PIECE_TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'] as const

export type PieceType = (typeof PIECE_TYPES)[number]

// A board cell is empty, holds a locked piece, or is an indestructible penalty row.
export type Cell = 'empty' | PieceType | 'penalty'

export type BoardGrid = readonly (readonly Cell[])[]
