import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/constants'
import type { BoardGrid, Cell } from '../engine/types'

// Temporary demo data so the Board can be seen before the game state exists.
// Remove once the Redux store provides the real board.
const ROWS = [
  '..........',
  '...TTT....',
  '....T.....',
  '..........',
  '..........',
  '..........',
  '..........',
  '..........',
  '.....SS...',
  '...JSS.L..',
  '...JJJ.L..',
  'ZZ.IIIILL.',
  'OOZZ.IIIL.',
  'XXXX.XXXXX',
]

const CHAR_TO_CELL: Readonly<Record<string, Cell>> = {
  '.': 'empty',
  X: 'penalty',
  I: 'I',
  J: 'J',
  L: 'L',
  O: 'O',
  S: 'S',
  T: 'T',
  Z: 'Z',
}

const blank = (): Cell[] => Array.from({ length: BOARD_WIDTH }, (): Cell => 'empty')

export const sampleBoard = (): BoardGrid => {
  const padding = Array.from({ length: BOARD_HEIGHT - ROWS.length }, blank)
  const body = ROWS.map((row) => row.split('').map((ch): Cell => CHAR_TO_CELL[ch] ?? 'empty'))
  return [...padding, ...body]
}
