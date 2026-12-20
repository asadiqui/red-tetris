import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AnimatedBackground } from './AnimatedBackground'
import { FLOATING_PIECES } from './floatingPieces'

describe('AnimatedBackground', () => {
  it('is hidden from assistive technology', () => {
    render(<AnimatedBackground />)
    expect(screen.getByTestId('animated-background')).toHaveAttribute('aria-hidden', 'true')
  })

  it('builds every floating piece from four cubes with six faces each', () => {
    render(<AnimatedBackground />)
    const pieces = screen.getAllByTestId('floating-piece')
    expect(pieces).toHaveLength(FLOATING_PIECES.length)
    for (const piece of pieces) {
      const cubes = piece.querySelectorAll('.bg3d-cube')
      expect(cubes).toHaveLength(4)
      for (const cube of cubes) expect(cube.querySelectorAll('.bg3d-face')).toHaveLength(6)
    }
  })

  it('uses each of the seven tetromino shapes once, each with four distinct cells', () => {
    const shapes = new Set(FLOATING_PIECES.map((piece) => JSON.stringify(piece.cells)))
    expect(shapes.size).toBe(7)
    for (const piece of FLOATING_PIECES) {
      expect(new Set(piece.cells.map((cell) => cell.join(','))).size).toBe(4)
    }
  })

  it('starts pieces mid-flight so the screen is never empty on load', () => {
    for (const piece of FLOATING_PIECES) {
      expect(piece.delay).toBeLessThan(0)
      expect(-piece.delay).toBeLessThan(piece.duration)
    }
  })

  it('uses no table, canvas or SVG', () => {
    const { container } = render(<AnimatedBackground />)
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })
})
