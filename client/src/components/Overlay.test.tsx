import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Overlay } from './Overlay'

describe('Overlay', () => {
  it('covers the page and holds its card', () => {
    render(
      <Overlay>
        <p>Card</p>
      </Overlay>,
    )
    const overlay = screen.getByTestId('overlay')
    expect(overlay).toHaveClass('fixed', 'inset-0')
    expect(overlay).toContainElement(screen.getByText('Card'))
  })

  it('sits below the header so Leave and How to play stay usable', () => {
    render(
      <Overlay>
        <p>Card</p>
      </Overlay>,
    )
    expect(screen.getByTestId('overlay')).toHaveClass('z-40')
  })

  it('is not a modal dialog', () => {
    render(
      <Overlay>
        <p>Card</p>
      </Overlay>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
