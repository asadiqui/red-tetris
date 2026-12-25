import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { member } from '../test/renderWithStore'
import { Scoreboard } from './Scoreboard'

const ranked = [
  member('bob', 'Bob', { score: 1500 }),
  member('me', 'Alice', { score: 800 }),
  member('carol', 'Carol', { score: 0 }),
]

describe('Scoreboard', () => {
  it('lists players in the order given, with rank, name and score', () => {
    render(<Scoreboard players={ranked} playerId="me" />)
    const rows = within(screen.getByRole('region', { name: 'Final scores' })).getAllByRole(
      'listitem',
    )
    expect(rows.map((row) => row.textContent)).toEqual(['1Bob1,500', '2Alice (you)800', '3Carol0'])
  })

  it('highlights your row', () => {
    render(<Scoreboard players={ranked} playerId="me" />)
    const rows = screen.getAllByTestId('final-score')
    expect(rows[1]).toHaveAttribute('aria-current', 'true')
    expect(rows[0]).not.toHaveAttribute('aria-current')
  })

  it('tags only the winner, whatever their rank', () => {
    render(<Scoreboard players={ranked} playerId="me" winnerId="carol" />)
    const rows = screen.getAllByTestId('final-score')
    expect(rows.map((row) => row.textContent?.includes('Winner'))).toEqual([false, false, true])
  })

  it.each([undefined, null, 'gone'])('tags nobody when the winner is %s', (winnerId) => {
    render(<Scoreboard players={ranked} playerId="me" winnerId={winnerId} />)
    expect(screen.queryByText('Winner')).toBeNull()
  })

  it('marks nobody when you are not listed', () => {
    render(<Scoreboard players={ranked} playerId={null} />)
    expect(screen.queryByText('(you)')).toBeNull()
  })
})
