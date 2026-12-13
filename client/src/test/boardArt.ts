import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/constants'
import { PIECE_TYPES, type BoardGrid, type Cell } from '../engine/types'

// Test helper: build a board from ASCII rows aligned to the bottom of the field.
// '.' is empty, 'X' is a penalty cell, and I J L O S T Z are locked piece cells.
// Fewer than 20 rows are padded with empty rows on top.
export const boardFromRows = (rows: readonly string[]): BoardGrid => {
  if (rows.length > BOARD_HEIGHT) {
    throw new Error(`Expected at most ${BOARD_HEIGHT} rows, got ${rows.length}`)
  }
  const padding = Array.from({ length: BOARD_HEIGHT - rows.length }, () => '.'.repeat(BOARD_WIDTH))
  return [...padding, ...rows].map((row) => {
    if (row.length !== BOARD_WIDTH) {
      throw new Error(`Expected ${BOARD_WIDTH} characters, got "${row}"`)
    }
    return row.split('').map(charToCell)
  })
}

// The inverse of boardFromRows, keeping only the rows from the first non-empty one.
export const boardToRows = (board: BoardGrid): string[] => {
  const rows = board.map((row) => row.map(cellToChar).join(''))
  const firstUsed = rows.findIndex((row) => row !== '.'.repeat(BOARD_WIDTH))
  return firstUsed === -1 ? [] : rows.slice(firstUsed)
}

// Freezes a value and everything inside it, so any mutation in the code under test throws.
export const deepFreeze = <T>(value: T): T => {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

const charToCell = (char: string): Cell => {
  if (char === '.') return 'empty'
  if (char === 'X') return 'penalty'
  const type = PIECE_TYPES.find((piece) => piece === char)
  if (type === undefined) throw new Error(`Unknown board character "${char}"`)
  return type
}

const cellToChar = (cell: Cell): string => {
  if (cell === 'empty') return '.'
  if (cell === 'penalty') return 'X'
  return cell
}
