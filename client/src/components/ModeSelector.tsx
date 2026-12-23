import type { BonusMode } from '@red-tetris/shared'
import { useId } from 'react'
import { useSelector } from 'react-redux'
import type { RootState } from '../store/store'
import { MODE_TEXT, MODES } from './modeText'

type ModeSelectorProps = {
  readonly legend: string
  readonly onChoose: (mode: BonusMode) => void
  readonly compact?: boolean
}

export function ModeSelector({ legend, onChoose, compact = false }: ModeSelectorProps) {
  const current = useSelector((state: RootState) => state.session.mode)
  const groupName = useId()

  return (
    <fieldset className="w-full text-left">
      <legend className="mb-2 font-sans text-sm font-bold text-neutral-200">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {MODES.map((mode) => {
          const checked = mode === current
          return (
            <label
              key={mode}
              title={mode === 'increased_gravity' ? 'Increased gravity' : undefined}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border font-sans transition-colors has-focus-visible:ring-2 has-focus-visible:ring-crt-accent ${compact ? 'px-3 py-2' : 'p-3'} ${checked ? 'border-crt-accent bg-crt-accent/10' : 'border-neutral-800 bg-black/40 hover:border-neutral-600'}`}
            >
              <input
                type="radio"
                name={groupName}
                value={mode}
                checked={checked}
                onChange={() => onChoose(mode)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-crt-accent outline-none"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-semibold text-neutral-100">
                  {MODE_TEXT[mode].name}
                </span>
                {!compact && (
                  <span className="text-xs text-neutral-400">{MODE_TEXT[mode].description}</span>
                )}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
