import type { CellOffset, PieceType, Rotation } from './types'

// The 28 tetromino shapes.
// Each piece has four states, in clockwise order from its spawn state (rotation 0).
// Each state is drawn in the top-left of a 4x4 frame, '#' for a filled cell.
// Rows that are empty in every state are left out, so a short frame is padded below.
//
// As in the figure, I turns inside a 4x4 box, J, L, S, T and Z turn inside a
// 3x3 box, and O does not change.
const SHAPE_ART: Readonly<Record<PieceType, readonly [string[], string[], string[], string[]]>> = {
  I: [
    ['....', '####', '....', '....'],
    ['..#.', '..#.', '..#.', '..#.'],
    ['....', '....', '####', '....'],
    ['.#..', '.#..', '.#..', '.#..'],
  ],
  J: [
    ['#..', '###', '...'],
    ['.##', '.#.', '.#.'],
    ['...', '###', '..#'],
    ['.#.', '.#.', '##.'],
  ],
  L: [
    ['..#', '###', '...'],
    ['.#.', '.#.', '.##'],
    ['...', '###', '#..'],
    ['##.', '.#.', '.#.'],
  ],
  O: [
    ['.##.', '.##.'],
    ['.##.', '.##.'],
    ['.##.', '.##.'],
    ['.##.', '.##.'],
  ],
  S: [
    ['.##', '##.', '...'],
    ['.#.', '.##', '..#'],
    ['...', '.##', '##.'],
    ['#..', '##.', '.#.'],
  ],
  T: [
    ['.#.', '###', '...'],
    ['.#.', '.##', '.#.'],
    ['...', '###', '.#.'],
    ['.#.', '##.', '.#.'],
  ],
  Z: [
    ['##.', '.##', '...'],
    ['..#', '.##', '.#.'],
    ['...', '##.', '.##'],
    ['.#.', '##.', '#..'],
  ],
}

const parseArt = (rows: readonly string[]): readonly CellOffset[] =>
  Object.freeze(
    rows.flatMap((row, y) =>
      row.split('').flatMap((char, x) => (char === '#' ? [Object.freeze({ x, y })] : [])),
    ),
  )

const SHAPES: Readonly<Record<PieceType, readonly (readonly CellOffset[])[]>> = Object.freeze(
  Object.fromEntries(
    Object.entries(SHAPE_ART).map(([type, states]) => [type, Object.freeze(states.map(parseArt))]),
  ) as Record<PieceType, readonly (readonly CellOffset[])[]>,
)

// The four filled cells of a piece, relative to the top-left of its 4x4 frame.
export const shapeCells = (type: PieceType, rotation: Rotation): readonly CellOffset[] =>
  SHAPES[type][rotation]

// The next state when turning a quarter turn clockwise.
export const rotateClockwise = (rotation: Rotation): Rotation => ((rotation + 1) % 4) as Rotation
