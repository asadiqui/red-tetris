import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { roundStarted } from '../store/actions'
import { renderWithStore, type StateOverrides } from '../test/renderWithStore'
import { GameHeader } from './GameHeader'

const solo = { roundId: 'r1', solo: true }

const renderHeader = (state: StateOverrides, room: string | null = 'red') =>
  renderWithStore(
    <MemoryRouter>
      <GameHeader room={room} />
    </MemoryRouter>,
    state,
  )

const running = { phase: 'running' } as const

describe('PauseButton', () => {
  it('pauses and resumes a solo round', async () => {
    const { store } = renderHeader({ session: running, play: solo })
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(store.getState().play.paused).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(store.getState().play.paused).toBe(false)
  })

  it.each([
    ['a round with other players', { ...solo, solo: false }, 'running', 'red'],
    ['a solo round after the top-out', { ...solo, toppedOut: true }, 'running', 'red'],
    ['a finished solo round', { ...solo, roundOver: true }, 'over', 'red'],
    ['a waiting room', { roundId: null }, 'waiting', 'red'],
    ['the landing page after leaving a solo round', solo, 'running', null],
  ] as const)('is not offered in %s', (_label, play, phase, room) => {
    renderHeader({ session: { phase }, play }, room)
    expect(screen.queryByRole('button', { name: /Pause|Resume/ })).not.toBeInTheDocument()
  })

  it('drops focus after a mouse click, so Space does not resume', async () => {
    const { store } = renderHeader({ session: running, play: solo })
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await userEvent.keyboard(' ')
    expect(store.getState().play.paused).toBe(true)
  })

  it('leaves Space to the hard drop while playing, and resumes with it while paused', async () => {
    const { store } = renderHeader({ session: running, play: solo })
    screen.getByRole('button', { name: 'Pause' }).focus()
    await userEvent.keyboard(' ')
    expect(store.getState().play.paused).toBe(false)
    await userEvent.keyboard('{Enter}')
    expect(store.getState().play.paused).toBe(true)
    await userEvent.keyboard(' ')
    expect(store.getState().play.paused).toBe(false)
  })

  it('shows Pause again for the next round', () => {
    const { store } = renderHeader({ session: running, play: { ...solo, paused: true } })
    act(() => {
      store.dispatch(
        roundStarted({
          roundId: 'r2',
          players: [{ playerId: 'me', playerName: 'Alice' }],
        }),
      )
    })
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
  })
})
