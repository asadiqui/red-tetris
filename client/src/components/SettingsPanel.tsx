import { useDispatch, useSelector } from 'react-redux'
import { PIECE_TYPES } from '../engine/types'
import { paletteChosen, volumeChosen } from '../store/actions'
import { PALETTES, type Palette } from '../store/settings'
import type { RootState } from '../store/store'
import { CELL_STYLE } from '../theme/pieceStyle'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON } from '../theme/ui'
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

function PalettePreview({ palette }: { readonly palette: Palette }) {
  return (
    <span data-palette={palette} data-testid={`preview-${palette}`} className="flex gap-1">
      {PIECE_TYPES.map((type) => (
        <span
          key={type}
          data-cell={type}
          className={`flex h-6 w-6 items-center justify-center font-mono text-[0.55rem] leading-none ${CELL_STYLE[type].className}`}
        >
          <span className="cell-glyph">{CELL_STYLE[type].glyph}</span>
        </span>
      ))}
    </span>
  )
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
          {PALETTES.map((palette) => {
            const checked = palette === current
            return (
              <label
                key={palette}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-sans transition-colors has-focus-visible:ring-2 has-focus-visible:ring-crt-accent ${checked ? 'border-crt-accent bg-crt-accent/10' : 'border-neutral-800 bg-black/40 hover:border-neutral-600'}`}
              >
                <input
                  type="radio"
                  name="palette"
                  value={palette}
                  checked={checked}
                  onChange={() => dispatch(paletteChosen(palette))}
                  className="h-4 w-4 shrink-0 accent-crt-accent"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-semibold text-neutral-100">
                    {PALETTE_TEXT[palette].name}
                  </span>
                  <span className="text-xs text-neutral-400">
                    {PALETTE_TEXT[palette].description}
                  </span>
                  <span aria-hidden="true" className="mt-1.5 flex">
                    <PalettePreview palette={palette} />
                  </span>
                </span>
              </label>
            )
          })}
        </fieldset>

        <label className="flex flex-col gap-2 font-sans text-sm">
          <span className="flex justify-between font-bold text-neutral-200">
            Sound volume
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

        <button type="button" onClick={onClose} className={`${PRIMARY_BUTTON} self-end`}>
          Close
        </button>
      </div>
    </div>
  )
}
