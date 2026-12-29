import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StarLink } from './StarLink'

describe('StarLink', () => {
  it('opens the project on GitHub in a new tab, without access to the game page', () => {
    render(<StarLink />)
    const link = screen.getByRole('link', {
      name: 'Give it a star on GitHub (opens in a new tab)',
    })
    expect(link).toHaveAttribute('href', 'https://github.com/belmqadem/red-tetris')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('draws the star as text, with no image or SVG', () => {
    const { container } = render(<StarLink />)
    expect(screen.getByText('\u2605')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('img, svg, canvas')).toBeNull()
  })
})
