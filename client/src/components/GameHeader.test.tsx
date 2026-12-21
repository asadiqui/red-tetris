import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { roundStarted, type ConnectionStatus } from '../store/actions'
import type { SessionPhase } from '../store/session'
import { renderWithStore } from '../test/renderWithStore'
import { GameHeader } from './GameHeader'

type HeaderState = {
  readonly connection?: ConnectionStatus
  readonly phase?: SessionPhase
  readonly toppedOut?: boolean
}

const renderHeader = (room: string | null, state: HeaderState = {}) =>
  renderWithStore(
    <MemoryRouter>
      <GameHeader room={room} />
    </MemoryRouter>,
    {
      session: { connection: state.connection ?? 'connected', phase: state.phase ?? 'waiting' },
      play: { toppedOut: state.toppedOut ?? false },
    },
  )

describe('GameHeader', () => {
  it('gives every page a hidden Red Tetris heading', () => {
    renderHeader(null)
    expect(screen.getByRole('heading', { level: 1, name: 'Red Tetris' })).toHaveClass('sr-only')
  })

  it('has no settings button', () => {
    renderHeader('red')
    expect(screen.queryByRole('button', { name: /settings/i })).not.toBeInTheDocument()
  })

  it('hides the room, connection and Leave on pages without a room', () => {
    renderHeader(null)
    expect(screen.queryByText(/Room:/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('connection')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leave' })).not.toBeInTheDocument()
  })

  it('shows the room name exactly as given, with a copy button', () => {
    renderHeader('Red Room/42')
    expect(screen.getByText('Red Room/42')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy room name Red Room/42' })).toBeInTheDocument()
  })

  it('keeps the full room name in a tooltip when a long name is cut short', () => {
    const longRoom = 'r'.repeat(64)
    renderHeader(longRoom)
    expect(screen.getByText(longRoom)).toHaveAttribute('title', longRoom)
  })

  it.each([
    ['connected', 'Live'],
    ['connecting', 'Connecting'],
    ['disconnected', 'Offline'],
  ] as const)('labels a %s connection as %s', (connection, label) => {
    renderHeader('red', { connection })
    expect(screen.getByTestId('connection')).toHaveTextContent(label)
  })

  describe('outside a round', () => {
    it.each([
      // The session keeps its last phase after leaving, so the landing page can see 'running'.
      ['the landing page after a round', null, 'running'],
      ['a waiting room', 'red', 'waiting'],
      ['a finished round', 'red', 'over'],
    ] as const)('on %s the logo links home and How to Play is offered', (_label, room, phase) => {
      renderHeader(room, { phase })
      expect(screen.getByRole('link', { name: 'Red Tetris home' })).toHaveAttribute('href', '/')
      expect(screen.getByRole('link', { name: 'Red Tetris home' })).toContainElement(
        screen.getByTestId('logo-shine'),
      )
      expect(screen.getByRole('button', { name: 'How to play' })).toBeInTheDocument()
    })

    it('opens and closes the How to Play panel', async () => {
      renderHeader('red')
      await userEvent.click(screen.getByRole('button', { name: 'How to play' }))
      expect(screen.getByRole('dialog', { name: 'How to play' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('leaves in one click from the waiting room', async () => {
      renderHeader('red', { phase: 'waiting' })
      await userEvent.click(screen.getByRole('button', { name: 'Leave' }))
      expect(screen.queryByRole('button', { name: 'Leave and forfeit?' })).not.toBeInTheDocument()
    })
  })

  describe('during a round', () => {
    it('shows the logo without a link and hides How to Play', () => {
      renderHeader('red', { phase: 'running' })
      expect(screen.getByTestId('header-logo')).toBeInTheDocument()
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
      expect(screen.queryByTestId('logo-shine')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'How to play' })).not.toBeInTheDocument()
    })

    it('closes an open How to Play panel when the round starts', async () => {
      const { store } = renderHeader('red')
      await userEvent.click(screen.getByRole('button', { name: 'How to play' }))
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      act(() => {
        store.dispatch(roundStarted({ roundId: 'r1', players: [] }))
      })

      expect(store.getState().session.phase).toBe('running')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('asks for a second click to leave while you are still playing', async () => {
      renderHeader('red', { phase: 'running' })
      await userEvent.click(screen.getByRole('button', { name: 'Leave' }))
      expect(screen.getByRole('button', { name: 'Leave and forfeit?' })).toBeInTheDocument()
    })

    it('leaves in one click once you have topped out', async () => {
      renderHeader('red', { phase: 'running', toppedOut: true })
      await userEvent.click(screen.getByRole('button', { name: 'Leave' }))
      expect(screen.queryByRole('button', { name: 'Leave and forfeit?' })).not.toBeInTheDocument()
    })
  })
})
