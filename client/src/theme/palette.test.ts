// Checks the colours in index.css itself, since jsdom does not apply Tailwind styles.
import { describe, expect, it } from 'vitest'
import indexCss from '../index.css?raw'
import { PIECE_TYPES } from '../engine/types'
import { PALETTES } from '../store/settings'
import { CELL_STYLE } from './pieceStyle'

const block = (selector: string): string => {
  const start = indexCss.indexOf(`${selector} {`)
  expect(start, `${selector} block`).toBeGreaterThanOrEqual(0)
  return indexCss.slice(start, indexCss.indexOf('}', start))
}

const variables = (css: string): Record<string, string> =>
  Object.fromEntries(
    [...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().toLowerCase()]),
  )

const defaults = variables(block('@theme'))
const red = variables(block("[data-palette='red']"))
const colorblind = variables(block("[data-palette='colorblind']"))
const vivid = variables(block("[data-palette='vivid']"))
const letters = PIECE_TYPES.map((type) => type.toLowerCase())

// WCAG 2 relative luminance and contrast ratio for #rrggbb colours.
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const resolve = (value: string): string => {
  const reference = /^var\(--([\w-]+)\)$/.exec(value)
  return reference ? defaults[reference[1]] : value
}

const PALETTE_BLOCKS = { red, colorblind, vivid }
const PALETTE_VARIABLES = [
  ...letters.flatMap((letter) => [`color-cell-${letter}`, `color-glyph-${letter}`]),
  'glyph-opacity',
  'glyph-weight',
  'glyph-size',
].sort()

describe('piece cell palettes', () => {
  it('has a CSS block for every palette in the store, and no others', () => {
    expect(Object.keys(PALETTE_BLOCKS)).toEqual([...PALETTES])
    const styled = [...indexCss.matchAll(/\[data-palette='(\w+)'\] \{/g)].map((m) => m[1])
    expect(styled).toEqual([...PALETTES])
  })

  it('styles each piece cell from its own cell and glyph variable', () => {
    for (const type of PIECE_TYPES) {
      const letter = type.toLowerCase()
      expect(CELL_STYLE[type].className).toContain(`bg-cell-${letter}`)
      expect(CELL_STYLE[type].className).toContain(`text-glyph-${letter}`)
    }
  })

  it.each(PALETTES)(
    'sets every cell, glyph and glyph-strength variable in the %s palette, and nothing else',
    (palette) => {
      // A palette can wrap a preview inside another palette, so it must not inherit anything.
      expect(Object.keys(PALETTE_BLOCKS[palette]).sort()).toEqual(PALETTE_VARIABLES)
    },
  )

  it('keeps the red palette equal to the page defaults', () => {
    for (const letter of letters) {
      expect(resolve(red[`color-cell-${letter}`])).toBe(defaults[`color-cell-${letter}`])
      expect(resolve(red[`color-glyph-${letter}`])).toBe(defaults[`color-glyph-${letter}`])
      expect(defaults[`color-cell-${letter}`]).toBe(defaults[`color-piece-${letter}`])
    }
  })

  it('uses the Okabe-Ito colours in the colorblind palette', () => {
    expect(letters.map((letter) => colorblind[`color-cell-${letter}`]).sort()).toEqual(
      ['#56b4e9', '#0072b2', '#e69f00', '#f0e442', '#009e73', '#cc79a7', '#d55e00'].sort(),
    )
  })

  it.each(PALETTES)('gives every piece a different colour in the %s palette', (palette) => {
    const cells = letters.map((letter) => resolve(PALETTE_BLOCKS[palette][`color-cell-${letter}`]))
    expect(new Set(cells).size).toBe(PIECE_TYPES.length)
  })

  it.each(['colorblind', 'vivid'] as const)(
    'makes every glyph readable on its cell in the %s palette (WCAG AA, 4.5:1)',
    (palette) => {
      const block = PALETTE_BLOCKS[palette]
      for (const letter of letters) {
        const ratio = contrast(block[`color-glyph-${letter}`], block[`color-cell-${letter}`])
        expect(ratio, `piece ${letter}`).toBeGreaterThanOrEqual(4.5)
      }
    },
  )

  it.each(['colorblind', 'vivid'] as const)(
    'makes every %s cell stand out from the empty board',
    (palette) => {
      for (const letter of letters) {
        const cell = PALETTE_BLOCKS[palette][`color-cell-${letter}`]
        expect(contrast(cell, defaults['color-crt-empty']), `piece ${letter}`).toBeGreaterThan(3)
      }
    },
  )

  it('shows glyphs at full strength only in the colorblind palette', () => {
    expect(colorblind['glyph-opacity']).toBe('1')
    expect(colorblind['glyph-weight']).toBe('700')
    for (const block of [red, vivid]) {
      expect(block['glyph-opacity']).toBe('0.6')
      expect(block['glyph-size']).toBe('1em')
    }
    expect(block('.cell-glyph')).toContain('opacity: var(--glyph-opacity')
  })
})
