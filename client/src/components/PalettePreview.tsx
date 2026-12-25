import type { Cell } from '../engine/types'
import type { Palette } from '../store/settings'
import { CELL_STYLE } from '../theme/pieceStyle'

type PalettePreviewProps = {
  readonly palette: Palette
}

const PILE = ['   LLL T', 'JJJLZZTT', 'OOJSSZZT', 'OOSSIIII']

const CELLS = PILE.flatMap((row) =>
  row.split('').map((char) => (char === ' ' ? 'empty' : char) as Exclude<Cell, 'penalty'>),
)

export function PalettePreview({ palette }: PalettePreviewProps) {
  return (
    <span
      aria-hidden="true"
      data-palette={palette}
      data-testid={`preview-${palette}`}
      className="block w-full"
    >
      <span className="grid grid-cols-8 gap-px [--glyph-size:1em]">
        {CELLS.map((cell, index) => (
          <span
            key={index}
            data-cell={cell}
            className={`flex aspect-square items-center justify-center overflow-hidden font-mono text-[0.3rem] leading-none sm:text-[0.45rem] ${cell === 'empty' ? '' : CELL_STYLE[cell].className}`}
          >
            {cell !== 'empty' && <span className="cell-glyph">{CELL_STYLE[cell].glyph}</span>}
          </span>
        ))}
      </span>
    </span>
  )
}
