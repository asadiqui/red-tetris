import type { Spectrum } from '@red-tetris/shared'
import { BOARD_HEIGHT, BOARD_WIDTH, EMPTY_CELL, PENALTY_CELL } from './constants'
import { shapeCells } from './shapes'
import type { ActivePiece, BoardGrid, Cell, CellOffset } from './types'

const emptyRow = (): Cell[] => Array.from({ length: BOARD_WIDTH }, (): Cell => EMPTY_CELL)

const penaltyRow = (): Cell[] => Array.from({ length: BOARD_WIDTH }, (): Cell => PENALTY_CELL)

const rowHasBlock = (row: readonly Cell[]): boolean => row.some((cell) => cell !== EMPTY_CELL)

const rowIsClearable = (row: readonly Cell[]): boolean =>
  row.every((cell) => cell !== EMPTY_CELL && cell !== PENALTY_CELL)

export const createBoard = (): BoardGrid => Array.from({ length: BOARD_HEIGHT }, emptyRow)

export const pieceCells = (piece: ActivePiece): CellOffset[] =>
  shapeCells(piece.type, piece.rotation).map(({ x, y }) => ({
    x: piece.x + x,
    y: piece.y + y,
  }))

export const collides = (board: BoardGrid, piece: ActivePiece): boolean =>
  pieceCells(piece).some(
    ({ x, y }) =>
      x < 0 || x >= BOARD_WIDTH || y < 0 || y >= BOARD_HEIGHT || board[y][x] !== EMPTY_CELL,
  )

export const lockPiece = (board: BoardGrid, piece: ActivePiece): BoardGrid => {
  const cells = pieceCells(piece)
  return board.map((row, y) =>
    row.map((cell, x) => (cells.some((c) => c.x === x && c.y === y) ? piece.type : cell)),
  )
}

export const clearLines = (
  board: BoardGrid,
): { board: BoardGrid; cleared: number; clearedRows: readonly number[] } => {
  const clearedRows = board.flatMap((row, y) => (rowIsClearable(row) ? [y] : []))
  const kept = board.filter((_, y) => !clearedRows.includes(y))
  const cleared = clearedRows.length
  return {
    board: [...Array.from({ length: cleared }, emptyRow), ...kept],
    cleared,
    clearedRows,
  }
}

export const addPenaltyRows = (
  board: BoardGrid,
  count: number,
): { board: BoardGrid; overflow: boolean } => {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`Penalty row count must be a non-negative integer, got ${count}`)
  }
  const stacked = [...board, ...Array.from({ length: count }, penaltyRow)]
  const removed = stacked.slice(0, stacked.length - BOARD_HEIGHT)
  return {
    board: stacked.slice(stacked.length - BOARD_HEIGHT),
    overflow: removed.some(rowHasBlock),
  }
}

export const spectrum = (board: BoardGrid): Spectrum => {
  const heights = Array.from({ length: BOARD_WIDTH }, (_, x) => {
    const top = board.findIndex((row) => row[x] !== EMPTY_CELL)
    return top === -1 ? 0 : BOARD_HEIGHT - top
  })
  return heights as unknown as Spectrum
}
