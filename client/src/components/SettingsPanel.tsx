import { useDispatch, useSelector } from 'react-redux'
import { muteToggled, paletteChosen, volumeChosen } from '../store/actions'
import { PALETTES, type Palette } from '../store/settings'
import type { RootState } from '../store/store'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON } from '../theme/ui'
import { PalettePreview } from './PalettePreview'
import { useModalKeys } from './useModalKeys'

type SettingsPanelProps = {
  readonly onClose: () => void
}

const PALETTE_TEXT: Readonly<Record<Palette, { name: string; description: string }>> = {
  red: { name: 'Red', description: 'The classic Red Tetris look.' },
  colorblind: {
    name: 'Colorblind safe',
    description: 'Okabe-Ito colours that stay distinct for most colour vision, with bold symbols.',
  },
  vivid: { name: 'Vivid', description: 'A bright, different hue for every piece.' },
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const dispatch = useDispatch()
  const current = useSelector((state: RootState) => state.settings.palette)
  const volume = useSelector((state: RootState) => state.settings.volume)
  const muted = useSelector((state: RootState) => state.settings.muted)
  const { dialog, onKeyDown } = useModalKeys(onClose)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
      onKeyDown={onKeyDown}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        tabIndex={-1}
        className={`${PANEL} outline-none flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto p-6`}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="settings-title" className={PANEL_TITLE}>
          Settings
        </h2>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-sans text-sm font-bold text-neutral-200">
            Piece colours
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {PALETTES.map((palette) => {
              const checked = palette === current
              return (
                <label
                  key={palette}
                  className={`relative flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-2 pt-4 text-center font-sans text-xs font-semibold transition-colors has-focus-visible:ring-2 has-focus-visible:ring-crt-accent sm:p-3 sm:pt-5 sm:text-sm ${checked ? 'border-crt-accent bg-crt-accent/10 text-neutral-100' : 'border-neutral-800 bg-black/40 text-neutral-300 hover:border-neutral-600'}`}
                >
                  <input
                    type="radio"
                    name="palette"
                    value={palette}
                    checked={checked}
                    aria-describedby={`palette-${palette}`}
                    onChange={() => dispatch(paletteChosen(palette))}
                    className="sr-only"
                  />
                  <PalettePreview palette={palette} />
                  {PALETTE_TEXT[palette].name}
                </label>
              )
            })}
          </div>
          <div className="grid font-sans text-xs text-neutral-400">
            {PALETTES.map((palette) => (
              <p
                key={palette}
                id={`palette-${palette}`}
                className={`[grid-area:1/1] ${palette === current ? '' : 'invisible'}`}
              >
                {PALETTE_TEXT[palette].description}
              </p>
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3 font-sans text-sm">
          <legend className="sr-only">Sound</legend>
          <div className="flex items-center justify-between">
            <span id="sound-switch-label" className="font-bold text-neutral-200">
              Sound
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={!muted}
              aria-labelledby="sound-switch-label"
              onClick={() => dispatch(muteToggled())}
              className="flex h-11 items-center gap-2 rounded-lg px-2 font-semibold text-neutral-100 focus-visible:outline-2 focus-visible:outline-crt-accent md:h-9"
            >
              {muted ? 'Off' : 'On'}
              <span
                aria-hidden="true"
                className={`flex h-6 w-11 items-center rounded-full border p-0.5 transition-colors ${muted ? 'justify-start border-neutral-600 bg-black/60' : 'justify-end border-crt-accent bg-crt-accent/30'}`}
              >
                <span
                  className={`h-4.5 w-4.5 rounded-full ${muted ? 'bg-neutral-500' : 'bg-crt-accent'}`}
                />
              </span>
            </button>
          </div>
          <label className="flex flex-col gap-2">
            <span className="flex justify-between text-neutral-200">
              Volume
              <span aria-hidden="true" className="font-normal text-neutral-400">
                {muted ? 'Muted' : `${volume}%`}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={10}
              value={volume}
              aria-valuetext={muted ? 'Muted' : `${volume}%`}
              onChange={(event) => dispatch(volumeChosen(event.target.valueAsNumber))}
              className="w-full accent-crt-accent"
            />
          </label>
          <p className="text-xs text-neutral-400">
            Press <kbd className="rounded border border-neutral-600 px-1.5 text-neutral-200">M</kbd>{' '}
            to turn the sound on or off at any time, also during a round.
          </p>
        </fieldset>

        <button type="button" onClick={onClose} className={`${PRIMARY_BUTTON} self-end`}>
          Close
        </button>
      </div>
    </div>
  )
}
