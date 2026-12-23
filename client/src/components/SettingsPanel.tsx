import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { PIECE_TYPES } from '../engine/types'
import { paletteChosen } from '../store/actions'
import { PALETTES, type Palette } from '../store/settings'
import type { RootState } from '../store/store'
import { CELL_STYLE } from '../theme/pieceStyle'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON } from '../theme/ui'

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
  const firstFocus = useRef<HTMLInputElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    firstFocus.current?.focus()
    return () => opener?.focus()
  }, [])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const onCloseButton = document.activeElement === closeButton.current
    if (onCloseButton === event.shiftKey) return
    event.preventDefault()
    if (onCloseButton) dialog.current?.querySelector<HTMLInputElement>('input:checked')?.focus()
    else closeButton.current?.focus()
  }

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
        className={`${PANEL} flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto p-6`}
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
                  ref={checked ? firstFocus : undefined}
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

        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          className={`${PRIMARY_BUTTON} self-end`}
        >
          Close
        </button>
      </div>
    </div>
  )
}
