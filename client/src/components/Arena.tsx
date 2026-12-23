import type { ReactNode } from 'react'
import type { SessionPlayer } from '../store/session'
import { CyberFrame } from './CyberFrame'
import { OpponentList } from './Opponents'
import { splitOpponents, type OpponentSide } from './opponentSides'

type ArenaProps = {
  readonly board: ReactNode
  readonly next?: ReactNode
  readonly score?: ReactNode
  readonly opponents: readonly SessionPlayer[]
  readonly roundRunning: boolean
}

const LAYOUT = {
  withNext:
    "[grid-template-areas:'board'_'next'_'left'_'right'] sm:[grid-template-areas:'board_next'_'left_right'] md:grid-rows-[auto_1fr] md:[grid-template-areas:'left_board_next'_'left_board_right']",
  withoutNext:
    "[grid-template-areas:'board'_'left'_'right'] sm:[grid-template-areas:'board_board'_'left_right'] md:[grid-template-areas:'left_board_right']",
} as const

const SIDE_AREA: Readonly<Record<OpponentSide, string>> = {
  left: '[grid-area:left]',
  right: '[grid-area:right]',
}

const SIDE_PANEL = 'w-full max-w-xs sm:w-48'

export function Arena({ board, next, score, opponents, roundRunning }: ArenaProps) {
  const sides = splitOpponents(opponents)
  const layout = next === undefined ? LAYOUT.withoutNext : LAYOUT.withNext

  return (
    <div
      data-testid="arena"
      className={`grid w-full grid-cols-1 items-start justify-items-center gap-4 sm:w-auto sm:grid-cols-[auto_12rem] md:grid-cols-[12rem_auto_12rem] ${layout}`}
    >
      <div className="[grid-area:board]">{board}</div>
      {next !== undefined && (
        <div className={`${SIDE_PANEL} flex flex-col gap-4 [grid-area:next]`}>
          <CyberFrame size="small" innerClassName="p-4">
            {next}
          </CyberFrame>
          {score !== undefined && (
            <CyberFrame size="small" innerClassName="p-4">
              {score}
            </CyberFrame>
          )}
        </div>
      )}
      {opponents.length === 0 ? (
        <CyberFrame size="small" className={`${SIDE_PANEL} ${SIDE_AREA.left}`} innerClassName="p-4">
          <section aria-label="Opponents">
            <p className="font-sans text-sm text-neutral-400">Playing solo</p>
          </section>
        </CyberFrame>
      ) : (
        (['left', 'right'] as const).map(
          (side) =>
            sides[side].length > 0 && (
              <div key={side} className={`${SIDE_PANEL} ${SIDE_AREA[side]}`}>
                <OpponentList side={side} opponents={sides[side]} roundRunning={roundRunning} />
              </div>
            ),
        )
      )}
    </div>
  )
}
