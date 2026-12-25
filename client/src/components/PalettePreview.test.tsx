import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { shapeCells } from '../engine/shapes'
import { PIECE_TYPES, type CellOffset, type Rotation } from '../engine/types'
import { PALETTES } from '../store/settings'
import { PalettePreview } from './PalettePreview'

const COLUMNS = 8
const ROTATIONS: readonly Rotation[] = [0, 1, 2, 3]

const outline = (cells: readonly CellOffset[]) => {
  const left = Math.min(...cells.map(({ x }) => x))
  const top = Math.min(...cells.map(({ y }) => y))
  return cells
    .map(({ x, y }) => `${x - left},${y - top}`)
    .sort()
    .join(' ')
}

describe('PalettePreview', () => {
  it.each(PALETTES)('shows its own colours, whatever the page uses: %s', (palette) => {
    render(
      <main data-palette="red">
        <PalettePreview palette={palette} />
      </main>,
    )
    expect(screen.getByTestId(`preview-${palette}`)).toHaveAttribute('data-palette', palette)
  })

  it.each(PIECE_TYPES)('holds one real %s piece', (type) => {
    render(<PalettePreview palette="red" />)
    const cells = [...screen.getByTestId('preview-red').querySelectorAll('[data-cell]')].flatMap(
      (cell, index) =>
        cell.getAttribute('data-cell') === type
          ? [{ x: index % COLUMNS, y: Math.floor(index / COLUMNS) }]
          : [],
    )
    expect(ROTATIONS.map((rotation) => outline(shapeCells(type, rotation)))).toContain(
      outline(cells),
    )
  })
})
