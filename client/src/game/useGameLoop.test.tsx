import type { BonusMode, PieceRequestData } from '@red-tetris/shared'
import { act, fireEvent, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PieceType } from '../engine/types'
import { clearAccepted, gameOver, pauseToggled, roundStarted } from '../store/actions'
import { initialPlayState } from '../store/play'
import { initialSessionState } from '../store/session'
import { initialSettingsState } from '../store/settings'
import { makeStore, type RootState } from '../store/store'
import { boardFromRows, boardToRows } from '../test/boardArt'
import { alwaysPick, deferred } from '../test/pieces'
import { PIECE_BATCH_SIZE, REFILL_THRESHOLD, TICK_INTERVAL_MS } from './constants'
import { createLocalPieceSource, type PieceSource } from './pieceSource'
import { useGameLoop } from './useGameLoop'

type Options = {
  readonly type?: PieceType
  readonly source?: PieceSource
  readonly preloaded?: RootState
}

const setup = ({ type = 'O', source, preloaded }: Options = {}) => {
  const store = makeStore(preloaded)
  const pieceSource = vi.fn(source ?? createLocalPieceSource(alwaysPick(type)))
  const onError = vi.fn()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  )
  const hook = renderHook(() => useGameLoop(pieceSource, onError), { wrapper })
  const play = () => store.getState().play
  return { store, pieceSource, onError, play, ...hook }
}

const flush = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const ticks = (count: number) => flush(count * TICK_INTERVAL_MS)

// Returns false when the handler called preventDefault.
const press = (key: string, repeat = false): boolean => {
  let notPrevented = true
  act(() => {
    notPrevented = fireEvent.keyDown(window, { key, repeat })
  })
  return notPrevented
}

const startRound = async (store: ReturnType<typeof makeStore>, roundId = 'r1') => {
  act(() => {
    store.dispatch(roundStarted({ roundId, players: [] }))
  })
  await flush()
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useGameLoop: starting', () => {
  it('does nothing before a round starts', async () => {
    const { pieceSource } = setup()
    await ticks(3)
    expect(pieceSource).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('requests the first batch and spawns the first piece as soon as it arrives', async () => {
    const { store, pieceSource, play } = setup()
    await startRound(store)
    expect(pieceSource).toHaveBeenCalledWith({
      roundId: 'r1',
      fromIndex: 0,
      count: PIECE_BATCH_SIZE,
    })
    expect(play().piece).toEqual({ type: 'O', rotation: 0, x: 3, y: 0 })
    expect(play().buffer).toHaveLength(PIECE_BATCH_SIZE - 1)
  })
})

describe('useGameLoop: falling and locking', () => {
  it('drops the piece one row per tick, and not between ticks', async () => {
    const { store, play } = setup()
    await startRound(store)
    await flush(TICK_INTERVAL_MS - 1)
    expect(play().piece?.y).toBe(0)
    await flush(1)
    expect(play().piece?.y).toBe(1)
    await ticks(3)
    expect(play().piece?.y).toBe(4)
  })

  it('locks a piece one tick after it touches the floor, then spawns the next', async () => {
    const { store, play } = setup()
    await startRound(store)
    // O occupies rows y and y+1, so it reaches the floor at y = 18 after 18 ticks.
    await ticks(18)
    expect(play().piece).toMatchObject({ y: 18 })
    expect(play().grounded).toBe(false)

    await ticks(1)
    expect(play().piece).toMatchObject({ y: 18 })
    expect(play().grounded).toBe(true)
    expect(boardToRows(play().board)).toEqual([])

    await ticks(1)
    expect(boardToRows(play().board)).toEqual(['....OO....', '....OO....'])
    expect(play().piece).toEqual({ type: 'O', rotation: 0, x: 3, y: 0 })
  })

  it('lets a grounded piece slide off a ledge and keep falling', async () => {
    // A two-cell ledge on row 10, right under the spawn columns (x 4 and 5).
    const board = boardFromRows(['....XX....', ...Array<string>(9).fill('..........')])
    const preloaded: RootState = {
      session: initialSessionState,
      settings: initialSettingsState,
      play: { ...initialPlayState, roundId: 'r1', board },
    }
    const { play } = setup({ preloaded })
    await flush()
    await ticks(8)
    expect(play().piece).toMatchObject({ y: 8 })
    await ticks(1)
    expect(play().grounded).toBe(true)
    press('ArrowLeft')
    press('ArrowLeft')
    expect(play().grounded).toBe(false)
    await ticks(1)
    expect(play().piece).toMatchObject({ x: 1, y: 9 })
    expect(boardToRows(play().board)).toEqual([
      '....XX....',
      ...Array<string>(9).fill('..........'),
    ])
  })
})

describe('useGameLoop: speed of each mode', () => {
  // The protocol's intervals, written out so a changed constant fails here.
  it.each([
    ['classic', 500],
    ['increased_gravity', 250],
    ['score_rush', 800],
  ] as const)('%s drops and locks on a %i ms tick', async (mode, interval) => {
    const { store, play } = setup()
    act(() => {
      store.dispatch(roundStarted({ roundId: 'r1', players: [], mode }))
    })
    await flush()
    await flush(interval - 1)
    expect(play().piece?.y).toBe(0)
    await flush(1)
    expect(play().piece?.y).toBe(1)

    // 18 ticks to the floor, one to touch it, one to lock.
    await flush(18 * interval)
    expect(play().grounded).toBe(true)
    await flush(interval - 1)
    expect(boardToRows(play().board)).toEqual([])
    await flush(1)
    expect(boardToRows(play().board)).toEqual(['....OO....', '....OO....'])
  })

  const almostLevelOne = (mode: BonusMode): RootState => ({
    session: { ...initialSessionState, mode },
    settings: initialSettingsState,
    play: {
      ...initialPlayState,
      roundId: 'r1',
      acceptedLines: 9,
      board: boardFromRows(['LLL....LLL']),
    },
  })

  it.each([
    ['score_rush', 800, 715],
    ['classic', 500, 500],
  ] as const)(
    'in %s an accepted tenth line changes the tick from %i to %i ms',
    async (mode, slow, next) => {
      const { store, play } = setup({ type: 'I', preloaded: almostLevelOne(mode) })
      await flush()
      await flush(slow)
      expect(play().piece?.y).toBe(1)
      press(' ')
      act(() => {
        store.dispatch(clearAccepted({ roundId: 'r1', count: 1 }))
      })
      expect(vi.getTimerCount()).toBe(1)
      await flush(next - 1)
      expect(play().piece?.y).toBe(0)
      await flush(1)
      expect(play().piece?.y).toBe(1)
      await flush(next)
      expect(play().piece?.y).toBe(2)
    },
  )

  it('does not delay the next fall when a level is reached between two ticks', async () => {
    const { store, play } = setup({ type: 'I', preloaded: almostLevelOne('score_rush') })
    await flush()
    await flush(700)
    press(' ')
    await flush(40)
    act(() => {
      store.dispatch(clearAccepted({ roundId: 'r1', count: 1 }))
    })
    await flush(59)
    expect(play().piece?.y).toBe(0)
    await flush(1)
    expect(play().piece?.y).toBe(1)
    await flush(715)
    expect(play().piece?.y).toBe(2)
  })

  it('changes speed when the next round has another mode, with one timer', async () => {
    const { store, play } = setup()
    act(() => {
      store.dispatch(roundStarted({ roundId: 'r1', players: [], mode: 'increased_gravity' }))
    })
    await flush()
    act(() => {
      store.dispatch(gameOver({ roundId: 'r1', reason: 'solo_top_out', winner: null }))
      store.dispatch(roundStarted({ roundId: 'r2', players: [], mode: 'classic' }))
    })
    await flush()
    expect(vi.getTimerCount()).toBe(1)
    await flush(499)
    expect(play().piece?.y).toBe(0)
    await flush(1)
    expect(play().piece?.y).toBe(1)
  })
})

describe('useGameLoop: keys', () => {
  it('moves left and right', async () => {
    const { store, play } = setup()
    await startRound(store)
    press('ArrowLeft')
    expect(play().piece?.x).toBe(2)
    press('ArrowRight')
    press('ArrowRight')
    expect(play().piece?.x).toBe(4)
  })

  it('rotates with the up arrow', async () => {
    const { store, play } = setup({ type: 'T' })
    await startRound(store)
    press('ArrowUp')
    expect(play().piece?.rotation).toBe(1)
  })

  it('soft-drops one row per down press without waiting for the tick', async () => {
    const { store, play } = setup()
    await startRound(store)
    press('ArrowDown')
    press('ArrowDown')
    expect(play().piece?.y).toBe(2)
    await ticks(1)
    expect(play().piece?.y).toBe(3)
  })

  it('soft drop can lock a grounded piece', async () => {
    const { store, play } = setup()
    await startRound(store)
    for (let row = 0; row < 19; row += 1) press('ArrowDown')
    expect(play().grounded).toBe(true)
    press('ArrowDown')
    expect(boardToRows(play().board)).toEqual(['....OO....', '....OO....'])
    expect(play().piece?.y).toBe(0)
  })

  it('hard-drops with space: locks at once and spawns the next piece', async () => {
    const { store, play } = setup({ type: 'I' })
    await startRound(store)
    press(' ')
    expect(boardToRows(play().board)).toEqual(['...IIII...'])
    expect(play().piece).toEqual({ type: 'I', rotation: 0, x: 3, y: 0 })
  })

  it('clears a full line on hard drop', async () => {
    const preloaded: RootState = {
      session: initialSessionState,
      settings: initialSettingsState,
      play: {
        ...initialPlayState,
        roundId: 'r1',
        board: boardFromRows(['XXX....XXX'.replaceAll('X', 'L')]),
      },
    }
    const { play } = setup({ type: 'I', preloaded })
    await flush()
    press(' ')
    expect(boardToRows(play().board)).toEqual([])
  })

  it.each(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '])(
    'prevents the default scroll for %j while playing',
    async (key) => {
      const { store } = setup()
      await startRound(store)
      expect(press(key)).toBe(false)
    },
  )

  it('leaves other keys alone', async () => {
    const { store, play } = setup()
    await startRound(store)
    const before = play()
    expect(press('a')).toBe(true)
    expect(press('Enter')).toBe(true)
    expect(play()).toBe(before)
  })

  it('repeats held moves but not held rotation or hard drop', async () => {
    const { store, play } = setup({ type: 'T' })
    await startRound(store)
    press('ArrowLeft', true)
    expect(play().piece?.x).toBe(2)
    expect(press('ArrowUp', true)).toBe(false)
    expect(play().piece?.rotation).toBe(0)
    expect(press(' ', true)).toBe(false)
    expect(boardToRows(play().board)).toEqual([])
  })
})

describe('useGameLoop: pausing', () => {
  const startSolo = async (options: Options = {}) => {
    const loop = setup(options)
    act(() => {
      loop.store.dispatch(
        roundStarted({ roundId: 'r1', players: [{ playerId: 'me', playerName: 'Alice' }] }),
      )
    })
    await flush()
    return loop
  }

  it.each(['p', 'P'])('stops falling on %s and goes on with a second press', async (key) => {
    const { play } = await startSolo()
    await ticks(2)
    expect(press(key)).toBe(false)
    await ticks(10)
    expect(play().piece?.y).toBe(2)
    expect(vi.getTimerCount()).toBe(0)
    press(key)
    await ticks(1)
    expect(play().piece?.y).toBe(3)
    expect(vi.getTimerCount()).toBe(1)
  })

  it('finishes the interrupted tick, so pausing cannot hold a piece in the air', async () => {
    const { play } = await startSolo()
    await flush(400)
    press('p')
    await flush(5000)
    press('p')
    await flush(99)
    expect(play().piece?.y).toBe(0)
    await flush(1)
    expect(play().piece?.y).toBe(1)
    await flush(499)
    expect(play().piece?.y).toBe(1)
    await flush(1)
    expect(play().piece?.y).toBe(2)
  })

  it('adds up the play time between several pauses', async () => {
    const { play } = await startSolo()
    for (let pause = 0; pause < 5; pause += 1) {
      await flush(100)
      press('p')
      await flush(1000)
      press('p')
    }
    await flush(0)
    expect(play().piece?.y).toBe(1)
  })

  it('starts the next round with a full tick', async () => {
    const { store, play } = await startSolo()
    await flush(400)
    press('p')
    await startRound(store, 'r2')
    await flush(TICK_INTERVAL_MS - 1)
    expect(play().piece?.y).toBe(0)
    await flush(1)
    expect(play().piece?.y).toBe(1)
  })

  it('ignores the other game keys while paused, without preventing default', async () => {
    const { play } = await startSolo()
    press('p')
    const before = play()
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ']) {
      expect(press(key)).toBe(true)
    }
    expect(play()).toBe(before)
  })

  it('does not flicker while P is held', async () => {
    const { play } = await startSolo()
    press('p')
    press('p', true)
    expect(play().paused).toBe(true)
  })

  it.each(['ctrlKey', 'metaKey'])('leaves the print shortcut (%s) to the browser', async (key) => {
    const { play } = await startSolo()
    expect(fireEvent.keyDown(window, { key: 'p', [key]: true })).toBe(true)
    expect(play().paused).toBe(false)
  })

  it('does not pause a round with other players', async () => {
    const { store, play } = setup()
    act(() => {
      store.dispatch(
        roundStarted({
          roundId: 'r1',
          players: [
            { playerId: 'me', playerName: 'Alice' },
            { playerId: 'bob', playerName: 'Bob' },
          ],
        }),
      )
    })
    await flush()
    press('p')
    await ticks(1)
    expect(play().piece?.y).toBe(1)
  })

  it('keeps a reply that arrives during a pause and asks for nothing twice', async () => {
    const reply = deferred<PieceRequestData>()
    const { store, play, pieceSource } = await startSolo({ source: () => reply.promise })
    act(() => {
      store.dispatch(pauseToggled())
    })
    await act(async () => {
      reply.resolve(
        await createLocalPieceSource(alwaysPick('O'))({ roundId: 'r1', fromIndex: 0, count: 8 }),
      )
    })
    expect(play().piece).toBeNull()
    press('p')
    expect(play().piece?.type).toBe('O')
    expect(pieceSource).toHaveBeenCalledOnce()
  })
})

describe('useGameLoop: stopping', () => {
  const toppedOutState = (): RootState => ({
    session: initialSessionState,
    settings: initialSettingsState,
    play: {
      ...initialPlayState,
      roundId: 'r1',
      piece: { type: 'O', rotation: 0, x: 3, y: 4 },
      toppedOut: true,
    },
  })

  it('ignores keys and ticks after top-out, without preventing default', async () => {
    const { play, pieceSource } = setup({ preloaded: toppedOutState() })
    const before = play()
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ']) {
      expect(press(key)).toBe(true)
    }
    await ticks(5)
    expect(play()).toBe(before)
    expect(pieceSource).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stops when the next piece cannot spawn', async () => {
    const blocked = boardFromRows([...Array(19).fill('L.........')]).map((row, y) =>
      y === 1 ? row.map((cell, x) => (x === 4 ? 'L' : cell)) : row,
    )
    const preloaded: RootState = {
      session: initialSessionState,
      settings: initialSettingsState,
      play: { ...initialPlayState, roundId: 'r1', board: blocked },
    }
    const { play } = setup({ preloaded })
    await flush()
    expect(play().toppedOut).toBe(true)
    expect(play().piece).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
    expect(press('ArrowLeft')).toBe(true)
  })

  it('stops on game over for the current round', async () => {
    const { store, play } = setup()
    await startRound(store)
    act(() => {
      store.dispatch(gameOver({ roundId: 'r1', reason: 'solo_top_out', winner: null }))
    })
    const before = play()
    await ticks(3)
    expect(press('ArrowLeft')).toBe(true)
    expect(play()).toBe(before)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps running when game over names another round', async () => {
    const { store, play } = setup()
    await startRound(store)
    act(() => {
      store.dispatch(gameOver({ roundId: 'old', reason: 'solo_top_out', winner: null }))
    })
    await ticks(1)
    expect(play().piece?.y).toBe(1)
  })

  it('removes the timer and the key listener on unmount', async () => {
    const { store, play, unmount } = setup()
    await startRound(store)
    const removeListener = vi.spyOn(window, 'removeEventListener')
    unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function))
    const before = play()
    await ticks(3)
    expect(press('ArrowLeft')).toBe(true)
    expect(play()).toBe(before)
  })

  it('restarts cleanly for a new round', async () => {
    const { store, play } = setup()
    await startRound(store, 'r1')
    await ticks(5)
    await startRound(store, 'r2')
    expect(play()).toMatchObject({ roundId: 'r2', piece: { y: 0 } })
    await ticks(1)
    expect(play().piece?.y).toBe(1)
    expect(vi.getTimerCount()).toBe(1)
  })
})

describe('useGameLoop: piece requests', () => {
  it('logs a failed request to the console when no error handler is given', async () => {
    const store = makeStore()
    const failure = new Error('offline')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    )
    renderHook(() => useGameLoop(() => Promise.reject(failure)), { wrapper })
    await startRound(store)
    expect(consoleError).toHaveBeenCalledWith('Piece request failed', failure)
    consoleError.mockRestore()
  })

  it('asks for the next batch once the buffer runs low, continuing the index', async () => {
    const { store, pieceSource } = setup({ type: 'I' })
    await startRound(store)
    const dropsUntilLow = PIECE_BATCH_SIZE - REFILL_THRESHOLD
    for (let drop = 0; drop < dropsUntilLow; drop += 1) press(' ')
    await flush()
    expect(pieceSource).toHaveBeenCalledTimes(2)
    expect(pieceSource).toHaveBeenLastCalledWith({
      roundId: 'r1',
      fromIndex: PIECE_BATCH_SIZE,
      count: PIECE_BATCH_SIZE,
    })
    expect(store.getState().play.nextRequestIndex).toBe(2 * PIECE_BATCH_SIZE)
  })

  it('keeps one request in flight at a time', async () => {
    const reply = deferred<PieceRequestData>()
    const { store, pieceSource } = setup({ source: () => reply.promise })
    await startRound(store)
    await ticks(4)
    press('ArrowLeft')
    expect(pieceSource).toHaveBeenCalledTimes(1)
  })

  it('waits without a piece until pieces arrive, then spawns', async () => {
    const reply = deferred<PieceRequestData>()
    const { store, play } = setup({ source: () => reply.promise })
    await startRound(store)
    await ticks(2)
    expect(play().piece).toBeNull()
    await act(async () => {
      reply.resolve(
        await createLocalPieceSource(alwaysPick('O'))({ roundId: 'r1', fromIndex: 0, count: 8 }),
      )
    })
    expect(play().piece).toEqual({ type: 'O', rotation: 0, x: 3, y: 0 })
  })

  it('reports a failed request once and does not ask again this round', async () => {
    const failure = new Error('BAD_REQUEST: round limit')
    const source = vi.fn<PieceSource>(() => Promise.reject(failure))
    const { store, onError, play } = setup({ source })
    await startRound(store)
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure)
    await ticks(5)
    expect(source).toHaveBeenCalledOnce()
    expect(onError).toHaveBeenCalledOnce()
    expect(play().piece).toBeNull()
  })

  it('stops asking after a failed refill, but plays the pieces it already has', async () => {
    const working = createLocalPieceSource(alwaysPick('O'))
    const failure = new Error('BAD_REQUEST: round limit')
    const source = vi.fn<PieceSource>((request) =>
      request.fromIndex === 0 ? working(request) : Promise.reject(failure),
    )
    const { store, onError, play } = setup({ source })
    await startRound(store)
    while (play().buffer.length >= REFILL_THRESHOLD) press(' ')
    await flush()
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure)
    const buffered = play().buffer.length
    press(' ')
    await ticks(3)
    expect(source).toHaveBeenCalledTimes(2)
    expect(play().buffer.length).toBe(buffered - 1)
  })

  it('asks again in the next round after a failure', async () => {
    const working = createLocalPieceSource(alwaysPick('O'))
    const source = vi.fn<PieceSource>((request) =>
      request.roundId === 'r1' ? Promise.reject(new Error('refused')) : working(request),
    )
    const { store, play } = setup({ source })
    await startRound(store, 'r1')
    act(() => {
      store.dispatch(gameOver({ roundId: 'r1', reason: 'solo_top_out', winner: null }))
    })
    await startRound(store, 'r2')
    expect(play().piece).not.toBeNull()
  })

  it('ignores a reply that arrives after unmount', async () => {
    const reply = deferred<PieceRequestData>()
    const { store, play, unmount, onError } = setup({ source: () => reply.promise })
    await startRound(store)
    unmount()
    await act(async () => {
      reply.resolve(
        await createLocalPieceSource(alwaysPick('O'))({ roundId: 'r1', fromIndex: 0, count: 8 }),
      )
    })
    expect(play().buffer).toEqual([])
    expect(play().piece).toBeNull()
    expect(onError).not.toHaveBeenCalled()
  })

  it('does not report a failure that arrives after unmount', async () => {
    const reply = deferred<PieceRequestData>()
    const { store, unmount, onError } = setup({ source: () => reply.promise })
    await startRound(store)
    unmount()
    await act(async () => {
      reply.reject(new Error('late'))
    })
    expect(onError).not.toHaveBeenCalled()
  })

  it('drops a reply for the previous round', async () => {
    const first = deferred<PieceRequestData>()
    const working = createLocalPieceSource(alwaysPick('T'))
    let calls = 0
    const source: PieceSource = (request) => {
      calls += 1
      return calls === 1 ? first.promise : working(request)
    }
    const { store, play } = setup({ source })
    await startRound(store, 'r1')
    await startRound(store, 'r2')
    await act(async () => {
      first.resolve(
        await createLocalPieceSource(alwaysPick('O'))({ roundId: 'r1', fromIndex: 0, count: 8 }),
      )
    })
    expect(play().roundId).toBe('r2')
    expect(play().piece?.type).toBe('T')
    expect(play().buffer.every((piece) => piece.roundId === 'r2')).toBe(true)
  })
})
