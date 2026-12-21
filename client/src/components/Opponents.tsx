import { BOARD_HEIGHT } from '../engine/constants'
import type { SessionPlayer } from '../store/session'

type OpponentsProps = {
  readonly opponents: readonly SessionPlayer[]
  readonly roundRunning: boolean
}

type SpectrumProps = {
  readonly player: SessionPlayer
}

function Avatar() {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-10 w-10 shrink-0 items-end justify-center overflow-hidden rounded-full bg-neutral-800 ring-1 ring-neutral-700"
    >
      <span className="absolute top-2 h-3.5 w-3.5 rounded-full bg-neutral-400" />
      <span className="h-3.5 w-6 rounded-t-full bg-neutral-400" />
    </span>
  )
}

// Ten column heights as bars, tallest at BOARD_HEIGHT. The session already turns a null spectrum into zeros.
function Spectrum({ player }: SpectrumProps) {
  return (
    <div
      data-testid="spectrum"
      role="img"
      aria-label={`${player.playerName} column heights: ${player.spectrum.join(', ')}`}
      className="flex h-16 w-full items-end gap-0.5 rounded-lg border border-neutral-800 bg-black/50 px-3 pt-3 pb-2"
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

export function Opponents({ opponents, roundRunning }: OpponentsProps) {
  return (
    <section aria-label="Opponents" className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-semibold text-neutral-400">Opponents</h2>
      {opponents.length === 0 ? (
        <p className="font-sans text-sm text-neutral-400">Playing solo</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {opponents.map((player) => {
            const out = roundRunning && !player.active
            return (
              <li
                key={player.playerId}
                className={`flex flex-col gap-3 ${out ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center gap-3 border-b border-neutral-800 pb-3">
                  <Avatar />
                  <span className="min-w-0 flex-1 truncate font-sans text-base font-semibold text-neutral-100">
                    {player.playerName}
                    {player.host && ' (host)'}
                    {out && ' (out)'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 self-end rounded-full ${out ? 'bg-neutral-500' : 'bg-green-500 shadow-[0_0_8px_#22c55e]'}`}
                  />
                </div>
                <Spectrum player={player} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
