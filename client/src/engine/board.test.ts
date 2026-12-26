import { describe, expect, it } from 'vitest'
import { boardFromRows, boardToRows, deepFreeze } from '../test/boardArt'
import {
  addPenaltyRows,
  clearLines,
  collides,
  createBoard,
  lockPiece,
  pieceCells,
  spectrum,
} from './board'
import { BOARD_HEIGHT, BOARD_WIDTH } from './constants'
import type { ActivePiece } from './types'

const T_SPAWN: ActivePiece = { type: 'T', rotation: 0, x: 3, y: 0 }

describe('createBoard', () => {
  it('returns 20 rows of 10 empty cells', () => {
    const board = createBoard()
    expect(board).toHaveLength(BOARD_HEIGHT)
    for (const row of board) {
      expect(row).toHaveLength(BOARD_WIDTH)
      expect(row.every((cell) => cell === 'empty')).toBe(true)
    }
  })

  it('returns a new board on every call', () => {
    expect(createBoard()).not.toBe(createBoard())
  })
})

describe('pieceCells', () => {
  it('places the shape at the piece position on the board', () => {
    expect(pieceCells(T_SPAWN)).toEqual([
      { x: 4, y: 0 },
      { x: 3, y: 1 },
      { x: 4, y: 1 },
      { x: 5, y: 1 },
    ])
  })

  it('follows the rotation', () => {
    expect(pieceCells({ type: 'I', rotation: 1, x: 0, y: 5 })).toEqual([
      { x: 2, y: 5 },
      { x: 2, y: 6 },
      { x: 2, y: 7 },
      { x: 2, y: 8 },
    ])
  })
})

describe('collides', () => {
  // prettier-ignore
  const pile = boardFromRows([
    '..........',
    '....J.....',
    'XXXXXXXXX.',
  ])

  it.each<[string, ActivePiece, boolean]>([
    ['fits on an empty part of the board', T_SPAWN, false],
    ['crosses the left wall', { type: 'T', rotation: 0, x: -1, y: 5 }, true],
    ['crosses the right wall', { type: 'T', rotation: 0, x: 8, y: 5 }, true],
    // T rotation 1 leaves the frame's left column empty, so the frame may hang off the wall.
    [
      'has only an empty frame column outside the wall',
      { type: 'T', rotation: 1, x: -1, y: 5 },
      false,
    ],
    ['goes below the floor', { type: 'O', rotation: 0, x: 0, y: 19 }, true],
    ['rests on the floor', { type: 'I', rotation: 1, x: 7, y: 16 }, false],
    ['overlaps a locked piece', { type: 'O', rotation: 0, x: 3, y: 17 }, true],
    ['overlaps a penalty row', { type: 'I', rotation: 0, x: 0, y: 18 }, true],
    ['sits just above the pile', { type: 'O', rotation: 0, x: 3, y: 16 }, false],
    ['goes above the top of the field', { type: 'T', rotation: 0, x: 3, y: -1 }, true],
  ])('%s', (_, piece, expected) => {
    expect(collides(pile, piece)).toBe(expected)
  })
})

describe('lockPiece', () => {
  it('writes the piece type into its cells', () => {
    const board = lockPiece(createBoard(), { type: 'T', rotation: 0, x: 3, y: 18 })
    // prettier-ignore
    expect(boardToRows(board)).toEqual([
      '....T.....',
      '...TTT....',
    ])
  })

  it('keeps cells already on the board', () => {
    const board = lockPiece(boardFromRows(['XXXXXXXXX.']), { type: 'I', rotation: 1, x: 7, y: 16 })
    // prettier-ignore
    expect(boardToRows(board)).toEqual([
      '.........I',
      '.........I',
      '.........I',
      'XXXXXXXXXI',
    ])
  })
})

describe('clearLines', () => {
  it.each<[string, string[], string[], number[]]>([
    [
      'clears nothing when no row is full',
      ['I.........', 'IIII.IIIII'],
      ['I.........', 'IIII.IIIII'],
      [],
    ],
    [
      'clears one full row and drops the rows above',
      ['..T.......', 'LLLLLLLLLL'],
      ['..T.......'],
      [19],
    ],
    ['clears two full rows', ['J.........', 'ZZZZZZZZZZ', 'SSSSSSSSSS'], ['J.........'], [18, 19]],
    [
      'clears three full rows',
      ['O.........', 'IIIIIIIIII', 'IIIIIIIIII', 'IIIIIIIIII'],
      ['O.........'],
      [17, 18, 19],
    ],
    [
      'clears four full rows',
      ['T.........', 'IIIIIIIIII', 'IIIIIIIIII', 'IIIIIIIIII', 'IIIIIIIIII'],
      ['T.........'],
      [16, 17, 18, 19],
    ],
    [
      'clears rows that are not next to each other',
      ['LLLLLLLLLL', 'J.J.J.J.J.', 'OOOOOOOOOO', '.S.S.S.S.S'],
      ['J.J.J.J.J.', '.S.S.S.S.S'],
      [16, 18],
    ],
    [
      'never clears a penalty row',
      ['IIIIIIIIII', 'XXXXXXXXXX', 'XXXXXXXXXX'],
      ['XXXXXXXXXX', 'XXXXXXXXXX'],
      [17],
    ],
  ])('%s', (_, before, after, clearedRows) => {
    const result = clearLines(boardFromRows(before))
    expect(boardToRows(result.board)).toEqual(after)
    expect(result.board).toHaveLength(BOARD_HEIGHT)
    expect(result.cleared).toBe(clearedRows.length)
    expect(result.clearedRows).toEqual(clearedRows)
  })
})

describe('addPenaltyRows', () => {
  it('leaves the board unchanged for zero rows', () => {
    const board = boardFromRows(['..T.......'])
    const result = addPenaltyRows(board, 0)
    expect(boardToRows(result.board)).toEqual(['..T.......'])
    expect(result.overflow).toBe(false)
  })

  it('adds full penalty rows at the bottom and pushes the stack up', () => {
    const result = addPenaltyRows(boardFromRows(['..T.......', '.TTT......']), 2)
    expect(boardToRows(result.board)).toEqual([
      '..T.......',
      '.TTT......',
      'XXXXXXXXXX',
      'XXXXXXXXXX',
    ])
    expect(result.board).toHaveLength(BOARD_HEIGHT)
    expect(result.overflow).toBe(false)
  })

  it('reports overflow when a filled cell is pushed above the top', () => {
    const tower = Array.from({ length: BOARD_HEIGHT }, () => 'I.........')
    const result = addPenaltyRows(boardFromRows(tower), 1)
    expect(result.overflow).toBe(true)
    expect(result.board).toHaveLength(BOARD_HEIGHT)
    expect(result.board[BOARD_HEIGHT - 1].every((cell) => cell === 'penalty')).toBe(true)
  })

  it('does not report overflow when only empty rows leave the top', () => {
    const almostFull = Array.from({ length: BOARD_HEIGHT - 1 }, () => 'I.........')
    expect(addPenaltyRows(boardFromRows(almostFull), 1).overflow).toBe(false)
  })

  it('fills the whole field when given more rows than it holds', () => {
    const result = addPenaltyRows(boardFromRows(['T.........']), BOARD_HEIGHT + 3)
    expect(result.board.every((row) => row.every((cell) => cell === 'penalty'))).toBe(true)
    expect(result.overflow).toBe(true)
  })

  it.each([-1, 1.5, Number.NaN])('rejects the invalid count %s', (count) => {
    expect(() => addPenaltyRows(createBoard(), count)).toThrow(RangeError)
  })
})

describe('spectrum', () => {
  it.each<[string, string[], number[]]>([
    ['is all zeros for an empty board', [], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
    [
      'measures each column from its highest filled cell',
      ['..T.......', '.TTT.....I'],
      [0, 1, 2, 1, 0, 0, 0, 0, 0, 1],
    ],
    [
      'ignores gaps below the highest cell',
      ['O.........', '..........', 'L.........'],
      [3, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
    ['counts penalty rows', ['XXXXXXXXXX', 'XXXXXXXXXX'], [2, 2, 2, 2, 2, 2, 2, 2, 2, 2]],
    [
      'reaches 20 for a full column',
      Array.from({ length: BOARD_HEIGHT }, () => '.........I'),
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 20],
    ],
  ])('%s', (_, rows, expected) => {
    expect(spectrum(boardFromRows(rows))).toEqual(expected)
  })
})

describe('board functions do not mutate their inputs', () => {
  it('works on deep-frozen boards and pieces', () => {
    const board = deepFreeze(boardFromRows(['..T.......', 'IIIIIIIIII', '.TTT......']))
    const piece = deepFreeze<ActivePiece>({ type: 'O', rotation: 0, x: 0, y: 0 })
    expect(() => {
      pieceCells(piece)
      collides(board, piece)
      lockPiece(board, piece)
      clearLines(board)
      addPenaltyRows(board, 3)
      spectrum(board)
    }).not.toThrow()
    expect(boardToRows(board)).toEqual(['..T.......', 'IIIIIIIIII', '.TTT......'])
  })
})
