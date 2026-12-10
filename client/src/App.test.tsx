import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BOARD_HEIGHT, BOARD_WIDTH } from './engine/constants'
import App from './App'

describe('App', () => {
  it('renders the title', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Red tetris' })).toBeInTheDocument()
  })

  it('renders a full board', () => {
    const { container } = render(<App />)
    expect(container.querySelectorAll('[data-cell]')).toHaveLength(BOARD_WIDTH * BOARD_HEIGHT)
  })
})
