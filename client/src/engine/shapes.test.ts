import { describe, expect, it } from 'vitest'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  SHAPE_FRAME_SIZE,
  SPAWN_ORIGIN,
  SPAWN_ROTATION,
} from './constants'
import { rotateClockwise, shapeCells } from './shapes'
import { PIECE_TYPES, type CellOffset, type PieceType, type Rotation } from './types'

const ROTATIONS: readonly Rotation[] = [0, 1, 2, 3]

// Sorted "x,y" keys so two cell lists compare equal regardless of order.
const keys = (cells: readonly CellOffset[]): string[] => cells.map(({ x, y }) => `${x},${y}`).sort()

// Clockwise quarter turn inside a square box of the given size, with y pointing down.
const turnInBox = (cells: readonly CellOffset[], size: number): CellOffset[] =>
  cells.map(({ x, y }) => ({ x: size - 1 - y, y: x }))

// Rotation box used by the subject's figure: 4x4 for I, 3x3 for J, L, S, T and Z.
const ROTATION_BOX: Readonly<Record<Exclude<PieceType, 'O'>, number>> = {
  I: 4,
  J: 3,
  L: 3,
  S: 3,
  T: 3,
  Z: 3,
}

describe('PIECE_TYPES', () => {
  it('lists each of the seven tetrominoes once', () => {
    expect(PIECE_TYPES).toHaveLength(7)
    expect(new Set(PIECE_TYPES).size).toBe(7)
  })
})

describe('rotateClockwise', () => {
  it('steps 0 -> 1 -> 2 -> 3 -> 0', () => {
    expect(ROTATIONS.map(rotateClockwise)).toEqual([1, 2, 3, 0])
  })

  it('returns to the start after four steps', () => {
    for (const start of ROTATIONS) {
      const end = rotateClockwise(rotateClockwise(rotateClockwise(rotateClockwise(start))))
      expect(end).toBe(start)
    }
  })
})

describe('shapeCells', () => {
  it.each(PIECE_TYPES)('%s has exactly four distinct cells in every rotation', (type) => {
    for (const rotation of ROTATIONS) {
      const cells = shapeCells(type, rotation)
      expect(cells).toHaveLength(4)
      expect(new Set(keys(cells)).size).toBe(4)
    }
  })

  it.each(PIECE_TYPES)('%s fits its 4x4 frame in every rotation', (type) => {
    for (const rotation of ROTATIONS) {
      for (const { x, y } of shapeCells(type, rotation)) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThan(SHAPE_FRAME_SIZE)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThan(SHAPE_FRAME_SIZE)
      }
    }
  })

  it.each(Object.entries(ROTATION_BOX))(
    '%s: each rotation is the previous one turned clockwise in a %ix%i box',
    (type, size) => {
      for (const rotation of ROTATIONS) {
        const turned = turnInBox(shapeCells(type as PieceType, rotation), size)
        expect(keys(turned)).toEqual(keys(shapeCells(type as PieceType, rotateClockwise(rotation))))
      }
    },
  )

  it('O looks the same in every rotation', () => {
    const spawn = keys(shapeCells('O', 0))
    for (const rotation of ROTATIONS) {
      expect(keys(shapeCells('O', rotation))).toEqual(spawn)
    }
  })

  // Spawn orientations as drawn in the first column of the subject's figure.
  it.each<[PieceType, string[]]>([
    ['I', ['0,1', '1,1', '2,1', '3,1']],
    ['J', ['0,0', '0,1', '1,1', '2,1']],
    ['L', ['2,0', '0,1', '1,1', '2,1']],
    ['O', ['1,0', '2,0', '1,1', '2,1']],
    ['S', ['1,0', '2,0', '0,1', '1,1']],
    ['T', ['1,0', '0,1', '1,1', '2,1']],
    ['Z', ['0,0', '1,0', '1,1', '2,1']],
  ])('%s spawns in the orientation shown in the subject', (type, expected) => {
    expect(keys(shapeCells(type, 0))).toEqual([...expected].sort())
  })

  it.each(PIECE_TYPES)('%s lies inside the 10x20 field at the spawn position', (type) => {
    for (const rotation of ROTATIONS) {
      for (const { x, y } of shapeCells(type, rotation)) {
        const column = SPAWN_ORIGIN.x + x
        const row = SPAWN_ORIGIN.y + y
        expect(column).toBeGreaterThanOrEqual(0)
        expect(column).toBeLessThan(BOARD_WIDTH)
        expect(row).toBeGreaterThanOrEqual(0)
        expect(row).toBeLessThan(BOARD_HEIGHT)
      }
    }
    expect(SPAWN_ROTATION).toBe(0)
  })

  it('cannot be changed by callers', () => {
    const cells = shapeCells('T', 0)
    expect(Object.isFrozen(cells)).toBe(true)
    expect(cells.every((cell) => Object.isFrozen(cell))).toBe(true)
  })
})
