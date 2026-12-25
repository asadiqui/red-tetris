import { describe, expect, it } from 'vitest'
import type { PieceDescriptor } from '@red-tetris/shared'
import { boardFromRows, boardToRows, deepFreeze } from '../test/boardArt'
import { createBoard } from './board'
import {
  canSpawn,
  groundedAfterMove,
  hardDrop,
  isResting,
  spawnPiece,
  tick,
  tryMove,
  tryRotate,
} from './piece'
import type { ActivePiece } from './types'

const descriptor = (type: PieceDescriptor['type']): PieceDescriptor => ({
  roundId: 'round-1',
  index: 0,
  type,
  origin: { x: 3, y: 0 },
  rotation: 0,
})

describe('spawnPiece', () => {
  it('places the piece at the descriptor origin and rotation', () => {
    expect(spawnPiece(descriptor('L'))).toEqual({ type: 'L', rotation: 0, x: 3, y: 0 })
  })

  it('uses whatever origin and rotation the descriptor carries', () => {
    const piece = spawnPiece({ ...descriptor('I'), origin: { x: 5, y: 2 }, rotation: 1 })
    expect(piece).toEqual({ type: 'I', rotation: 1, x: 5, y: 2 })
  })
})

describe('canSpawn', () => {
  it('allows a spawn on an empty board', () => {
    expect(canSpawn(createBoard(), spawnPiece(descriptor('T')))).toBe(true)
  })

  it('refuses a spawn when the spawn cells are filled', () => {
    const rows = Array.from({ length: 20 }, () => '....I.....')
    expect(canSpawn(boardFromRows(rows), spawnPiece(descriptor('T')))).toBe(false)
  })

  it('allows a spawn when the pile is high but below the spawn cells', () => {
    const rows = Array.from({ length: 18 }, () => 'IIIIIIIII.')
    expect(canSpawn(boardFromRows(rows), spawnPiece(descriptor('O')))).toBe(true)
  })
})

describe('tryMove', () => {
  const board = boardFromRows(['O.........', 'O.........'])
  const piece: ActivePiece = { type: 'T', rotation: 0, x: 3, y: 5 }

  it.each<[string, number, number, ActivePiece]>([
    ['left', -1, 0, { ...piece, x: 2 }],
    ['right', 1, 0, { ...piece, x: 4 }],
    ['down', 0, 1, { ...piece, y: 6 }],
  ])('moves %s into free space', (_, dx, dy, expected) => {
    expect(tryMove(board, piece, dx, dy)).toEqual(expected)
  })

  it.each<[string, ActivePiece, number, number]>([
    ['through the left wall', { type: 'T', rotation: 0, x: 0, y: 5 }, -1, 0],
    ['through the right wall', { type: 'T', rotation: 0, x: 7, y: 5 }, 1, 0],
    ['through the floor', { type: 'T', rotation: 0, x: 3, y: 18 }, 0, 1],
    ['into the pile', { type: 'T', rotation: 2, x: 0, y: 16 }, 0, 1],
    ['sideways into the pile', { type: 'I', rotation: 1, x: -1, y: 16 }, -1, 0],
  ])('refuses to move %s', (_, start, dx, dy) => {
    expect(tryMove(board, start, dx, dy)).toBeNull()
  })
})

describe('tryRotate', () => {
  it('turns the piece clockwise when the new cells are free', () => {
    const piece: ActivePiece = { type: 'T', rotation: 0, x: 3, y: 5 }
    expect(tryRotate(createBoard(), piece)).toEqual({ ...piece, rotation: 1 })
  })

  it('wraps from rotation 3 to rotation 0', () => {
    const piece: ActivePiece = { type: 'J', rotation: 3, x: 3, y: 5 }
    expect(tryRotate(createBoard(), piece)).toEqual({ ...piece, rotation: 0 })
  })

  it('rotates O in place', () => {
    const piece: ActivePiece = { type: 'O', rotation: 0, x: 7, y: 18 }
    expect(tryRotate(createBoard(), piece)).toEqual({ ...piece, rotation: 1 })
  })

  // There is no wall kick: a rotation that would collide is refused, not shifted.
  it.each<[string, ActivePiece]>([
    ['through the left wall', { type: 'I', rotation: 1, x: -2, y: 5 }],
    ['through the right wall', { type: 'I', rotation: 3, x: 8, y: 5 }],
    ['through the floor', { type: 'I', rotation: 0, x: 3, y: 18 }],
    ['through the top of the field', { type: 'I', rotation: 2, x: 3, y: -2 }],
  ])('refuses to rotate %s', (_, piece) => {
    expect(tryRotate(createBoard(), piece)).toBeNull()
  })

  it('refuses to rotate into the pile', () => {
    const board = boardFromRows(['..........', '....Z.....', '..........', '..........'])
    // T rotation 1 reaches down onto the Z cell.
    expect(tryRotate(board, { type: 'T', rotation: 0, x: 3, y: 15 })).toBeNull()
  })
})

describe('isResting', () => {
  it('is true on the floor', () => {
    expect(isResting(createBoard(), { type: 'O', rotation: 0, x: 0, y: 18 })).toBe(true)
  })

  it('is true on the pile', () => {
    expect(isResting(boardFromRows(['.LL.......']), { type: 'O', rotation: 0, x: 0, y: 17 })).toBe(
      true,
    )
  })

  it('is false in the air', () => {
    expect(isResting(createBoard(), { type: 'O', rotation: 0, x: 0, y: 10 })).toBe(false)
  })
})

describe('tick', () => {
  it('moves a falling piece down one row and keeps it ungrounded', () => {
    const piece: ActivePiece = { type: 'T', rotation: 0, x: 3, y: 5 }
    expect(tick(createBoard(), piece, false)).toEqual({
      locked: false,
      piece: { ...piece, y: 6 },
      grounded: false,
    })
  })

  it('marks a piece that has just touched the pile as grounded without locking it', () => {
    const piece: ActivePiece = { type: 'T', rotation: 0, x: 3, y: 18 }
    expect(tick(createBoard(), piece, false)).toEqual({ locked: false, piece, grounded: true })
  })

  it('locks a grounded piece on the next tick', () => {
    const piece: ActivePiece = { type: 'T', rotation: 0, x: 3, y: 18 }
    const result = tick(createBoard(), piece, true)
    expect(result.locked).toBe(true)
    if (!result.locked) return
    expect(boardToRows(result.board)).toEqual(['....T.....', '...TTT....'])
    expect(result.cleared).toBe(0)
  })

  it('clears full rows when the piece locks', () => {
    const board = boardFromRows(['LLLL.LLLLL', 'LLLL.LLLLL'])
    const result = tick(board, { type: 'I', rotation: 1, x: 2, y: 16 }, true)
    expect(result.locked && result.cleared).toBe(2)
    if (!result.locked) return
    expect(boardToRows(result.board)).toEqual(['....I.....', '....I.....'])
  })

  it('lets a grounded piece fall again if the space below opened up', () => {
    const piece: ActivePiece = { type: 'T', rotation: 0, x: 3, y: 10 }
    expect(tick(createBoard(), piece, true)).toEqual({
      locked: false,
      piece: { ...piece, y: 11 },
      grounded: false,
    })
  })
})

describe('groundedAfterMove', () => {
  // A ledge: the left half of the floor is raised by one row.
  const ledge = boardFromRows(['JJJJ......'])

  it('clears grounded when a last-moment slide moves the piece off the ledge', () => {
    const resting: ActivePiece = { type: 'O', rotation: 0, x: 1, y: 17 }
    expect(isResting(ledge, resting)).toBe(true)
    const slid = tryMove(ledge, resting, 2, 0)
    expect(slid).not.toBeNull()
    if (slid === null) return
    expect(groundedAfterMove(ledge, slid, true)).toBe(false)
    expect(tick(ledge, slid, false)).toEqual({
      locked: false,
      piece: { ...slid, y: 18 },
      grounded: false,
    })
  })

  it('keeps grounded when the piece slides but still rests on the pile', () => {
    const resting: ActivePiece = { type: 'O', rotation: 0, x: 0, y: 17 }
    const slid = tryMove(ledge, resting, 1, 0)
    if (slid === null) throw new Error('slide should succeed')
    expect(groundedAfterMove(ledge, slid, true)).toBe(true)
    expect(tick(ledge, slid, true).locked).toBe(true)
  })

  it('clears grounded when a last-moment rotation frees the piece', () => {
    // T rotation 3 stands on the floor; rotation 0 is one row shorter, so it hangs in the air.
    const board = createBoard()
    const resting: ActivePiece = { type: 'T', rotation: 3, x: 3, y: 17 }
    expect(isResting(board, resting)).toBe(true)
    const turned = tryRotate(board, resting)
    if (turned === null) throw new Error('rotation should succeed')
    expect(groundedAfterMove(board, turned, true)).toBe(false)
  })

  it('never sets grounded on its own', () => {
    expect(groundedAfterMove(createBoard(), { type: 'O', rotation: 0, x: 0, y: 18 }, false)).toBe(
      false,
    )
  })
})

describe('hardDrop', () => {
  it('drops the piece to the floor and locks it at once', () => {
    const result = hardDrop(createBoard(), { type: 'T', rotation: 0, x: 3, y: 0 })
    expect(boardToRows(result.board)).toEqual(['....T.....', '...TTT....'])
    expect(result.cleared).toBe(0)
  })

  it('stops on the highest cell of the pile below the piece', () => {
    const board = boardFromRows(['....Z.....', '..........', 'XXXXXXXXXX'])
    const result = hardDrop(board, { type: 'O', rotation: 0, x: 3, y: 0 })
    expect(boardToRows(result.board)).toEqual([
      '....OO....',
      '....OO....',
      '....Z.....',
      '..........',
      'XXXXXXXXXX',
    ])
  })

  it('clears rows completed by the drop', () => {
    const board = boardFromRows(['IIII..IIII'])
    const result = hardDrop(board, { type: 'O', rotation: 0, x: 3, y: 0 })
    expect(result.cleared).toBe(1)
    expect(boardToRows(result.board)).toEqual(['....OO....'])
  })

  it('reports the cells each column passed through, from its highest cell', () => {
    const result = hardDrop(createBoard(), { type: 'T', rotation: 0, x: 3, y: 0 })
    expect(result.trail.toSorted((a, b) => a.x - b.x)).toEqual([
      { x: 3, y: 1, rows: 18 },
      { x: 4, y: 0, rows: 18 },
      { x: 5, y: 1, rows: 18 },
    ])
  })

  it('reports no trail for a piece that is already resting', () => {
    const result = hardDrop(createBoard(), { type: 'O', rotation: 0, x: 3, y: 18 })
    expect(result.trail).toEqual([])
    expect(boardToRows(result.board)).toEqual(['....OO....', '....OO....'])
  })
})

describe('piece functions do not mutate their inputs', () => {
  it('works on deep-frozen boards and pieces', () => {
    const board = deepFreeze(boardFromRows(['IIII..IIII']))
    const piece = deepFreeze<ActivePiece>({ type: 'O', rotation: 0, x: 3, y: 0 })
    const source = deepFreeze(descriptor('S'))
    expect(() => {
      spawnPiece(source)
      canSpawn(board, piece)
      tryMove(board, piece, 1, 0)
      tryRotate(board, piece)
      isResting(board, piece)
      groundedAfterMove(board, piece, true)
      tick(board, piece, false)
      tick(board, { ...piece, y: 17 }, true)
      hardDrop(board, piece)
    }).not.toThrow()
    expect(boardToRows(board)).toEqual(['IIII..IIII'])
    expect(piece).toEqual({ type: 'O', rotation: 0, x: 3, y: 0 })
  })
})
