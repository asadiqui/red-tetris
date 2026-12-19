import { BOARD_HEIGHT } from '../engine/constants'
import type { SessionPlayer } from '../store/session'

type OpponentsProps = {
  readonly opponents: readonly SessionPlayer[]
  readonly roundRunning: boolean
}

type SpectrumProps = {
  readonly player: SessionPlayer
}

// Ten column heights as bars, tallest at BOARD_HEIGHT. The session already turns a null spectrum into zeros.
function Spectrum({ player }: SpectrumProps) {
  return (
    <div
      data-testid="spectrum"
      role="img"
      aria-label={`${player.playerName} column heights: ${player.spectrum.join(', ')}`}
      className="flex h-20 w-20 items-end gap-px border border-crt-line bg-crt-empty p-px"
    >
      {player.spectrum.map((height, column) => (
        <div
          key={column}
          data-spectrum-bar={height}
          className="flex-1 bg-crt-accent"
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
    <section aria-label="Opponents" className="flex flex-col gap-2">
      <h2 className="text-xs text-crt-accent">Opponents</h2>
      {opponents.length === 0 ? (
        <p className="text-xs">Playing solo</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {opponents.map((player) => (
            <li
              key={player.playerId}
              className={`flex flex-col gap-1 ${roundRunning && !player.active ? 'opacity-50' : ''}`}
            >
              <span className="text-xs">
                {player.playerName}
                {player.host && ' (host)'}
                {roundRunning && !player.active && ' (out)'}
              </span>
              <Spectrum player={player} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
