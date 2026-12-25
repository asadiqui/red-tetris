import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { createOfflineRoom } from './game/offlineRoom'
import { createLocalPieceSource } from './game/pieceSource'
import type { ConnectRoom, RoomConnection } from './game/roomCommands'
import type { SessionPhase } from './store/session'
import { alwaysPick } from './test/pieces'
import { member, renderWithStore, type StateOverrides } from './test/renderWithStore'

// A connection that records calls and leaves the preloaded session alone.
const fakeConnect = () => {
  const connection: RoomConnection = {
    commands: { start: vi.fn(), restart: vi.fn(), setMode: vi.fn() },
    pieceSource: createLocalPieceSource(alwaysPick('O')),
    join: vi.fn(),
    dispose: vi.fn(),
  }
  const connect = vi.fn<ConnectRoom>(() => connection)
  return { connect, connection }
}

const renderAt = (path: string, connectRoom: ConnectRoom, overrides: StateOverrides = {}) =>
  renderWithStore(
    <MemoryRouter initialEntries={[path]}>
      <App connectRoom={connectRoom} />
    </MemoryRouter>,
    overrides,
  )

const inPhase = (phase: SessionPhase): StateOverrides => ({
  session: {
    phase,
    room: 'red',
    playerId: 'me',
    roundId: 'r1',
    players: [member('me', 'Alice', { host: true })],
    lastError: phase === 'error' ? { code: 'BAD_REQUEST', message: 'Bad name' } : null,
  },
  play: { roundId: 'r1', roundOver: phase === 'over' },
})

describe('App routing', () => {
  it('renders the title on every address', () => {
    renderAt('/', fakeConnect().connect)
    expect(screen.getByRole('heading', { level: 1, name: 'Red Tetris' })).toBeInTheDocument()
  })

  it('shows the landing page at the root path and does not join', () => {
    const { connect } = fakeConnect()
    renderAt('/', connect)
    expect(screen.getByRole('heading', { name: 'Play' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Invalid address' })).not.toBeInTheDocument()
    expect(connect).not.toHaveBeenCalled()
  })

  it('creates a room from the landing page, leaves it, and offers the same name again', async () => {
    const offline = createOfflineRoom(createLocalPieceSource(alwaysPick('O')))
    const { store } = renderAt('/', offline)

    const createForm = () => screen.getByRole('form', { name: 'Create game' })
    await userEvent.type(within(createForm()).getByLabelText('Your name'), 'Alice')
    await userEvent.click(screen.getByRole('button', { name: 'Create game' }))
    expect(await screen.findByRole('heading', { name: 'Waiting room' })).toBeInTheDocument()
    const code = store.getState().session.room
    expect(code).toMatch(/^[A-Z2-9]{4}$/)
    expect(screen.getByTestId('share-code')).toHaveTextContent(code!)

    await userEvent.click(screen.getByRole('button', { name: 'Leave' }))
    expect(screen.getByRole('heading', { name: 'Play' })).toBeInTheDocument()
    expect(within(createForm()).getByLabelText('Your name')).toHaveValue('Alice')
    expect(
      within(screen.getByRole('form', { name: 'Join game' })).getByLabelText('Your name'),
    ).toHaveValue('Alice')
  })

  it('leaving the room closes its connection', async () => {
    const { connect, connection } = fakeConnect()
    renderAt('/red/alice', connect, inPhase('waiting'))
    await userEvent.click(screen.getByRole('button', { name: 'Leave' }))
    expect(connection.dispose).toHaveBeenCalledOnce()
    expect(screen.getByRole('heading', { name: 'Play' })).toBeInTheDocument()
  })

  it('opens How to Play from the header on the landing page', async () => {
    renderAt('/', fakeConnect().connect)
    await userEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByRole('dialog', { name: 'How to play' })).toBeInTheDocument()
  })

  it('the invalid address page links back home', async () => {
    renderAt('/red', fakeConnect().connect)
    await userEvent.click(screen.getByRole('link', { name: 'Go to home' }))
    expect(screen.getByRole('heading', { name: 'Play' })).toBeInTheDocument()
  })

  it.each(['/', '/red/alice'])('draws the animated background on %s', (path) => {
    renderAt(path, fakeConnect().connect)
    expect(screen.getByTestId('animated-background')).toBeInTheDocument()
  })

  it('shows the room from the address in the header', () => {
    renderAt('/Red%20Room/alice', fakeConnect().connect)
    expect(screen.getByRole('banner')).toHaveTextContent('Room Red Room')
  })

  it.each([
    ['a wrong-shape address', '/red'],
    ['an invalid room route', '/red/al%0Aice'],
  ])('shows no room in the header on %s, even with a room left in the store', (_label, path) => {
    renderAt(path, fakeConnect().connect, { session: { room: 'old-room' } })
    expect(screen.getByRole('banner')).not.toHaveTextContent('Room')
    expect(screen.getByRole('banner')).not.toHaveTextContent('old-room')
  })

  it.each([
    ['a room only', '/red', 'exactly two parts'],
    ['three segments', '/red/alice/extra', 'exactly two parts'],
    ['an empty room segment', '//alice', 'exactly two parts'],
    ['an empty name segment', '/red//', 'exactly two parts'],
    ['a whitespace-only room', '/%20%20/alice', 'room name is empty'],
    ['a name that is too long', `/red/${'a'.repeat(65)}`, 'longer than 64'],
    ['a control character', '/red/al%0Aice', 'control character'],
    ['a name the server reads as a file', '/red/bob.png', 'cannot end in ".png"'],
  ])('shows the invalid address screen for %s and does not join', (_label, path, fragment) => {
    const { connect } = fakeConnect()
    renderAt(path, connect)
    expect(screen.getByRole('heading', { name: 'Invalid address' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(fragment)
    expect(screen.getByRole('alert')).toHaveTextContent('/<room>/<player_name>')
    expect(connect).not.toHaveBeenCalled()
  })

  it.each([
    ['a plain address', '/red/alice', 'red', 'alice'],
    ['case and encoded spaces', '/Red%20Room/Al%20ice', 'Red Room', 'Al ice'],
    ['a value decoded only once', '/%2520/x', '%20', 'x'],
    ['an encoded slash inside a segment', '/a%2Fb/x', 'a/b', 'x'],
    ['surrounding whitespace', '/%20red%20/%09alice', 'red', 'alice'],
    ['a trailing slash', '/red/alice/', 'red', 'alice'],
    ['a dotted name', '/red/al.ice', 'red', 'al.ice'],
    ['a room name with a file extension', '/red.png/alice', 'red.png', 'alice'],
  ])('joins with %s', (_label, path, room, playerName) => {
    const { connect, connection } = fakeConnect()
    renderAt(path, connect)
    expect(connect).toHaveBeenLastCalledWith(expect.anything(), { room, playerName })
    expect(connection.join).toHaveBeenCalledOnce()
  })

  it('leaves the room when the page unmounts', () => {
    const { connect, connection } = fakeConnect()
    const { unmount } = renderAt('/red/alice', connect)
    unmount()
    expect(connection.dispose).toHaveBeenCalledOnce()
  })
})

describe('App screens', () => {
  it.each([
    ['idle', 'Joining'],
    ['joining', 'Joining'],
    ['waiting', 'Waiting room'],
    ['running', null],
    ['over', 'Game over'],
    ['locked', 'Game in progress'],
    ['error', 'Could not join'],
    ['disconnected', 'Connection lost'],
  ] as const)('shows the right screen in phase %s', async (phase, heading) => {
    const { container } = renderAt('/red/alice', fakeConnect().connect, inPhase(phase))
    await act(async () => {})
    if (heading === null) {
      expect(screen.getByTestId('board')).toBeInTheDocument()
      expect(screen.getByTestId('next-piece')).toBeInTheDocument()
    } else {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    }
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })

  it('passes the connection commands to the host buttons', async () => {
    const { connect, connection } = fakeConnect()
    renderAt('/red/alice', connect, inPhase('waiting'))
    await userEvent.click(screen.getByRole('button', { name: 'Play solo' }))
    expect(connection.commands.start).toHaveBeenCalledOnce()
  })

  it('plays a solo round through the offline room', async () => {
    const { store } = renderAt(
      '/solo/Alice',
      createOfflineRoom(createLocalPieceSource(alwaysPick('O'))),
    )
    expect(screen.getByRole('heading', { name: 'Waiting room' })).toBeInTheDocument()
    expect(screen.getByTestId('share-code')).toHaveTextContent('solo')
    await userEvent.click(screen.getByRole('button', { name: 'Play solo' }))
    await act(async () => {})
    expect(store.getState().session.phase).toBe('running')
    expect(screen.getByTestId('board').querySelectorAll('[data-cell="O"]')).toHaveLength(4)
  })
})

describe('App palette', () => {
  const palette = () => screen.getByRole('main').getAttribute('data-palette')

  it('starts with the red palette', () => {
    renderAt('/', fakeConnect().connect)
    expect(palette()).toBe('red')
  })

  it('switches the page to the palette chosen in Settings', async () => {
    renderAt('/', fakeConnect().connect)
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    await userEvent.click(screen.getByRole('radio', { name: /Vivid/ }))
    expect(palette()).toBe('vivid')
    await userEvent.click(screen.getByRole('radio', { name: /Colorblind safe/ }))
    expect(palette()).toBe('colorblind')
  })

  it('keeps the chosen palette during a running round', () => {
    renderAt('/red/Alice', fakeConnect().connect, {
      ...inPhase('running'),
      settings: { palette: 'colorblind' },
    })
    expect(screen.getByTestId('board')).toBeInTheDocument()
    expect(palette()).toBe('colorblind')
  })
})
