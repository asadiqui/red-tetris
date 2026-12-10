import type { BoardGrid } from '../engine/types'
import { CELL_STYLE } from '../theme/pieceStyle'

type BoardProps = {
  readonly board: BoardGrid
}

export function Board({ board }: BoardProps) {
  return (
    <div
      data-testid="board"
      role="img"
      aria-label="Game board"
      className="grid w-[min(100%,20rem)] grid-cols-10 gap-px border border-crt-line bg-crt-bg p-1"
    >
      {board.flatMap((row, y) =>
        row.map((cell, x) => (
          <div
            key={`${y}-${x}`}
            data-cell={cell}
            className={`aspect-[4/3] select-none text-center font-mono text-xs leading-none flex items-center justify-center ${CELL_STYLE[cell].className}`}
          >
            {CELL_STYLE[cell].glyph}
          </div>
        )),
      )}
    </div>
  )
}
