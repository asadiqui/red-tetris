import { BOARD_HEIGHT } from '../engine/constants'
import type { SessionPlayer } from '../store/session'
import { CyberFrame } from './CyberFrame'
import { formatScore } from './formatScore'
import type { OpponentSide } from './opponentSides'

type OpponentListProps = {
  readonly side: OpponentSide
  readonly opponents: readonly SessionPlayer[]
  readonly roundRunning: boolean
}

type OpponentCardProps = {
  readonly player: SessionPlayer
  readonly roundRunning: boolean
}

type SpectrumProps = {
  readonly player: SessionPlayer
}

function Spectrum({ player }: SpectrumProps) {
  return (
    <div
      data-testid="spectrum"
      role="img"
      aria-label={`${player.playerName} column heights: ${player.spectrum.join(', ')}`}
      className="flex h-14 w-full items-end gap-0.5 rounded-md border border-neutral-800 bg-black/50 px-2 pt-2 pb-1"
    >
      {player.spectrum.map((height, column) => (
        <div
          key={column}
          data-spectrum-bar={height}
          className="flex-1 rounded-t-xs bg-linear-to-t from-piece-j to-crt-accent shadow-[0_0_6px_rgba(255,77,61,0.5)]"
          style={{
            height: `${(Math.min(Math.max(height, 0), BOARD_HEIGHT) / BOARD_HEIGHT) * 100}%`,
          }}
        />
      ))}
    </div>
  )
}

const TAG =
  'shrink-0 rounded-xs border px-1 py-px font-sans text-[0.625rem] font-bold uppercase leading-none tracking-wide'

function OpponentCard({ player, roundRunning }: OpponentCardProps) {
  const out = roundRunning && !player.active
  return (
    <li data-testid="opponent" className={out ? 'opacity-50' : ''}>
      <CyberFrame size="small" innerClassName="flex flex-col gap-2.5 p-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${out ? 'bg-neutral-500' : 'bg-green-500 shadow-[0_0_6px_#22c55e]'}`}
          />
          <span
            title={player.playerName}
            className="min-w-0 flex-1 truncate font-sans text-sm font-semibold text-neutral-100"
          >
            {player.playerName}
          </span>
          {player.host && (
            <span className={`${TAG} border-crt-accent/60 text-crt-accent`}>Host</span>
          )}
          {out && <span className={`${TAG} border-neutral-600 text-neutral-400`}>Out</span>}
          <span
            data-testid="opponent-score"
            className="shrink-0 font-mono text-sm font-bold tabular-nums text-neutral-200"
          >
            <span className="sr-only">score </span>
            {formatScore(player.score)}
          </span>
        </div>
        <Spectrum player={player} />
      </CyberFrame>
    </li>
  )
}

export function OpponentList({ side, opponents, roundRunning }: OpponentListProps) {
  return (
    <section aria-label={`Opponents, ${side}`}>
      <ul className="flex flex-col gap-4">
        {opponents.map((player) => (
          <OpponentCard key={player.playerId} player={player} roundRunning={roundRunning} />
        ))}
      </ul>
    </section>
  )
}
