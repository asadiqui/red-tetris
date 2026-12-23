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
    <section className="flex flex-col items-center gap-3">
      <h2 className="font-display text-xl font-bold text-neutral-100">Next</h2>
      <div className="flex w-full justify-center rounded-lg border border-neutral-800 bg-black/50 p-3">
        <div
          data-testid="next-piece"
          role="img"
          aria-label={label}
          className="grid w-24 grid-cols-4 gap-0.5"
        >
          {FRAME_INDICES.map((index) => {
            const cell: Cell = type !== null && filled.has(index) ? type : 'empty'
            return (
              <div
                key={index}
                data-cell={cell}
                className={`flex aspect-square items-center justify-center text-[0.5rem] leading-none ${cell === 'empty' ? '' : CELL_STYLE[cell].className}`}
              >
                {cell !== 'empty' && <span className="cell-glyph">{CELL_STYLE[cell].glyph}</span>}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
