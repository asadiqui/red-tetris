import { SHAPE_FRAME_SIZE, SPAWN_ROTATION } from '../engine/constants'
import { shapeCells } from '../engine/shapes'
import type { Cell, PieceType } from '../engine/types'
import { CELL_STYLE } from '../theme/pieceStyle'

type NextPieceProps = {
  readonly type: PieceType | null
}

const FRAME_INDICES = Array.from({ length: SHAPE_FRAME_SIZE * SHAPE_FRAME_SIZE }, (_, i) => i)

// The piece's spawn rotation drawn in its 4x4 frame; an empty frame while nothing is buffered.
export function NextPiece({ type }: NextPieceProps) {
  const filled = new Set(
    type === null
      ? []
      : shapeCells(type, SPAWN_ROTATION).map(({ x, y }) => y * SHAPE_FRAME_SIZE + x),
  )
  const label = type === null ? 'Next piece: not received yet' : `Next piece: ${type}`

  return (
    <section className="flex flex-col items-center gap-1">
      <h2 className="text-xs text-crt-accent">Next</h2>
      <div
        data-testid="next-piece"
        role="img"
        aria-label={label}
        className="grid w-20 grid-cols-4 gap-px border border-crt-line bg-crt-bg p-1"
      >
        {FRAME_INDICES.map((index) => {
          const cell: Cell = type !== null && filled.has(index) ? type : 'empty'
          return (
            <div
              key={index}
              data-cell={cell}
              className={`aspect-square flex items-center justify-center text-[0.5rem] leading-none ${CELL_STYLE[cell].className}`}
            >
              {CELL_STYLE[cell].glyph}
            </div>
          )
        })}
      </div>
    </section>
  )
}
