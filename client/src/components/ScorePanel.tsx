import { formatScore } from './formatScore'

type ScorePanelProps = {
  readonly score: number
}

export function ScorePanel({ score }: ScorePanelProps) {
  return (
    <section aria-label="Your score" className="flex flex-col items-center gap-2">
      <h2 className="font-display text-sm leading-7 text-neutral-100">Score</h2>
      <p
        data-testid="own-score"
        aria-live="polite"
        className="w-full rounded-lg border border-neutral-800 bg-black/50 px-1 py-2 text-center font-display text-base leading-8 text-crt-accent"
      >
        {formatScore(score)}
      </p>
    </section>
  )
}
