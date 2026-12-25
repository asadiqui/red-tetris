import type { BonusMode } from '@red-tetris/shared'
import { useId, type ReactNode } from 'react'
import { useSelector } from 'react-redux'
import type { RootState } from '../store/store'
import { MODE_TEXT, MODES } from './modeText'

const LEGEND = 'mb-2 font-sans text-sm font-bold text-neutral-200'
const TILE = 'flex flex-col gap-0.5 rounded-lg border font-sans text-sm font-semibold'
const CHOSEN_TILE = 'border-crt-accent bg-crt-accent/10 text-neutral-100'
const OTHER_TILE = 'border-neutral-800 bg-black/40 text-neutral-300'

const tileTitle = (mode: BonusMode) =>
  mode === 'increased_gravity' ? 'Increased gravity' : undefined

function Description({ children }: { readonly children: ReactNode }) {
  return <span className="text-xs font-normal text-neutral-400">{children}</span>
}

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
      <legend className={LEGEND}>{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {MODES.map((mode) => {
          const checked = mode === current
          return (
            <label
              key={mode}
              title={tileTitle(mode)}
              className={`${TILE} relative cursor-pointer transition-colors has-focus-visible:ring-2 has-focus-visible:ring-crt-accent ${compact ? 'px-3 py-2 text-center' : 'p-3'} ${checked ? CHOSEN_TILE : `${OTHER_TILE} hover:border-neutral-600`}`}
            >
              <input
                type="radio"
                name={groupName}
                value={mode}
                checked={checked}
                onChange={() => onChoose(mode)}
                className="sr-only"
              />
              {MODE_TEXT[mode].name}
              {!compact && <Description>{MODE_TEXT[mode].description}</Description>}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

export function ModeDisplay({ legend }: { readonly legend: string }) {
  const current = useSelector((state: RootState) => state.session.mode)
  const shown = MODES.includes(current) ? MODES : [...MODES, current]

  return (
    <div className="w-full">
      <p aria-live="polite" data-testid="mode" className="sr-only">
        {legend}: {MODE_TEXT[current].name}. {MODE_TEXT[current].description}
      </p>
      <div aria-hidden="true">
        <p className={LEGEND}>
          {legend} <span className="font-normal text-neutral-500">(chosen by the host)</span>
        </p>
        <div className="grid grid-cols-2 gap-2">
          {shown.map((mode) => (
            <div
              key={mode}
              data-mode={mode}
              data-chosen={mode === current}
              title={tileTitle(mode)}
              className={`${TILE} p-3 ${mode === current ? CHOSEN_TILE : `${OTHER_TILE} opacity-50`}`}
            >
              {MODE_TEXT[mode].name}
              <Description>{MODE_TEXT[mode].description}</Description>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
