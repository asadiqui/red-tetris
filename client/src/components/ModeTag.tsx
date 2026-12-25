import type { BonusMode } from '@red-tetris/shared'
import { MODE_TEXT } from './modeText'

type ModeTagProps = {
  readonly mode: BonusMode
}

const TITLES: Readonly<Record<BonusMode, string>> = {
  classic: MODE_TEXT.classic.description,
  increased_gravity: 'Increased gravity',
  score_rush: MODE_TEXT.score_rush.description,
}

export function ModeTag({ mode }: ModeTagProps) {
  return (
    <span
      title={TITLES[mode]}
      className="shrink-0 rounded border border-crt-accent/60 px-1.5 font-sans text-[0.65rem] font-bold uppercase text-crt-accent"
    >
      {MODE_TEXT[mode].name}
    </span>
  )
}
