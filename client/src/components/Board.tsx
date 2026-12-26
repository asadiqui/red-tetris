import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/constants'
import type { BoardGrid } from '../engine/types'
import type { HardDrop, LineClear } from '../store/play'
import { CELL_STYLE } from '../theme/pieceStyle'
import { CyberFrame } from './CyberFrame'

type BoardProps = {
  readonly board: BoardGrid
  readonly hardDrop?: HardDrop | null
  readonly lineClear?: LineClear | null
}

const bumpClass = (hardDrop: HardDrop | null) => {
  if (hardDrop === null) return ''
  return hardDrop.count % 2 === 0 ? 'board-bump-even' : 'board-bump-odd'
}

const percent = (cells: number, total: number) => `${(cells / total) * 100}%`

export function Board({ board, hardDrop = null, lineClear = null }: BoardProps) {
  return (
    <CyberFrame className={bumpClass(hardDrop)} innerClassName="p-3 sm:p-4">
      <div
        data-testid="board"
        role="img"
        aria-label="Game board"
        className="relative grid w-[min(80vw,20rem,calc((100dvh_-_11rem)/2))] md:w-[min(20rem,calc(100vw_-_30.25rem),calc((100dvh_-_11rem)/2))] grid-cols-10 gap-px border border-neutral-800 bg-neutral-800/70"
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
        {hardDrop?.trail.map(({ x, y, rows }) => (
          <div
            key={`drop-${hardDrop.count}-${x}`}
            data-testid="drop-trail"
            aria-hidden="true"
            className="drop-trail"
            style={{
              left: percent(x, BOARD_WIDTH),
              top: percent(y, BOARD_HEIGHT),
              width: percent(1, BOARD_WIDTH),
              height: percent(rows, BOARD_HEIGHT),
            }}
          />
        ))}
        {lineClear?.rows.map((y) => (
          <div
            key={`clear-${lineClear.count}-${y}`}
            data-testid="line-clear"
            aria-hidden="true"
            className="line-clear"
            style={{ top: percent(y, BOARD_HEIGHT), height: percent(1, BOARD_HEIGHT) }}
          />
        ))}
      </div>
    </CyberFrame>
  )
}
