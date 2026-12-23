import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { member } from '../test/renderWithStore'
import { OpponentList } from './Opponents'

const bars = (element: HTMLElement) =>
  [...element.querySelectorAll<HTMLElement>('[data-spectrum-bar]')].map((bar) => bar.style.height)

describe('OpponentList', () => {
  it('labels the list with its side of the board', () => {
    render(<OpponentList side="right" opponents={[member('bob', 'Bob')]} roundRunning />)
    expect(screen.getByRole('region', { name: 'Opponents, right' })).toBeInTheDocument()
  })

  it('shows each opponent with ten bars scaled to the board height', () => {
    const bob = member('bob', 'Bob', { spectrum: [0, 1, 2, 5, 10, 15, 20, 0, 0, 4] })
    render(<OpponentList side="left" opponents={[bob]} roundRunning />)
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
    render(<OpponentList side="left" opponents={[member('bob', 'Bob')]} roundRunning />)
    expect(bars(screen.getByTestId('spectrum'))).toEqual(Array(10).fill('0%'))
  })

  it('keeps bars inside the box for out-of-range heights', () => {
    const odd = member('bob', 'Bob', { spectrum: [-3, 25, 0, 0, 0, 0, 0, 0, 0, 0] })
    render(<OpponentList side="left" opponents={[odd]} roundRunning />)
    expect(bars(screen.getByTestId('spectrum')).slice(0, 2)).toEqual(['0%', '100%'])
  })

  it('tags the host, and eliminated players only while the round runs', () => {
    const opponents = [
      member('bob', 'Bob', { host: true }),
      member('carol', 'Carol', { active: false }),
    ]
    const { rerender } = render(<OpponentList side="left" opponents={opponents} roundRunning />)
    const [bob, carol] = screen.getAllByTestId('opponent')
    expect(within(bob).getByText('Host')).toBeInTheDocument()
    expect(within(carol).getByText('Out')).toBeInTheDocument()
    expect(within(bob).queryByText('Out')).toBeNull()
    expect(carol).toHaveClass('opacity-50')

    rerender(<OpponentList side="left" opponents={opponents} roundRunning={false} />)
    const carolAfter = screen.getAllByTestId('opponent')[1]
    expect(within(carolAfter).queryByText('Out')).toBeNull()
    expect(carolAfter).not.toHaveClass('opacity-50')
  })

  it('shows no avatar, and the full name on hover when it is cut short', () => {
    const name = 'Carol_with_a_very_long_name_indeed'
    render(<OpponentList side="left" opponents={[member('carol', name)]} roundRunning />)
    const card = screen.getByTestId('opponent')
    expect(within(card).getByText(name)).toHaveAttribute('title', name)
    expect(within(card).getByText(name)).toHaveClass('truncate')
    expect(card.querySelectorAll('.rounded-full')).toHaveLength(1)
  })

  it('shows the score of each opponent with grouped thousands', () => {
    render(
      <OpponentList side="left" opponents={[member('bob', 'Bob', { score: 2300 })]} roundRunning />,
    )
    expect(screen.getByTestId('opponent-score')).toHaveTextContent('score 2,300')
  })

  it('puts each opponent in its own frame', () => {
    render(
      <OpponentList
        side="left"
        opponents={[member('bob', 'Bob'), member('carol', 'Carol')]}
        roundRunning
      />,
    )
    for (const card of screen.getAllByTestId('opponent')) {
      expect(within(card).getAllByTestId('cyber-frame')).toHaveLength(1)
    }
  })

  it('uses no table, canvas or svg', () => {
    const { container } = render(
      <OpponentList side="left" opponents={[member('bob', 'Bob')]} roundRunning />,
    )
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })
})
