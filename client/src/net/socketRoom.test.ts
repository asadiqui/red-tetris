import type { BonusRoomJoinData, PieceType, Spectrum } from '@red-tetris/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PIECE_BATCH_SIZE, REFILL_THRESHOLD } from '../game/constants'
import { createGameController } from '../game/controller'
import { levelAt, tickIntervalFor } from '../game/level'
import {
  hardDropped,
  movedLeft,
  movedRight,
  piecesReceived,
  softDropRequested,
  spawnNext,
} from '../store/actions'
import { selectIsPlaying } from '../store/selectors'
import { makeStore } from '../store/store'
import { createFakeSocket, flush, type FakeSocket } from '../test/fakeSocket'
import { CommandFailedError, ConnectionClosedError } from './errors'
import { createSocketRoom } from './socketRoom'

const route = { room: 'red', playerName: 'Alice' }
const alice = { playerId: 'p-alice', playerName: 'Alice' }
const bob = { playerId: 'p-bob', playerName: 'Bob' }
const ZEROS: Spectrum = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

const joinData = (change: Partial<BonusRoomJoinData> = {}): BonusRoomJoinData => ({
  room: 'red',
  player: { ...alice, host: true, active: true },
  phase: 'waiting',
  roundId: null,
  mode: 'classic',
  players: [
    { ...alice, host: true, active: true, spectrum: null },
    { ...bob, host: false, active: true, spectrum: null },
  ],
  ...change,
})

const setup = () => {
  const sockets: FakeSocket[] = []
  const store = makeStore()
  const connect = createSocketRoom(() => {
    const fake = createFakeSocket()
    sockets.push(fake)
    return fake.socket
  })
  const room = connect(store, route)
  const socket = () => {
    const fake = sockets.at(-1)
    if (fake === undefined) throw new Error('No socket was opened')
    return fake
  }
  return { store, room, sockets, socket }
}

type Setup = ReturnType<typeof setup>

const joined = async (change: Partial<BonusRoomJoinData> = {}): Promise<Setup> => {
  const context = setup()
  context.room.join()
  context
    .socket()
    .last('room:join')
    .answer({ ok: true, data: joinData(change) })
  await flush()
  return context
}

// A joined room in a running round with `count` buffered pieces of `type`.
const playing = async (count = 12, type: PieceType = 'O', roundId = 'r1'): Promise<Setup> => {
  const context = await joined()
  context.socket().notify('game:started', { roundId, mode: 'classic', players: [alice, bob] })
  givePieces(context, count, type, roundId)
  return context
}

const givePieces = (
  { store }: Setup,
  count: number,
  type: PieceType = 'O',
  roundId = 'r1',
  fromIndex = store.getState().play.nextRequestIndex,
) =>
  store.dispatch(
    piecesReceived({
      pieces: Array.from({ length: count }, (_, offset) => ({
        roundId,
        index: fromIndex + offset,
        type,
        origin: { x: 3, y: 0 },
        rotation: 0 as const,
      })),
    }),
  )

// Spawns the next piece, shifts it (negative is left) and hard-drops it.
const drop = ({ store }: Setup, shift = 0) => {
  store.dispatch(spawnNext())
  for (let step = 0; step < Math.abs(shift); step += 1) {
    store.dispatch(shift < 0 ? movedLeft() : movedRight())
  }
  store.dispatch(hardDropped())
}

// Five O pieces side by side fill the bottom two rows.
const clearTwoLines = (context: Setup) => {
  for (const shift of [-4, -2, 0, 2, 4]) drop(context, shift)
}

// O pieces stacked in one place until the next one cannot spawn.
const topOut = (context: Setup) => {
  for (let piece = 0; piece < 11; piece += 1) drop(context)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createSocketRoom: joining', () => {
  it('opens nothing until join is called', () => {
    const { store, sockets } = setup()
    expect(sockets).toHaveLength(0)
    expect(store.getState().session.phase).toBe('idle')
  })

  it('opens a socket and sends room:join with the room and name from the address', () => {
    const { store, room, socket } = setup()
    room.join()
    expect(socket().last('room:join').payload).toEqual({
      room: 'red',
      playerName: 'Alice',
      requestId: expect.any(String),
    })
    expect(store.getState().session.phase).toBe('joining')
    expect(store.getState().session.connection).toBe('connecting')
  })

  it('marks the connection as connected when the socket connects', () => {
    const { store, room, socket } = setup()
    room.join()
    socket().connect()
    expect(store.getState().session.connection).toBe('connected')
  })

  it('enters the phase the server reports, with every member and a zero spectrum each', async () => {
    const { store } = await joined()
    const { session } = store.getState()
    expect(session.phase).toBe('waiting')
    expect(session.playerId).toBe('p-alice')
    expect(session.players.map((member) => member.playerName)).toEqual(['Alice', 'Bob'])
    expect(session.players.every((member) => member.spectrum.every((h) => h === 0))).toBe(true)
  })

  it('can join a room whose round is over', async () => {
    const { store } = await joined({ phase: 'over', roundId: 'r0' })
    expect(store.getState().session.phase).toBe('over')
  })

  it('shows the game-in-progress screen when the room is locked', async () => {
    const { store, room, socket } = setup()
    room.join()
    socket()
      .last('room:join')
      .answer({ ok: false, error: { code: 'ROOM_LOCKED', message: 'Round running' } })
    await flush()
    expect(store.getState().session.phase).toBe('locked')
  })

  it('shows the error screen with the message for any other refusal', async () => {
    const { store, room, socket } = setup()
    room.join()
    const error = { code: 'BAD_REQUEST', message: 'playerName is too long' } as const
    socket().last('room:join').answer({ ok: false, error })
    await flush()
    expect(store.getState().session.phase).toBe('error')
    expect(store.getState().session.lastError).toEqual(error)
  })

  it('ignores a join answer that arrives after dispose', async () => {
    const { store, room, socket } = setup()
    room.join()
    room.dispose()
    socket().last('room:join').answer({ ok: true, data: joinData() })
    await flush()
    expect(store.getState().session.phase).toBe('joining')
  })

  it('opens a fresh socket when joined again, and ignores the old one (StrictMode)', async () => {
    const { store, room, sockets } = setup()
    room.join()
    room.join()
    expect(sockets).toHaveLength(2)
    expect(sockets[0].disconnect).toHaveBeenCalledOnce()
    sockets[0].last('room:join').answer({ ok: true, data: joinData({ phase: 'over' }) })
    sockets[0].notify('room:playerJoined', {
      player: { playerId: 'p-carol', playerName: 'Carol', host: false, active: true },
    })
    sockets[1].last('room:join').answer({ ok: true, data: joinData() })
    await flush()
    expect(store.getState().session.phase).toBe('waiting')
    expect(store.getState().session.players).toHaveLength(2)
  })
})

describe('createSocketRoom: host commands', () => {
  it('sends game:start and waits for game:started to begin the round', async () => {
    const { store, room, socket } = await joined()
    room.commands.start()
    const command = socket().last('game:start')
    expect(command.payload).toEqual({ requestId: expect.any(String) })
    command.answer({ ok: true, data: { roundId: 'r1', mode: 'classic', players: [alice, bob] } })
    await flush()
    expect(store.getState().session.phase).toBe('waiting')
    socket().notify('game:started', { roundId: 'r1', mode: 'classic', players: [alice, bob] })
    expect(store.getState().session.phase).toBe('running')
    expect(store.getState().play.roundId).toBe('r1')
  })

  it('sends game:restart', async () => {
    const { room, socket } = await joined({ phase: 'over', roundId: 'r0' })
    room.commands.restart()
    expect(socket().last('game:restart').payload).toEqual({ requestId: expect.any(String) })
  })

  it('shows the server message when start is refused', async () => {
    const { store, room, socket } = await joined()
    room.commands.start()
    const error = { code: 'HOST_ONLY', message: 'Only the host can start' } as const
    socket().last('game:start').answer({ ok: false, error })
    await flush()
    expect(store.getState().session.lastError).toEqual(error)
    expect(store.getState().session.phase).toBe('waiting')
  })

  it('clears that message when the next round starts', async () => {
    const { store, room, socket } = await joined({ phase: 'over', roundId: 'r0' })
    room.commands.restart()
    socket()
      .last('game:restart')
      .answer({ ok: false, error: { code: 'GAME_NOT_OVER', message: 'Not over' } })
    await flush()
    socket().notify('game:restarted', { roundId: 'r1', mode: 'classic', players: [alice] })
    expect(store.getState().session.lastError).toBeNull()
  })

  it('sends nothing before join or after dispose', async () => {
    const { room, socket } = await joined()
    room.dispose()
    room.commands.start()
    room.commands.restart()
    expect(socket().sentOf('game:start')).toHaveLength(0)
    expect(socket().sentOf('game:restart')).toHaveLength(0)
    const fresh = setup()
    fresh.room.commands.start()
    expect(fresh.sockets).toHaveLength(0)
  })
})

describe('createSocketRoom: room mode', () => {
  const modeOf = ({ store }: Setup) => store.getState().session.mode

  it('takes the mode of the room from the join answer', async () => {
    expect(modeOf(await joined({ mode: 'increased_gravity' }))).toBe('increased_gravity')
  })

  it('sends room:setMode and waits for room:modeChanged to show the change', async () => {
    const context = await joined()
    context.room.commands.setMode('increased_gravity')
    const command = context.socket().last('room:setMode')
    expect(command.payload).toEqual({ requestId: expect.any(String), mode: 'increased_gravity' })
    command.answer({ ok: true, data: { mode: 'increased_gravity' } })
    await flush()
    expect(modeOf(context)).toBe('classic')
    context.socket().notify('room:modeChanged', { mode: 'increased_gravity' })
    expect(modeOf(context)).toBe('increased_gravity')
  })

  it.each([
    ['HOST_ONLY', 'Only the host can change the mode'],
    ['GAME_ALREADY_RUNNING', 'A round is running'],
    ['BAD_REQUEST', 'Unknown mode'],
  ] as const)('shows a %s refusal and keeps the mode', async (code, message) => {
    const context = await joined()
    context.room.commands.setMode('increased_gravity')
    context.socket().last('room:setMode').answer({ ok: false, error: { code, message } })
    await flush()
    expect(context.store.getState().session.lastError).toEqual({ code, message })
    expect(modeOf(context)).toBe('classic')
  })

  it.each(['game:started', 'game:restarted'] as const)('takes the mode from %s', async (event) => {
    const context = await joined()
    context.socket().notify(event, { roundId: 'r1', mode: 'increased_gravity', players: [alice] })
    expect(modeOf(context)).toBe('increased_gravity')
  })

  it('ignores a mode change from a socket that was replaced', async () => {
    const context = await joined()
    context.room.join()
    context.sockets[0].notify('room:modeChanged', { mode: 'increased_gravity' })
    expect(modeOf(context)).toBe('classic')
  })

  it('sends nothing before join or after dispose', async () => {
    const { room, socket } = await joined()
    room.dispose()
    room.commands.setMode('increased_gravity')
    expect(socket().sentOf('room:setMode')).toHaveLength(0)
    const fresh = setup()
    fresh.room.commands.setMode('increased_gravity')
    expect(fresh.sockets).toHaveLength(0)
  })
})

describe('createSocketRoom: notifications', () => {
  it('adds a member on room:playerJoined', async () => {
    const { store, socket } = await joined()
    socket().notify('room:playerJoined', {
      player: { playerId: 'p-carol', playerName: 'Carol', host: false, active: true },
    })
    expect(store.getState().session.players.map((member) => member.playerName)).toEqual([
      'Alice',
      'Bob',
      'Carol',
    ])
  })

  it('removes a member on room:playerLeft', async () => {
    const { store, socket } = await joined()
    socket().notify('room:playerLeft', { ...bob, reason: 'disconnect' })
    expect(store.getState().session.players.map((member) => member.playerId)).toEqual(['p-alice'])
  })

  it('moves the host flag on room:hostChanged', async () => {
    const { store, socket } = await joined()
    socket().notify('room:hostChanged', bob)
    const hosts = store.getState().session.players.filter((member) => member.host)
    expect(hosts.map((member) => member.playerId)).toEqual(['p-bob'])
  })

  it('starts a new round on game:restarted, like game:started', async () => {
    const { store, socket } = await joined({ phase: 'over', roundId: 'r0' })
    socket().notify('game:restarted', { roundId: 'r1', mode: 'classic', players: [alice, bob] })
    expect(store.getState().session.phase).toBe('running')
    expect(store.getState().play.roundId).toBe('r1')
  })

  it("stores an opponent's spectrum from spectrum:updated for the current round only", async () => {
    const context = await playing()
    const heights: Spectrum = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    context.socket().notify('spectrum:updated', { roundId: 'r1', ...bob, sequence: 1, heights })
    context
      .socket()
      .notify('spectrum:updated', { roundId: 'r0', ...bob, sequence: 2, heights: ZEROS })
    const stored = context.store.getState().session.players.find((m) => m.playerId === 'p-bob')
    expect(stored?.spectrum).toEqual(heights)
  })

  it('resets every opponent spectrum to zeros at the next round', async () => {
    const context = await playing()
    const heights: Spectrum = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    context.socket().notify('spectrum:updated', { roundId: 'r1', ...bob, sequence: 1, heights })
    context.socket().notify('game:over', { roundId: 'r1', reason: 'last_player', winner: alice })
    context
      .socket()
      .notify('game:restarted', { roundId: 'r2', mode: 'classic', players: [alice, bob] })
    const stored = context.store.getState().session.players.find((m) => m.playerId === 'p-bob')
    expect(stored?.spectrum).toEqual(ZEROS)
  })

  it('marks a player out on player:eliminated for the current round only', async () => {
    const context = await playing()
    context.socket().notify('player:eliminated', { roundId: 'r0', ...bob, reason: 'top_out' })
    const bobNow = () =>
      context.store.getState().session.players.find((m) => m.playerId === 'p-bob')
    expect(bobNow()?.active).toBe(true)
    context.socket().notify('player:eliminated', { roundId: 'r1', ...bob, reason: 'top_out' })
    expect(bobNow()?.active).toBe(false)
  })

  it('stops play for every player on game:over, the winner included', async () => {
    const context = await playing()
    drop(context)
    context.store.dispatch(spawnNext())
    expect(selectIsPlaying(context.store.getState())).toBe(true)
    context.socket().notify('game:over', { roundId: 'r1', reason: 'last_player', winner: alice })
    const { session, play } = context.store.getState()
    expect(session.phase).toBe('over')
    expect(session.winner).toEqual(alice)
    expect(selectIsPlaying(context.store.getState())).toBe(false)
    const board = play.board
    context.store.dispatch(hardDropped())
    expect(context.store.getState().play.board).toBe(board)
  })

  it('ignores game:over for another round', async () => {
    const context = await playing()
    context.socket().notify('game:over', { roundId: 'r0', reason: 'solo_top_out', winner: null })
    expect(context.store.getState().session.phase).toBe('running')
    expect(selectIsPlaying(context.store.getState())).toBe(true)
  })
})

describe('createSocketRoom: penalties', () => {
  const penalty = (count: number, roundId = 'r1') =>
    ({ roundId, fromPlayerId: 'p-bob', count, indestructible: true }) as const

  it('queues penalty rows and inserts them at the next spawn, not during the fall', async () => {
    const context = await playing()
    context.store.dispatch(spawnNext())
    context.socket().notify('penalty:received', penalty(1))
    context.socket().notify('penalty:received', penalty(2))
    expect(context.store.getState().play.pendingPenalty).toBe(3)
    expect(
      context.store
        .getState()
        .play.board.at(-1)
        ?.every((cell) => cell === 'empty'),
    ).toBe(true)
    context.store.dispatch(hardDropped())
    context.store.dispatch(spawnNext())
    const { board, pendingPenalty } = context.store.getState().play
    expect(pendingPenalty).toBe(0)
    expect(board.slice(-3).every((row) => row.every((cell) => cell === 'penalty'))).toBe(true)
  })

  it('publishes a spectrum after inserting the rows', async () => {
    const context = await playing()
    context.socket().notify('penalty:received', penalty(2))
    context.store.dispatch(spawnNext())
    expect(context.socket().last('spectrum:update').payload.heights).toEqual([
      2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
    ])
  })

  it('ignores a penalty for another round', async () => {
    const context = await playing()
    context.socket().notify('penalty:received', penalty(2, 'r0'))
    expect(context.store.getState().play.pendingPenalty).toBe(0)
  })

  it('ignores a penalty after this player has topped out', async () => {
    const context = await playing()
    topOut(context)
    expect(context.store.getState().play.toppedOut).toBe(true)
    context.socket().notify('penalty:received', penalty(2))
    expect(context.store.getState().play.pendingPenalty).toBe(0)
  })

  it('ignores a penalty after game:over', async () => {
    const context = await playing()
    context.socket().notify('game:over', { roundId: 'r1', reason: 'last_player', winner: bob })
    context.socket().notify('penalty:received', penalty(2))
    expect(context.store.getState().play.pendingPenalty).toBe(0)
  })
})

describe('createSocketRoom: piece supply', () => {
  it('sends piece:request without a requestId and returns the pieces', async () => {
    const { room, socket } = await joined()
    const reply = room.pieceSource({ roundId: 'r1', fromIndex: 0, count: 5 })
    const command = socket().last('piece:request')
    expect(command.payload).toEqual({ roundId: 'r1', fromIndex: 0, count: 5 })
    const pieces = [
      { roundId: 'r1', index: 0, type: 'O', origin: { x: 3, y: 0 }, rotation: 0 },
    ] as const
    command.answer({ ok: true, data: { pieces: [...pieces] } })
    await expect(reply).resolves.toEqual({ pieces })
  })

  it('rejects with the server error when the request is refused', async () => {
    const { room, socket } = await joined()
    const reply = room.pieceSource({ roundId: 'r0', fromIndex: 0, count: 5 })
    const error = { code: 'ROUND_MISMATCH', message: 'Stale round' } as const
    socket().last('piece:request').answer({ ok: false, error })
    await expect(reply).rejects.toEqual(new CommandFailedError(error))
  })

  it('shows the server message when a piece request is refused', async () => {
    const { store, room, socket } = await joined()
    const reply = room.pieceSource({ roundId: 'r1', fromIndex: 4096, count: 8 })
    const error = { code: 'BAD_REQUEST', message: 'Round piece limit reached' } as const
    socket().last('piece:request').answer({ ok: false, error })
    await expect(reply).rejects.toBeInstanceOf(CommandFailedError)
    expect(store.getState().session.lastError).toEqual(error)
  })

  it.each(['GAME_NOT_RUNNING', 'ROUND_MISMATCH', 'PLAYER_NOT_ACTIVE'] as const)(
    'shows nothing when a piece request loses a race (%s)',
    async (code) => {
      const { store, room, socket } = await joined()
      const reply = room.pieceSource({ roundId: 'r1', fromIndex: 0, count: 8 })
      socket()
        .last('piece:request')
        .answer({ ok: false, error: { code, message: 'late' } })
      await expect(reply).rejects.toBeInstanceOf(CommandFailedError)
      expect(store.getState().session.lastError).toBeNull()
    },
  )

  it('rejects with ConnectionClosedError before join and after dispose', async () => {
    const fresh = setup()
    await expect(
      fresh.room.pieceSource({ roundId: 'r1', fromIndex: 0, count: 1 }),
    ).rejects.toBeInstanceOf(ConnectionClosedError)
    const { room } = await joined()
    room.dispose()
    await expect(
      room.pieceSource({ roundId: 'r1', fromIndex: 0, count: 1 }),
    ).rejects.toBeInstanceOf(ConnectionClosedError)
  })

  it('asks for the first batch from index 0 and refills below the threshold', async () => {
    const context = await joined()
    context
      .socket()
      .notify('game:started', { roundId: 'r1', mode: 'classic', players: [alice, bob] })
    const controller = createGameController(context.store, context.room.pieceSource, () => {})
    controller.start()
    const first = context.socket().last('piece:request')
    expect(first.payload).toEqual({ roundId: 'r1', fromIndex: 0, count: PIECE_BATCH_SIZE })
    first.answer({
      ok: true,
      data: {
        pieces: Array.from({ length: PIECE_BATCH_SIZE }, (_, index) => ({
          roundId: 'r1',
          index,
          type: 'O' as const,
          origin: { x: 3, y: 0 },
          rotation: 0 as const,
        })),
      },
    })
    await flush()
    // Spawning takes the first piece; keep locking until the buffer is low.
    while (context.store.getState().play.buffer.length >= REFILL_THRESHOLD) {
      expect(context.socket().sentOf('piece:request')).toHaveLength(1)
      controller.handleKey(' ', false)
    }
    const refill = context.socket().last('piece:request')
    expect(context.socket().sentOf('piece:request')).toHaveLength(2)
    expect(refill.payload).toEqual({
      roundId: 'r1',
      fromIndex: PIECE_BATCH_SIZE,
      count: PIECE_BATCH_SIZE,
    })
    controller.stop()
  })
})

describe('createSocketRoom: reports to the server', () => {
  it('sends a spectrum after each lock, numbered from 1', async () => {
    const context = await playing()
    drop(context)
    const first = context.socket().last('spectrum:update').payload
    expect(first).toEqual({
      requestId: expect.any(String),
      roundId: 'r1',
      sequence: 1,
      heights: [0, 0, 0, 0, 2, 2, 0, 0, 0, 0],
    })
    drop(context, -4)
    expect(context.socket().last('spectrum:update').payload).toMatchObject({
      sequence: 2,
      heights: [2, 2, 0, 0, 2, 2, 0, 0, 0, 0],
    })
  })

  it('numbers spectrums from 1 again in the next round', async () => {
    const context = await playing()
    drop(context)
    drop(context)
    context.socket().notify('game:over', { roundId: 'r1', reason: 'last_player', winner: alice })
    context
      .socket()
      .notify('game:restarted', { roundId: 'r2', mode: 'classic', players: [alice, bob] })
    givePieces(context, 3, 'O', 'r2')
    drop(context)
    expect(context.socket().last('spectrum:update').payload).toMatchObject({
      roundId: 'r2',
      sequence: 1,
    })
  })

  it('reports a line clear with its count, after the spectrum', async () => {
    const context = await playing()
    clearTwoLines(context)
    const clear = context.socket().last('game:linesCleared')
    expect(clear.payload).toEqual({
      requestId: expect.any(String),
      roundId: 'r1',
      eventId: expect.any(String),
      count: 2,
    })
    const order = context.socket().sent.map((command) => command.event)
    expect(order.at(-2)).toBe('spectrum:update')
    expect(order.at(-1)).toBe('game:linesCleared')
    expect(context.socket().last('spectrum:update').payload.heights).toEqual(ZEROS)
  })

  it('gives each line clear its own event ID', async () => {
    const context = await playing(12)
    clearTwoLines(context)
    clearTwoLines(context)
    const ids = context
      .socket()
      .sentOf('game:linesCleared')
      .map((command) => command.payload.eventId)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })

  it('reports nothing to clear when a lock clears no line', async () => {
    const context = await playing()
    drop(context)
    expect(context.socket().sentOf('game:linesCleared')).toHaveLength(0)
  })

  it('reports one successfully soft-dropped cell and records the acknowledged score', async () => {
    const context = await playing()
    context.store.dispatch(spawnNext())
    context.store.dispatch(softDropRequested())
    const command = context.socket().last('game:softDrop')
    expect(command.payload).toEqual({
      requestId: expect.any(String),
      roundId: 'r1',
      eventId: expect.any(String),
    })
    command.answer({ ok: true, data: { scoreAwarded: 1, totalScore: 1 } })
    await flush()
    expect(context.store.getState().session.players[0]?.score).toBe(1)
  })

  it('reports a top-out once, with an event ID', async () => {
    const context = await playing(14)
    topOut(context)
    context.store.dispatch(spawnNext())
    const reports = context.socket().sentOf('player:topOut')
    expect(reports).toHaveLength(1)
    expect(reports[0].payload).toEqual({
      requestId: expect.any(String),
      roundId: 'r1',
      eventId: expect.any(String),
    })
  })

  it.each(['GAME_NOT_RUNNING', 'ROUND_MISMATCH', 'PLAYER_NOT_ACTIVE'] as const)(
    'shows nothing when a report is refused with %s',
    async (code) => {
      const context = await playing()
      drop(context)
      context
        .socket()
        .last('spectrum:update')
        .answer({ ok: false, error: { code, message: 'late' } })
      await flush()
      expect(context.store.getState().session.lastError).toBeNull()
    },
  )

  it('shows any other refusal of a report', async () => {
    const context = await playing()
    clearTwoLines(context)
    const error = { code: 'INVALID_LINE_COUNT', message: 'Bad count' } as const
    context.socket().last('game:linesCleared').answer({ ok: false, error })
    await flush()
    expect(context.store.getState().session.lastError).toEqual(error)
  })

  it('shows nothing when a report is accepted', async () => {
    const context = await playing()
    topOut(context)
    context.socket().last('player:topOut').answer({ ok: true, data: {} })
    context.socket().last('spectrum:update').answer({ ok: true, data: {} })
    await flush()
    expect(context.store.getState().session.lastError).toBeNull()
  })
})

describe('createSocketRoom: Score Rush levels follow accepted clears', () => {
  const ACCEPTED = {
    ok: true,
    data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 100 },
  } as const
  const speed = ({ store }: Setup) => {
    const { play, session } = store.getState()
    return {
      level: levelAt(play.acceptedLines),
      ms: tickIntervalFor(session.mode, play.acceptedLines),
    }
  }
  const LEVEL_0 = { level: 0, ms: 800 }
  const LEVEL_1 = { level: 1, ms: 715 }

  // Eight accepted lines, then a two-line clear the server has not answered yet.
  const awaitingTenthLine = async () => {
    const context = await joined({ mode: 'score_rush' })
    context
      .socket()
      .notify('game:started', { roundId: 'r1', mode: 'score_rush', players: [alice, bob] })
    givePieces(context, 25)
    for (let clear = 0; clear < 4; clear += 1) {
      clearTwoLines(context)
      context.socket().last('game:linesCleared').answer(ACCEPTED)
    }
    await flush()
    clearTwoLines(context)
    return context
  }

  it('waits for the answer, then goes up when the clear is accepted', async () => {
    const context = await awaitingTenthLine()
    expect(context.socket().sentOf('game:linesCleared')).toHaveLength(5)
    expect(speed(context)).toEqual(LEVEL_0)
    context.socket().last('game:linesCleared').answer(ACCEPTED)
    await flush()
    expect(speed(context)).toEqual(LEVEL_1)
  })

  it.each(['GAME_NOT_RUNNING', 'ROUND_MISMATCH', 'PLAYER_NOT_ACTIVE', 'BAD_REQUEST'] as const)(
    'stays the same when the clear is refused with %s, and the next accepted one still counts',
    async (code) => {
      const context = await awaitingTenthLine()
      context
        .socket()
        .last('game:linesCleared')
        .answer({ ok: false, error: { code, message: 'refused' } })
      await flush()
      expect(speed(context)).toEqual(LEVEL_0)

      givePieces(context, 5)
      clearTwoLines(context)
      context.socket().last('game:linesCleared').answer(ACCEPTED)
      await flush()
      expect(speed(context)).toEqual(LEVEL_1)
    },
  )

  it('ignores an acceptance that arrives after the next round started', async () => {
    const context = await awaitingTenthLine()
    const late = context.socket().last('game:linesCleared')
    context
      .socket()
      .notify('game:restarted', { roundId: 'r2', mode: 'score_rush', players: [alice, bob] })
    late.answer(ACCEPTED)
    await flush()
    expect(context.store.getState().play.acceptedLines).toBe(0)
  })
})

describe('createSocketRoom: scores', () => {
  const score = (setup: Setup, playerId: string) =>
    setup.store.getState().session.players.find((member) => member.playerId === playerId)?.score

  it('starts every player at 0 when the round starts', async () => {
    const context = await playing()
    expect([score(context, alice.playerId), score(context, bob.playerId)]).toEqual([0, 0])
  })

  it('shows the total from score:updated for the current round', async () => {
    const context = await playing()
    context.socket().notify('score:updated', {
      roundId: 'r1',
      ...bob,
      scoreAwarded: 100,
      totalScore: 140,
    })
    expect(score(context, bob.playerId)).toBe(140)
  })

  it('ignores score:updated for another round', async () => {
    const context = await playing()
    context.socket().notify('score:updated', {
      roundId: 'old',
      ...bob,
      scoreAwarded: 100,
      totalScore: 100,
    })
    expect(score(context, bob.playerId)).toBe(0)
  })

  it('takes your own total from the line-clear acknowledgement', async () => {
    const context = await playing()
    clearTwoLines(context)
    context
      .socket()
      .last('game:linesCleared')
      .answer({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 100 } })
    await flush()
    expect(score(context, alice.playerId)).toBe(100)
  })

  it('keeps the same total when the notification repeats the acknowledgement', async () => {
    const context = await playing()
    clearTwoLines(context)
    context
      .socket()
      .last('game:linesCleared')
      .answer({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 100 } })
    await flush()
    context.socket().notify('score:updated', {
      roundId: 'r1',
      ...alice,
      scoreAwarded: 100,
      totalScore: 100,
    })
    expect(score(context, alice.playerId)).toBe(100)
  })

  it('keeps 0 when a server without scoring acknowledges only the penalty', async () => {
    const context = await playing()
    clearTwoLines(context)
    context
      .socket()
      .last('game:linesCleared')
      .answer({ ok: true, data: { penaltyCount: 1 } } as never)
    await flush()
    expect(score(context, alice.playerId)).toBe(0)
    expect(context.store.getState().session.lastError).toBeNull()
  })

  it('keeps the score when a line clear is refused', async () => {
    const context = await playing()
    clearTwoLines(context)
    context
      .socket()
      .last('game:linesCleared')
      .answer({ ok: false, error: { code: 'GAME_NOT_RUNNING', message: 'over' } })
    await flush()
    expect(score(context, alice.playerId)).toBe(0)
  })

  it('ignores an acknowledgement that arrives after the next round started', async () => {
    const context = await playing()
    clearTwoLines(context)
    const late = context.socket().last('game:linesCleared')
    context
      .socket()
      .notify('game:restarted', { roundId: 'r2', mode: 'classic', players: [alice, bob] })
    late.answer({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 100 } })
    await flush()
    expect(score(context, alice.playerId)).toBe(0)
  })

  it('keeps final scores after game:over and resets them at the next round', async () => {
    const context = await playing()
    context.socket().notify('score:updated', {
      roundId: 'r1',
      ...bob,
      scoreAwarded: 800,
      totalScore: 800,
    })
    context.socket().notify('game:over', { roundId: 'r1', reason: 'last_player', winner: bob })
    expect(score(context, bob.playerId)).toBe(800)
    context
      .socket()
      .notify('game:restarted', { roundId: 'r2', mode: 'classic', players: [alice, bob] })
    expect(score(context, bob.playerId)).toBe(0)
  })

  it('ignores score:updated from a socket that is no longer current', async () => {
    const context = await playing()
    const old = context.socket()
    context.room.dispose()
    old.notify('score:updated', { roundId: 'r1', ...bob, scoreAwarded: 100, totalScore: 100 })
    expect(score(context, bob.playerId)).toBe(0)
  })
})

describe('createSocketRoom: losing the connection', () => {
  it('shows the connection-lost screen when the server closes the socket', async () => {
    const context = await playing()
    context.socket().drop()
    const { session } = context.store.getState()
    expect(session.phase).toBe('disconnected')
    expect(session.connection).toBe('disconnected')
  })

  it('shows the same screen when the socket cannot connect', () => {
    const { store, room, socket } = setup()
    room.join()
    socket().failToConnect()
    expect(store.getState().session.phase).toBe('disconnected')
  })

  it('drops a command still waiting, without logging it as an error', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { store, room, socket } = setup()
    room.join()
    socket().drop()
    await flush()
    expect(store.getState().session.phase).toBe('disconnected')
    expect(error).not.toHaveBeenCalled()
  })

  it('sends nothing and ignores the socket once the connection is lost', async () => {
    const context = await playing()
    const fake = context.socket()
    fake.drop()
    const sentBefore = fake.sent.length
    context.room.commands.start()
    fake.notify('room:hostChanged', bob)
    expect(fake.sent).toHaveLength(sentBefore)
    expect(context.sockets).toHaveLength(1)
  })

  it('does not show connection lost when the screen disposes the room', async () => {
    const context = await playing()
    context.room.dispose()
    expect(context.socket().disconnect).toHaveBeenCalledOnce()
    context.socket().drop()
    expect(context.store.getState().session.phase).toBe('running')
  })

  it('stops reporting and ignores notifications after dispose', async () => {
    const context = await playing()
    const fake = context.socket()
    context.room.dispose()
    const sentBefore = fake.sent.length
    drop(context)
    fake.notify('game:over', { roundId: 'r1', reason: 'last_player', winner: bob })
    expect(fake.sent).toHaveLength(sentBefore)
    expect(context.store.getState().session.phase).toBe('running')
  })
})

describe('createSocketRoom: unexpected failures', () => {
  it('logs a command that fails for a reason other than a closed connection', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fake = createFakeSocket()
    const broken = new Error('payload is not serializable')
    const throwing = {
      ...fake.socket,
      emit: () => {
        throw broken
      },
      on: fake.socket.on,
      disconnect: fake.socket.disconnect,
    }
    const store = makeStore()
    const room = createSocketRoom(() => throwing as unknown as typeof fake.socket)(store, route)
    room.join()
    await flush()
    expect(error).toHaveBeenCalledWith('Command failed', broken)
    expect(store.getState().session.phase).toBe('joining')
  })
})
