import { levelAt, linesToNextLevel } from '../game/level'

type LevelPanelProps = {
  readonly lines: number
}

export function LevelPanel({ lines }: LevelPanelProps) {
  const level = levelAt(lines)
  const toNext = linesToNextLevel(lines)

  return (
    <section aria-label="Your level" className="flex flex-col items-center font-sans">
      <p aria-live="polite" className="text-base font-bold text-neutral-100">
        Level{' '}
        <span
          key={level}
          data-testid="level"
          className={`inline-block font-mono tabular-nums text-crt-accent ${level > 0 ? 'level-up' : ''}`}
        >
          {level}
        </span>
      </p>
      <p className="text-xs text-neutral-400">
        {toNext} {toNext === 1 ? 'line' : 'lines'} to next
      </p>
    </section>
  )
}
