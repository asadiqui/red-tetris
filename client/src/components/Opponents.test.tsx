import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { member } from '../test/renderWithStore'
import { Opponents } from './Opponents'

const bars = (element: HTMLElement) =>
  [...element.querySelectorAll<HTMLElement>('[data-spectrum-bar]')].map((bar) => bar.style.height)

describe('Opponents', () => {
  it('lists each opponent with ten bars scaled to the board height', () => {
    const bob = member('bob', 'Bob', { spectrum: [0, 1, 2, 5, 10, 15, 20, 0, 0, 4] })
    render(<Opponents opponents={[bob]} roundRunning />)
    const spectrum = screen.getByRole('img', { name: /^Bob column heights/ })
    expect(bars(spectrum)).toEqual([
      '0%',
      '5%',
      '10%',
      '25%',
      '50%',
      '75%',
      '100%',
      '0%',
      '0%',
      '20%',
    ])
  })

  it('renders a zero spectrum as ten empty bars', () => {
    render(<Opponents opponents={[member('bob', 'Bob')]} roundRunning />)
    expect(bars(screen.getByTestId('spectrum'))).toEqual(Array(10).fill('0%'))
  })

  it('keeps bars inside the box for out-of-range heights', () => {
    const odd = member('bob', 'Bob', { spectrum: [-3, 25, 0, 0, 0, 0, 0, 0, 0, 0] })
    render(<Opponents opponents={[odd]} roundRunning />)
    expect(bars(screen.getByTestId('spectrum')).slice(0, 2)).toEqual(['0%', '100%'])
  })

  it('marks the host, and eliminated players only while the round runs', () => {
    const opponents = [
      member('bob', 'Bob', { host: true }),
      member('carol', 'Carol', { active: false }),
    ]
    const { rerender } = render(<Opponents opponents={opponents} roundRunning />)
    const list = screen.getByRole('list')
    expect(within(list).getByText('Bob (host)')).toBeInTheDocument()
    expect(within(list).getByText('Carol (out)')).toBeInTheDocument()

    rerender(<Opponents opponents={opponents} roundRunning={false} />)
    expect(screen.getByText('Carol')).toBeInTheDocument()
  })

  it('says solo when there are no opponents', () => {
    render(<Opponents opponents={[]} roundRunning />)
    expect(screen.getByText('Playing solo')).toBeInTheDocument()
    expect(screen.queryByTestId('spectrum')).toBeNull()
  })

  it('uses no table, canvas or svg', () => {
    const { container } = render(<Opponents opponents={[member('bob', 'Bob')]} roundRunning />)
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })
})
