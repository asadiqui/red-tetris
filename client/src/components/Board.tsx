import type { BoardGrid } from '../engine/types'
import { CELL_STYLE } from '../theme/pieceStyle'
import { CyberFrame } from './CyberFrame'

type BoardProps = {
  readonly board: BoardGrid
}

export function Board({ board }: BoardProps) {
  return (
    <CyberFrame innerClassName="p-3 sm:p-4">
      <div
        data-testid="board"
        role="img"
        aria-label="Game board"
        className="grid w-[min(80vw,20rem,calc((100dvh_-_11rem)/2))] md:w-[min(20rem,calc(100vw_-_30.25rem),calc((100dvh_-_11rem)/2))] grid-cols-10 gap-px border border-neutral-800 bg-neutral-800/70"
      >
        {board.flatMap((row, y) =>
          row.map((cell, x) => (
            <div
              key={`${y}-${x}`}
              data-cell={cell}
              className={`flex aspect-square select-none items-center justify-center font-mono text-[0.55rem] leading-none ${CELL_STYLE[cell].className}`}
            >
              {CELL_STYLE[cell].glyph !== '' && (
                <span className="cell-glyph">{CELL_STYLE[cell].glyph}</span>
              )}
            </div>
          )),
        )}
      </div>
    </CyberFrame>
  )
}
