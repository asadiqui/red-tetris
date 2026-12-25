import type { BonusMode } from '@red-tetris/shared'
import { act, screen, waitFor, waitForElementToBeRemoved } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { roundStarted, type ConnectionStatus } from '../store/actions'
import type { SessionPhase } from '../store/session'
import { renderWithStore } from '../test/renderWithStore'
import { GameHeader } from './GameHeader'

type HeaderState = {
  readonly connection?: ConnectionStatus
  readonly phase?: SessionPhase
  readonly toppedOut?: boolean
  readonly mode?: BonusMode
}

const renderHeader = (room: string | null, state: HeaderState = {}) =>
  renderWithStore(
    <MemoryRouter>
      <GameHeader room={room} />
    </MemoryRouter>,
    {
      session: {
        connection: state.connection ?? 'connected',
        phase: state.phase ?? 'waiting',
        mode: state.mode ?? 'classic',
      },
      play: { toppedOut: state.toppedOut ?? false },
    },
  )

describe('GameHeader', () => {
  it('gives every page a hidden Red Tetris heading', () => {
    renderHeader(null)
    expect(screen.getByRole('heading', { level: 1, name: 'Red Tetris' })).toHaveClass('sr-only')
  })

  it('hides the room, connection and Leave on pages without a room', () => {
    renderHeader(null)
    expect(screen.queryByText(/Room/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('connection')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Leave' })).not.toBeInTheDocument()
  })

  it('shows the room name exactly as given, with a copy button', () => {
    renderHeader('Red Room/42', { phase: 'over' })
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

  it.each(['connected', 'connecting', 'disconnected'] as const)(
    'spells out the connection only when it is not live: %s',
    (connection) => {
      renderHeader('red', { connection })
      const label = screen.getByTestId('connection').lastElementChild
      expect(label?.classList.contains('sr-only')).toBe(connection === 'connected')
    },
  )

  it.each([
    ['waiting', false],
    ['running', false],
    ['over', true],
  ] as const)('in phase %s, offers to copy the room name: %s', (phase, offered) => {
    renderHeader('red', { phase })
    expect(screen.queryByRole('button', { name: /copy/i }) !== null).toBe(offered)
  })

  it.each([
    [null, 'idle', ['Menu', 'Leaderboard', 'How to play', 'Settings']],
    [
      'red',
      'over',
      ['Leave', 'Copy room name red', 'Menu', 'Leaderboard', 'How to play', 'Settings'],
    ],
    ['red', 'waiting', ['Leave', 'Menu', 'Leaderboard', 'How to play', 'Settings']],
    ['red', 'running', ['Leave']],
  ] as const)('for room %s in phase %s, the buttons are in order', (room, phase, names) => {
    renderHeader(room, { phase })
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(names.length)
    names.forEach((name, index) => expect(buttons[index]).toHaveAccessibleName(name))
  })

  describe('outside a round', () => {
    it.each([
      // The session keeps its last phase after leaving, so the landing page can see 'running'.
      ['the landing page after a round', null, 'running'],
      ['a waiting room', 'red', 'waiting'],
      ['a finished round', 'red', 'over'],
    ] as const)('on %s it shows How to Play and no logo', (_label, room, phase) => {
      renderHeader(room, { phase })
      expect(screen.getByRole('button', { name: 'How to play' })).toBeInTheDocument()
      expect(screen.queryByTestId('logo-image')).not.toBeInTheDocument()
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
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
    it('shows no logo and hides How to Play', () => {
      renderHeader('red', { phase: 'running' })
      expect(screen.queryByTestId('logo-image')).not.toBeInTheDocument()
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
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

  describe('settings', () => {
    it.each([
      ['the landing page', null, 'idle'],
      ['the landing page after a round', null, 'running'],
      ['a waiting room', 'red', 'waiting'],
      ['a finished round', 'red', 'over'],
    ] as const)('offers Settings on %s', (_label, room, phase) => {
      renderHeader(room, { phase })
      expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
        'aria-haspopup',
        'dialog',
      )
    })

    it.each([
      ['while playing', false],
      ['after topping out', true],
    ])('hides Settings during a round %s', (_label, toppedOut) => {
      renderHeader('red', { phase: 'running', toppedOut })
      expect(screen.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument()
    })

    it('opens the settings dialog, where a palette can be chosen', async () => {
      const { store } = renderHeader('red')
      await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
      await userEvent.click(screen.getByRole('radio', { name: /Colorblind safe/ }))
      expect(store.getState().settings.palette).toBe('colorblind')
      await userEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('closes an open settings dialog when the round starts', async () => {
      const { store } = renderHeader('red')
      await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
      expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument()

      act(() => {
        store.dispatch(roundStarted({ roundId: 'r1', players: [] }))
      })

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('leaderboard', () => {
    const openLeaderboard = async () => {
      vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ entries: [] })))
      await userEvent.click(screen.getByRole('button', { name: 'Leaderboard' }))
      return screen.findByText(/scores yet/)
    }

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it.each([
      ['the landing page', null, 'idle'],
      ['the landing page after a round', null, 'running'],
      ['a waiting room', 'red', 'waiting'],
      ['a finished round', 'red', 'over'],
    ] as const)('is offered on %s', (_label, room, phase) => {
      renderHeader(room, { phase })
      expect(screen.getByRole('button', { name: 'Leaderboard' })).toHaveAttribute(
        'aria-haspopup',
        'dialog',
      )
    })

    it.each([
      ['while playing', false],
      ['after topping out', true],
    ])('is hidden during a round %s', (_label, toppedOut) => {
      renderHeader('red', { phase: 'running', toppedOut })
      expect(screen.queryByRole('button', { name: 'Leaderboard' })).not.toBeInTheDocument()
    })

    it('opens from the header, then closes and gives focus back to its button', async () => {
      renderHeader('red')
      await openLeaderboard()
      await userEvent.click(screen.getByRole('button', { name: 'Close' }))
      await waitForElementToBeRemoved(() => screen.queryByRole('dialog'))
      // React returns the focus in an effect cleanup, which can run just after the removal.
      await waitFor(() => expect(screen.getByRole('button', { name: 'Leaderboard' })).toHaveFocus())
    })

    it.each([
      ['the landing page', null, 'classic', 'Classic'],
      ['the landing page after a Fast room', null, 'increased_gravity', 'Classic'],
      ['a Classic room', 'red', 'classic', 'Classic'],
      ['a Fast room', 'red', 'increased_gravity', 'Fast'],
    ] as const)('on %s, opens on the right mode', async (_label, room, mode, name) => {
      renderHeader(room, { mode })
      await openLeaderboard()
      expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(name)
    })

    it('disappears at once when the round starts', async () => {
      const { store } = renderHeader('red')
      await openLeaderboard()
      act(() => {
        store.dispatch(roundStarted({ roundId: 'r1', players: [] }))
      })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})
