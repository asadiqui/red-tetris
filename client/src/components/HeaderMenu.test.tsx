import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { roundStarted } from '../store/actions'
import { renderWithStore } from '../test/renderWithStore'
import { GameHeader } from './GameHeader'

const setup = () =>
  renderWithStore(
    <MemoryRouter>
      <GameHeader room="red" />
      <button type="button">elsewhere</button>
    </MemoryRouter>,
    { session: { phase: 'waiting' } },
  )

const menu = () => screen.getByRole('button', { name: 'Menu' })
const item = (name: string) => screen.getByRole('button', { name })

describe('HeaderMenu on a small screen', () => {
  it('opens and closes with the Menu button', async () => {
    setup()
    expect(menu()).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(menu())
    expect(menu()).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(menu().getAttribute('aria-controls')!)).toContainElement(
      item('Settings'),
    )
    await userEvent.click(menu())
    expect(menu()).toHaveAttribute('aria-expanded', 'false')
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(item('Settings'), { key: 'Escape' })],
    ['a press outside', () => fireEvent.pointerDown(document.body)],
    ['focus moving away', () => item('elsewhere').focus()],
  ])('closes on %s', async (_label, close) => {
    setup()
    await userEvent.click(menu())
    close()
    await waitFor(() => expect(menu()).toHaveAttribute('aria-expanded', 'false'))
  })

  it('stays open while focus and presses are inside it', async () => {
    setup()
    await userEvent.click(menu())
    await userEvent.tab()
    expect(item('Leaderboard')).toHaveFocus()
    fireEvent.pointerDown(item('Leaderboard'))
    fireEvent.keyDown(item('Leaderboard'), { key: 'ArrowDown' })
    expect(menu()).toHaveAttribute('aria-expanded', 'true')
  })

  it('closes when a panel opens, and gets the focus back when the panel closes', async () => {
    setup()
    await userEvent.click(menu())
    await userEvent.click(item('Settings'))
    expect(menu()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument()
    await userEvent.click(item('Close'))
    expect(menu()).toHaveFocus()
  })

  it('marks the item whose panel is open', async () => {
    setup()
    await userEvent.click(item('How to play'))
    expect(item('How to play')).toHaveAttribute('aria-expanded', 'true')
    expect(item('Settings')).toHaveAttribute('aria-expanded', 'false')
  })

  it('goes away when a round starts', async () => {
    const { store } = setup()
    await userEvent.click(menu())
    store.dispatch(roundStarted({ roundId: 'r1', players: [] }))
    await waitFor(() => expect(screen.queryByRole('navigation')).not.toBeInTheDocument())
  })
})
