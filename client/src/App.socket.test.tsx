import type { BonusRoomJoinData } from '@red-tetris/shared'
import { act, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { TICK_INTERVAL_MS } from './game/constants'
import { createSocketRoom } from './net/socketRoom'
import { boardFromRows } from './test/boardArt'
import { createFakeSocket, type FakeSocket } from './test/fakeSocket'
import { member, renderWithStore, type StateOverrides } from './test/renderWithStore'

// The whole app on top of the socket room, with a fake socket playing the server.

const alice = { playerId: 'p-alice', playerName: 'Alice' }
const bob = { playerId: 'p-bob', playerName: 'Bob' }

const joinData = (change: Partial<BonusRoomJoinData> = {}): BonusRoomJoinData => ({
  room: 'blue',
  player: { ...alice, host: false, active: true },
  phase: 'waiting',
  roundId: null,
  mode: 'classic',
  players: [
    { ...bob, host: true, active: true, spectrum: null },
    { ...alice, host: false, active: true, spectrum: null },
  ],
  ...change,
})

const renderRoom = (path: string, overrides: StateOverrides = {}) => {
  const sockets: FakeSocket[] = []
  const connect = createSocketRoom(() => {
    const fake = createFakeSocket()
    sockets.push(fake)
    return fake.socket
  })
  const result = renderWithStore(
    <MemoryRouter initialEntries={[path]}>
      <App connectRoom={connect} />
    </MemoryRouter>,
    overrides,
  )
  // StrictMode is off here, so one socket per mount.
  const socket = () => {
    const fake = sockets.at(-1)
    if (fake === undefined) throw new Error('No socket was opened')
    return fake
  }
  return { ...result, socket }
}

const settle = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const answerJoin = async (socket: FakeSocket, data: BonusRoomJoinData) => {
  socket.last('room:join').answer({ ok: true, data })
  await settle()
}

// A store left over from a finished round in room "red", which Bob won.
const afterRedRound: StateOverrides = {
  session: {
    phase: 'over',
    room: 'red',
    playerId: 'p-alice-red',
    roundId: 'round-red',
    players: [member('p-alice-red', 'Alice'), member('p-bob-red', 'Bob', { host: true })],
    winner: { playerId: 'p-bob-red', playerName: 'Bob' },
    gameOverReason: 'last_player',
  },
  play: {
    roundId: 'round-red',
    roundOver: true,
    board: boardFromRows(['OO........', 'OO........']),
  },
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('joining a room whose round is over', () => {
  it('on a fresh load, says the result is unknown instead of "No winner"', async () => {
    const { socket } = renderRoom('/blue/Alice')
    await answerJoin(socket(), joinData({ phase: 'over', roundId: 'round-blue' }))
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Game over')
    expect(status).toHaveTextContent('ended before you joined')
    expect(status).not.toHaveTextContent('No winner')
    expect(screen.queryByTestId('board')).toBeNull()
    expect(screen.getByText('Waiting for the host to restart.')).toBeInTheDocument()
  })

  it("after another finished room, shows neither that room's winner nor its board", async () => {
    const { socket, store } = renderRoom('/blue/Alice', afterRedRound)
    await answerJoin(socket(), joinData({ phase: 'over', roundId: 'round-blue' }))
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('ended before you joined')
    expect(status).not.toHaveTextContent('Bob wins')
    expect(screen.queryByTestId('board')).toBeNull()
    expect(
      store
        .getState()
        .play.board.flat()
        .every((cell) => cell === 'empty'),
    ).toBe(true)
  })

  it('shows the real result once a round ends in this room', async () => {
    const { socket } = renderRoom('/blue/Alice')
    await answerJoin(socket(), joinData({ phase: 'over', roundId: 'round-blue' }))
    act(() =>
      socket().notify('game:restarted', {
        roundId: 'round-2',
        mode: 'classic',
        players: [alice, bob],
      }),
    )
    act(() =>
      socket().notify('game:over', { roundId: 'round-2', reason: 'last_player', winner: bob }),
    )
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Bob wins')
    expect(screen.getByTestId('board')).toBeInTheDocument()
  })
})

describe('a refused piece request while playing', () => {
  it('shows the server message and does not keep asking', async () => {
    const { socket } = renderRoom('/blue/Alice')
    await answerJoin(socket(), joinData())
    act(() =>
      socket().notify('game:started', {
        roundId: 'round-1',
        mode: 'classic',
        players: [alice, bob],
      }),
    )
    await settle()
    expect(socket().sentOf('piece:request')).toHaveLength(1)
    socket()
      .last('piece:request')
      .answer({
        ok: false,
        error: { code: 'BAD_REQUEST', message: 'Requested piece range exceeds the round limit' },
      })
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Requested piece range exceeds the round limit',
    )
    await settle(10 * TICK_INTERVAL_MS)
    expect(socket().sentOf('piece:request')).toHaveLength(1)
    expect(screen.getByTestId('board')).toBeInTheDocument()
  })
})
