// Layout of the decorative pieces in AnimatedBackground.

export type Cell = readonly [x: number, y: number]

export type FloatingPiece = {
  readonly cells: readonly Cell[]
  readonly color: string
  readonly left: string
  readonly size: number
  readonly duration: number
  readonly delay: number
  readonly spin: 'a' | 'b' | 'c'
  readonly rest: string
}

const SHAPES = {
  I: [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  O: [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  T: [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  S: [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  Z: [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  J: [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  L: [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
} as const satisfies Record<string, readonly Cell[]>

export const FLOATING_PIECES: readonly FloatingPiece[] = [
  {
    cells: SHAPES.T,
    color: 'var(--color-piece-i)',
    left: '6%',
    size: 26,
    duration: 26,
    delay: -4,
    spin: 'a',
    rest: '62%',
  },
  {
    cells: SHAPES.L,
    color: 'var(--color-piece-l)',
    left: '22%',
    size: 16,
    duration: 34,
    delay: -20,
    spin: 'b',
    rest: '30%',
  },
  {
    cells: SHAPES.I,
    color: 'var(--color-piece-j)',
    left: '38%',
    size: 20,
    duration: 30,
    delay: -12,
    spin: 'c',
    rest: '48%',
  },
  {
    cells: SHAPES.O,
    color: 'var(--color-piece-s)',
    left: '58%',
    size: 14,
    duration: 38,
    delay: -28,
    spin: 'a',
    rest: '20%',
  },
  {
    cells: SHAPES.S,
    color: 'var(--color-piece-i)',
    left: '74%',
    size: 24,
    duration: 28,
    delay: -16,
    spin: 'b',
    rest: '70%',
  },
  {
    cells: SHAPES.Z,
    color: 'var(--color-piece-z)',
    left: '88%',
    size: 18,
    duration: 32,
    delay: -6,
    spin: 'c',
    rest: '38%',
  },
  {
    cells: SHAPES.J,
    color: 'var(--color-piece-l)',
    left: '48%',
    size: 12,
    duration: 40,
    delay: -34,
    spin: 'b',
    rest: '84%',
  },
]
