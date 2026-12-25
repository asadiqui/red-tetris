import type { SessionPlayer } from '../store/session'
import { formatScore } from './formatScore'

type ScoreboardProps = {
  readonly players: readonly SessionPlayer[]
  readonly playerId: string | null
  readonly winnerId?: string | null
}

export function Scoreboard({ players, playerId, winnerId = null }: ScoreboardProps) {
  return (
    <section aria-label="Final scores" className="flex w-full flex-col gap-2 text-left">
      <h3 className="font-sans text-xs font-bold uppercase tracking-wide text-neutral-400">
        Scores
      </h3>
      <ol className="flex flex-col gap-1">
        {players.map((player, index) => {
          const you = player.playerId === playerId
          return (
            <li
              key={player.playerId}
              data-testid="final-score"
              aria-current={you ? 'true' : undefined}
              className={`flex items-center gap-3 rounded-md border px-3 py-1.5 ${you ? 'border-crt-accent/60 bg-crt-accent/10' : 'border-neutral-800 bg-black/40'}`}
            >
              <span className="w-5 shrink-0 font-mono text-sm text-neutral-500">{index + 1}</span>
              <span
                title={player.playerName}
                className="min-w-0 flex-1 truncate font-sans text-sm font-semibold text-neutral-100"
              >
                {player.playerName}
                {you && <span className="text-crt-accent"> (you)</span>}
              </span>
              {player.playerId === winnerId && (
                <span className="shrink-0 rounded bg-crt-accent px-1.5 py-0.5 font-sans text-xs font-bold text-black">
                  Winner
                </span>
              )}
              <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-neutral-100">
                {formatScore(player.score)}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
