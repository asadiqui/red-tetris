import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/constants'
import { createLocalPieceSource } from '../game/pieceSource'
import type { RoomCommands } from '../game/roomCommands'
import { hostChanged, modeChanged } from '../store/actions'
import { boardFromRows } from '../test/boardArt'
import { alwaysPick } from '../test/pieces'
import { member, renderWithStore } from '../test/renderWithStore'
import { DisconnectedScreen } from './DisconnectedScreen'
import { ErrorScreen } from './ErrorScreen'
import { MAX_PLAYERS_PER_ROOM } from '@red-tetris/shared'
import { GameInProgressScreen } from './GameInProgressScreen'
import { GameOverScreen } from './GameOverScreen'
import { InvalidUrlScreen } from './InvalidUrlScreen'
import { JoiningScreen } from './JoiningScreen'
import { LobbyScreen } from './LobbyScreen'
import { PlayingScreen } from './PlayingScreen'

const route = { room: 'red', playerName: 'Alice' }
const me = (change = {}) => member('me', 'Alice', change)
const bob = (change = {}) => member('bob', 'Bob', change)
const commands = (): RoomCommands => ({
  start: vi.fn(),
  restart: vi.fn(),
  setMode: vi.fn(),
})

describe('InvalidUrlScreen', () => {
  it('shows the parse message as an alert', () => {
    render(
      <MemoryRouter>
        <InvalidUrlScreen message="The room name is empty." />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Invalid address' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The room name is empty.')
  })

  it('links back to the landing page', () => {
    render(
      <MemoryRouter>
        <InvalidUrlScreen message="The room name is empty." />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Go to home' })).toHaveAttribute('href', '/')
  })
})

describe('JoiningScreen', () => {
  it('names the room and player being joined', () => {
    render(<JoiningScreen route={route} />)
    expect(screen.getByRole('status')).toHaveTextContent('Joining room red as Alice')
  })
})

describe('GameInProgressScreen', () => {
  it('explains the room is locked until the round ends', () => {
    render(<GameInProgressScreen route={route} />)
    expect(screen.getByRole('heading', { name: 'Game in progress' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Room red is in the middle of a round')
  })
})

describe('ErrorScreen', () => {
  it('shows the server message', () => {
    render(<ErrorScreen error={{ code: 'BAD_REQUEST', message: 'playerName is too long' }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('playerName is too long')
  })

  it('explains that a room is full and when the player can retry', () => {
    render(<ErrorScreen error={{ code: 'ROOM_FULL', message: 'Room is full' }} />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      `This room is full (maximum ${MAX_PLAYERS_PER_ROOM} players). Try again after someone leaves.`,
    )
  })

  it('falls back to a generic message without an error', () => {
    render(<ErrorScreen error={null} />)
    expect(screen.getByRole('alert')).toHaveTextContent('The server refused to join this room.')
  })
})

describe('LobbyScreen', () => {
  it('highlights only your card, even when you are not first or host', () => {
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: {
        phase: 'waiting',
        room: 'red',
        playerId: 'me',
        players: [bob({ host: true }), me()],
      },
    })
    const cards = within(screen.getByRole('list', { name: 'Players' })).getAllByRole('listitem')
    expect(cards[0]).not.toHaveAttribute('aria-current')
    expect(cards[1]).toHaveAttribute('aria-current', 'true')
    expect(within(cards[1]).getByText('You')).toBeInTheDocument()
  })

  it('lists members, marks you and the host, and lets the host start', async () => {
    const room = commands()
    renderWithStore(<LobbyScreen commands={room} />, {
      session: {
        phase: 'waiting',
        room: 'red',
        playerId: 'me',
        players: [me({ host: true }), bob()],
      },
    })
    expect(screen.getByRole('heading', { name: 'Waiting room' })).toBeInTheDocument()
    expect(screen.getByTestId('share-code')).toHaveTextContent('red')
    expect(screen.getByRole('button', { name: 'Copy code red' })).toBeInTheDocument()
    const cards = within(screen.getByRole('list', { name: 'Players' })).getAllByRole('listitem')
    expect(cards.map((card) => card.textContent)).toEqual(['AliceYouHost', 'Bob'])
    expect(cards[0]).toHaveAttribute('aria-current', 'true')
    expect(cards[1]).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('heading', { name: 'Players 2/5' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start with 2 players' }))
    expect(room.start).toHaveBeenCalledOnce()
    expect(room.restart).not.toHaveBeenCalled()
  })

  it('shows no Start button to other players', () => {
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: {
        phase: 'waiting',
        room: 'red',
        playerId: 'me',
        players: [bob({ host: true }), me()],
      },
    })
    expect(screen.queryByRole('button', { name: /Start|Play solo/ })).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('Waiting for Bob to start')
  })

  it('lets a host start alone, since solo play is allowed', () => {
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: { phase: 'waiting', room: 'solo', playerId: 'me', players: [me({ host: true })] },
    })
    expect(screen.getByRole('button', { name: 'Play solo' })).toBeEnabled()
    expect(screen.getByRole('heading', { name: 'Players 1/5' })).toBeInTheDocument()
  })

  it.each([
    [1, 'Play solo', 4, '4 places left'],
    [2, 'Start with 2 players', 3, '3 places left'],
    [4, 'Start with 4 players', 1, '1 place left'],
    [5, 'Start with 5 players', 0, null],
  ])('with %i players, offers "%s" and shows %i free slots', (count, start, free, places) => {
    const others = Array.from({ length: count - 1 }, (_, i) => member(`p${i}`, `P${i}`))
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: {
        phase: 'waiting',
        room: 'red',
        playerId: 'me',
        players: [me({ host: true }), ...others],
      },
    })
    expect(screen.getByRole('button', { name: start })).toBeEnabled()
    expect(screen.queryAllByTestId('free-slot')).toHaveLength(free)
    expect(screen.queryByTestId('places-left')?.textContent ?? null).toBe(places)
  })

  it('names the host generically while none is known', () => {
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: { phase: 'waiting', room: 'red', playerId: 'me', players: [me()] },
    })
    expect(screen.getByRole('status')).toHaveTextContent('Waiting for the host to start')
  })

  it('copies the room code', async () => {
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: { phase: 'waiting', room: 'Red Room/42', playerId: 'me', players: [me()] },
    })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Copy code Red Room/42' }))
    expect(await navigator.clipboard.readText()).toBe('Red Room/42')
  })

  it('keeps the full name of a long player name in a tooltip', () => {
    const longName = 'n'.repeat(64)
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: { phase: 'waiting', room: 'red', playerId: 'me', players: [member('me', longName)] },
    })
    expect(screen.getByText(longName)).toHaveAttribute('title', longName)
  })

  it('cycles card colours when there are more players than colours', () => {
    const players = Array.from({ length: 9 }, (_, index) => member(`p${index}`, `P${index}`))
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: { phase: 'waiting', room: 'red', playerId: 'p0', players },
    })
    expect(
      within(screen.getByRole('list', { name: 'Players' })).getAllByRole('listitem'),
    ).toHaveLength(9)
  })
})

describe('message cards', () => {
  it.each([
    ['joining', () => <JoiningScreen route={route} />],
    ['game in progress', () => <GameInProgressScreen route={route} />],
    ['could not join', () => <ErrorScreen error={null} />],
    ['connection lost', () => <DisconnectedScreen />],
  ])('shows the %s card in an overlay', (_label, card) => {
    render(card())
    expect(screen.getByTestId('overlay')).toContainElement(
      screen.getByRole('heading', { level: 2 }),
    )
  })
})

describe('DisconnectedScreen', () => {
  it('says the connection is gone and that a reload joins again', () => {
    render(<DisconnectedScreen />)
    expect(screen.getByRole('heading', { name: 'Connection lost' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Reload this page to join again')
  })
})

describe('command errors', () => {
  const refused = { code: 'HOST_ONLY', message: 'Only the host can start' } as const
  const session = {
    room: 'red',
    playerId: 'me',
    players: [me({ host: true }), bob()],
    lastError: refused,
  }

  it('shows the last refused command on the lobby', () => {
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: { ...session, phase: 'waiting' },
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Only the host can start')
  })

  it('shows the last refused command on the game-over screen', () => {
    renderWithStore(<GameOverScreen commands={commands()} />, {
      session: { ...session, phase: 'over' },
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Only the host can start')
  })

  it('shows the last refused command while playing', () => {
    renderWithStore(<PlayingScreen pieceSource={createLocalPieceSource(alwaysPick('T'))} />, {
      session: { ...session, phase: 'running', roundId: 'r1' },
      play: { roundId: 'r1' },
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Only the host can start')
  })

  it('shows no alert when nothing was refused', () => {
    renderWithStore(<LobbyScreen commands={commands()} />, {
      session: { ...session, phase: 'waiting', lastError: null },
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('PlayingScreen', () => {
  const source = () => createLocalPieceSource(alwaysPick('T'))

  it('shows the board, the next piece and opponent spectrums', async () => {
    const { container } = renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: { phase: 'running', roundId: 'local-1', playerId: 'me', players: [me(), bob()] },
      play: { roundId: 'local-1' },
    })
    await act(async () => {})
    expect(screen.getByTestId('board').querySelectorAll('[data-cell]')).toHaveLength(
      BOARD_WIDTH * BOARD_HEIGHT,
    )
    expect(screen.getByRole('img', { name: 'Next piece: T' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Bob column heights/ })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /^Alice column heights/ })).toBeNull()
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })

  it('shows your score under the next piece and the opponent score on their card', async () => {
    renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: {
        phase: 'running',
        roundId: 'local-1',
        playerId: 'me',
        players: [me({ score: 1200 }), bob({ score: 300 })],
      },
      play: { roundId: 'local-1' },
    })
    await act(async () => {})
    expect(screen.getByTestId('own-score')).toHaveTextContent('1,200')
    expect(screen.getByTestId('opponent-score')).toHaveTextContent('300')
  })

  it('starts the game loop and draws the falling piece', async () => {
    const { store } = renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: { phase: 'running', roundId: 'local-1', playerId: 'me', players: [me()] },
      play: { roundId: 'local-1' },
    })
    await act(async () => {})
    expect(store.getState().play.piece?.type).toBe('T')
    expect(screen.getByTestId('board').querySelectorAll('[data-cell="T"]')).toHaveLength(4)
  })

  it('shows the trail of a hard drop while the next piece is already falling', async () => {
    const { store } = renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: { phase: 'running', roundId: 'local-1', playerId: 'me', players: [me()] },
      play: { roundId: 'local-1' },
    })
    await act(async () => {})
    await userEvent.keyboard(' ')
    expect(screen.getAllByTestId('drop-trail')).toHaveLength(3)
    expect(store.getState().play.piece).not.toBeNull()
  })

  it('animates a cleared row while the next piece is already falling', async () => {
    const { store } = renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: { phase: 'running', roundId: 'local-1', playerId: 'me', players: [me()] },
      play: { roundId: 'local-1', board: boardFromRows(['III...IIII']) },
    })
    await act(async () => {})
    await userEvent.keyboard(' ')
    expect(screen.getAllByTestId('line-clear')).toHaveLength(1)
    expect(store.getState().play.piece).not.toBeNull()
  })

  it('hides the board while paused, and brings it back on resume', async () => {
    const { store } = renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: { phase: 'running', roundId: 'local-1', playerId: 'me', players: [me()] },
      play: { roundId: 'local-1', solo: true },
    })
    await act(async () => {})
    await userEvent.keyboard(' ')
    const filled = () =>
      screen.getByTestId('board').querySelectorAll('[data-cell]:not([data-cell="empty"])')
    expect(filled()).toHaveLength(8)

    await userEvent.keyboard('p')
    expect(screen.getByRole('status')).toHaveTextContent('Paused')
    expect(filled()).toHaveLength(0)

    await userEvent.keyboard('p')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(filled()).toHaveLength(8)
    expect(store.getState().play.paused).toBe(false)
  })

  it('tells an eliminated player to wait for the round to end', () => {
    renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: { phase: 'running', roundId: 'r1', playerId: 'me', players: [me(), bob()] },
      play: { roundId: 'r1', toppedOut: true },
    })
    expect(screen.getByRole('status')).toHaveTextContent('You are out')
    expect(screen.getByTestId('board')).toBeInTheDocument()
  })

  it('shows no out notice while still playing', () => {
    renderWithStore(<PlayingScreen pieceSource={source()} />, {
      session: { phase: 'running', roundId: 'r1', playerId: 'me', players: [me()] },
      play: { roundId: 'r1' },
    })
    expect(screen.queryByText(/You are out/)).toBeNull()
  })
})

describe('GameOverScreen', () => {
  const over = (session: object) => ({
    session: { phase: 'over' as const, roundId: 'r1', playerId: 'me', ...session },
    play: { roundId: 'r1', roundOver: true },
  })

  it.each([
    [
      'you win',
      { playerId: 'me', playerName: 'Alice' },
      'last_player',
      'You win!',
      'Last player standing.',
    ],
    [
      'another player wins',
      { playerId: 'bob', playerName: 'Bob' },
      'last_player',
      'Bob wins',
      'Last player standing.',
    ],
    [
      'the highest score wins',
      { playerId: 'bob', playerName: 'Bob' },
      'highest_score',
      'Bob wins',
      'Highest score.',
    ],
    ['nobody is left', null, 'no_active_players', 'No winner', 'Every player topped out.'],
    ['a solo top-out', null, 'solo_top_out', 'No winner', 'The solo round ended with a top-out.'],
  ] as const)('reports %s', (_label, winner, reason, winnerLine, reasonLine) => {
    renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({ winner, gameOverReason: reason, players: [me(), bob()] }),
    )
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Game over')
    expect(status).toHaveTextContent(winnerLine)
    expect(status).toHaveTextContent(reasonLine)
  })

  it('shows the result, Restart and errors in an overlay above the final board', () => {
    renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({
        winner: null,
        gameOverReason: 'solo_top_out',
        players: [me({ host: true })],
        lastError: { code: 'HOST_ONLY', message: 'Only the host can restart.' },
      }),
    )
    const overlay = screen.getByTestId('overlay')
    expect(overlay).toContainElement(screen.getByRole('status'))
    expect(overlay).toContainElement(screen.getByRole('button', { name: 'Restart' }))
    expect(overlay).toContainElement(screen.getByRole('alert'))
    expect(overlay).not.toContainElement(screen.getByTestId('board'))
  })

  it('says the result is unknown after joining a room whose round was over', () => {
    const { container } = renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({ winner: null, gameOverReason: null, players: [me(), bob({ host: true })] }),
    )
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('ended before you joined')
    expect(status).not.toHaveTextContent('No winner')
    expect(screen.queryByTestId('board')).toBeNull()
    expect(container).toHaveTextContent('Waiting for the host to restart.')
  })

  it('still lets the host restart when the result is unknown', async () => {
    const room = commands()
    renderWithStore(
      <GameOverScreen commands={room} />,
      over({ winner: null, gameOverReason: null, players: [me({ host: true })] }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(room.restart).toHaveBeenCalledOnce()
  })

  it('lets the host restart', async () => {
    const room = commands()
    renderWithStore(
      <GameOverScreen commands={room} />,
      over({ winner: null, gameOverReason: 'solo_top_out', players: [me({ host: true })] }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(room.restart).toHaveBeenCalledOnce()
    expect(room.start).not.toHaveBeenCalled()
  })

  it('shows no Restart button to other players', () => {
    renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({
        winner: null,
        gameOverReason: 'no_active_players',
        players: [bob({ host: true }), me()],
      }),
    )
    expect(screen.queryByRole('button', { name: 'Restart' })).toBeNull()
    expect(screen.getByText('Waiting for the host to restart.')).toBeInTheDocument()
  })

  it('keeps the final board and spectrums on screen when the result is known', () => {
    const { container } = renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({ winner: null, gameOverReason: 'no_active_players', players: [me(), bob()] }),
    )
    expect(screen.getByTestId('board')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Bob column heights/ })).toBeInTheDocument()
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })

  it('ranks every player by final score, you included, apart from the winner', () => {
    renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({
        winner: { playerId: 'bob', playerName: 'Bob' },
        gameOverReason: 'last_player',
        players: [me({ score: 1500 }), bob({ score: 300 })],
      }),
    )
    expect(screen.getByText('Bob wins')).toBeInTheDocument()
    const rows = within(screen.getByRole('region', { name: 'Final scores' })).getAllByRole(
      'listitem',
    )
    expect(rows.map((row) => row.textContent)).toEqual(['1Alice (you)1,500', '2BobWinner300'])
  })

  it('shows a one-line scoreboard after a solo round', () => {
    renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({ winner: null, gameOverReason: 'solo_top_out', players: [me({ score: 800 })] }),
    )
    expect(screen.getAllByTestId('final-score')).toHaveLength(1)
  })

  it('hides the board and spectrums when the result is unknown', () => {
    const { container } = renderWithStore(
      <GameOverScreen commands={commands()} />,
      over({ winner: null, gameOverReason: null, players: [me(), bob()] }),
    )
    expect(screen.queryByTestId('board')).toBeNull()
    expect(screen.queryByRole('img', { name: /^Bob column heights/ })).toBeNull()
    expect(screen.getByRole('status').querySelectorAll('p')).toHaveLength(1)
    expect(screen.queryByRole('region', { name: 'Final scores' })).toBeNull()
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })
})

describe('room mode', () => {
  const asHost = [me({ host: true }), bob()]
  const asGuest = [me(), bob({ host: true })]
  const FAST = 'increased_gravity' as const

  describe.each([
    ['waiting room', 'waiting', 'Mode', LobbyScreen],
    ['game over', 'over', 'Next round', GameOverScreen],
  ] as const)('%s', (_label, phase, legend, Screen) => {
    const show = (session: object) => {
      const room = commands()
      const view = renderWithStore(<Screen commands={room} />, {
        session: { phase, room: 'red', roundId: null, playerId: 'me', ...session },
      })
      return { room, ...view }
    }

    it('lets the host choose, and marks only the mode the server confirmed', async () => {
      const { room, store } = show({ players: asHost })
      const group = within(screen.getByRole('group', { name: legend }))
      const classic = group.getByRole('radio', { name: /^Classic/ })
      const fast = group.getByRole('radio', { name: /^Fast/ })
      expect(classic).toBeChecked()

      await userEvent.click(fast)
      expect(room.setMode).toHaveBeenCalledExactlyOnceWith(FAST)
      expect(classic).toBeChecked()
      expect(fast).not.toBeChecked()

      act(() => {
        store.dispatch(modeChanged({ mode: FAST }))
      })
      expect(fast).toBeChecked()
      await userEvent.click(classic)
      expect(room.setMode).toHaveBeenLastCalledWith('classic')
    })

    it('shows the mode to other players, updating live, without controls', () => {
      const { store } = show({ players: asGuest })
      expect(screen.queryByRole('radio')).toBeNull()
      expect(screen.getByTestId('mode')).toHaveTextContent(`${legend}: Classic`)
      act(() => {
        store.dispatch(modeChanged({ mode: FAST }))
      })
      expect(screen.getByTestId('mode')).toHaveTextContent(`${legend}: Fast`)
    })

    it('gives the controls to a new host, on the current mode', () => {
      const { store } = show({ players: asGuest, mode: FAST })
      act(() => {
        store.dispatch(hostChanged({ playerId: 'me', playerName: 'Alice' }))
      })
      expect(screen.getByRole('radio', { name: /^Fast/ })).toBeChecked()
      expect(screen.queryByTestId('mode')).toBeNull()
    })
  })

  it.each([
    ['host', asHost],
    ['other player', asGuest],
  ])('tags a Fast round for the %s, with no controls', (_label, players) => {
    const source = createLocalPieceSource(alwaysPick('T'))
    renderWithStore(<PlayingScreen pieceSource={source} />, {
      session: { phase: 'running', roundId: 'r1', playerId: 'me', players, mode: FAST },
      play: { roundId: 'r1' },
    })
    expect(screen.getByTitle('Increased gravity')).toHaveTextContent('Fast')
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('shows the Score Rush tag and level only in Score Rush', () => {
    const source = createLocalPieceSource(alwaysPick('T'))
    const { store } = renderWithStore(<PlayingScreen pieceSource={source} />, {
      session: {
        phase: 'running',
        roundId: 'r1',
        playerId: 'me',
        players: asHost,
        mode: 'score_rush',
      },
      play: { roundId: 'r1', acceptedLines: 34 },
    })
    expect(screen.getByText('Score Rush')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Your level' })).toHaveTextContent(
      'Level 36 lines to next',
    )
    act(() => {
      store.dispatch(modeChanged({ mode: FAST }))
    })
    expect(screen.queryByRole('region', { name: 'Your level' })).toBeNull()
  })

  it('lists the Score Rush winner first on a tie, with a Winner tag', () => {
    renderWithStore(<GameOverScreen commands={commands()} />, {
      session: {
        phase: 'over',
        roundId: 'r1',
        playerId: 'me',
        players: [me({ score: 900 }), bob({ score: 900 })],
        mode: 'score_rush',
        winner: { playerId: 'bob', playerName: 'Bob' },
        gameOverReason: 'highest_score',
      },
    })
    expect(screen.getByRole('status')).toHaveTextContent('Bob winsHighest score.')
    expect(screen.getAllByTestId('final-score').map((row) => row.textContent)).toEqual([
      '1BobWinner900',
      '2Alice (you)900',
    ])
  })

  it('shows no tag in a Classic round', () => {
    const source = createLocalPieceSource(alwaysPick('T'))
    renderWithStore(<PlayingScreen pieceSource={source} />, {
      session: { phase: 'running', roundId: 'r1', playerId: 'me', players: asHost },
      play: { roundId: 'r1' },
    })
    expect(screen.queryByTitle('Increased gravity')).toBeNull()
  })
})
