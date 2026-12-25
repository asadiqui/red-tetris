import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LevelPanel } from './LevelPanel'

describe('LevelPanel', () => {
  it.each([
    [0, 'Level 0', '10 lines to next'],
    [9, 'Level 0', '1 line to next'],
    [10, 'Level 1', '10 lines to next'],
    [104, 'Level 10', '6 lines to next'],
  ])('at %i lines shows %s and %s', (lines, level, toNext) => {
    render(<LevelPanel lines={lines} />)
    const panel = screen.getByRole('region', { name: 'Your level' })
    expect(panel).toHaveTextContent(level)
    expect(panel).toHaveTextContent(toNext)
  })

  it('flashes on each new level, but not at the start or within a level', () => {
    const { rerender } = render(<LevelPanel lines={0} />)
    expect(screen.getByTestId('level')).not.toHaveClass('level-up')
    rerender(<LevelPanel lines={10} />)
    const first = screen.getByTestId('level')
    expect(first).toHaveClass('level-up')
    rerender(<LevelPanel lines={12} />)
    expect(screen.getByTestId('level')).toBe(first)
    rerender(<LevelPanel lines={20} />)
    expect(screen.getByTestId('level')).not.toBe(first)
  })
})
