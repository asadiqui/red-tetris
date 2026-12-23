import type {
  BonusGameRoundData,
  LinesClearedPayload,
  PieceRequestData,
  BonusRoomJoinData,
  SpectrumUpdatePayload,
  TopOutPayload,
} from '@red-tetris/shared'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { createFakeSocket, flush } from '../test/fakeSocket'
import { createCommandSender, type CommandBody, type CommandData } from './commands'
import { ConnectionClosedError } from './errors'

const joinData: BonusRoomJoinData = {
  room: 'red',
  player: { playerId: 'p1', playerName: 'Alice', host: true, active: true },
  phase: 'waiting',
  roundId: null,
  mode: 'classic',
  players: [],
}

const setup = () => {
  const fake = createFakeSocket()
  return { fake, sender: createCommandSender(fake.socket) }
}

describe('createCommandSender', () => {
  it('emits the command with a requestId added to the body', () => {
    const { fake, sender } = setup()
    void sender.send('room:join', { room: 'red', playerName: 'Alice' })
    expect(fake.last('room:join').payload).toEqual({
      room: 'red',
      playerName: 'Alice',
      requestId: 'room:join-1',
    })
  })

  it('gives every command a different requestId within the connection', () => {
    const { fake, sender } = setup()
    void sender.send('game:start', {})
    void sender.send('game:start', {})
    void sender.send('game:restart', {})
    const ids = fake.sent.map((command) => (command.payload as { requestId: string }).requestId)
    expect(new Set(ids).size).toBe(3)
    expect(ids).toEqual(['game:start-1', 'game:start-2', 'game:restart-3'])
  })

  it('keeps every requestId within the 1-64 characters the protocol allows', () => {
    const { fake, sender } = setup()
    void sender.send('game:linesCleared', { roundId: 'r', eventId: 'e', count: 1 })
    const { requestId } = fake.last('game:linesCleared').payload
    expect(requestId.length).toBeGreaterThanOrEqual(1)
    expect(requestId.length).toBeLessThanOrEqual(64)
  })

  it('sends piece:request exactly as given, with no requestId', () => {
    const { fake, sender } = setup()
    void sender.send('piece:request', { roundId: 'r1', fromIndex: 0, count: 5 })
    expect(fake.last('piece:request').payload).toEqual({ roundId: 'r1', fromIndex: 0, count: 5 })
  })

  it('resolves with a success acknowledgement', async () => {
    const { fake, sender } = setup()
    const reply = sender.send('room:join', { room: 'red', playerName: 'Alice' })
    fake.last('room:join').answer({ ok: true, data: joinData })
    await expect(reply).resolves.toEqual({ ok: true, data: joinData })
  })

  it('resolves with an error acknowledgement instead of rejecting', async () => {
    const { fake, sender } = setup()
    const reply = sender.send('game:start', {})
    const failure = { ok: false, error: { code: 'HOST_ONLY', message: 'Host only' } } as const
    fake.last('game:start').answer(failure)
    await expect(reply).resolves.toEqual(failure)
  })

  it('rejects commands still waiting when closed, and ignores their late answers', async () => {
    const { fake, sender } = setup()
    const reply = sender.send('game:start', {})
    sender.close()
    await expect(reply).rejects.toBeInstanceOf(ConnectionClosedError)
    fake
      .last('game:start')
      .answer({ ok: true, data: { roundId: 'r1', mode: 'classic', players: [] } })
    await flush()
  })

  it('rejects at once after close, without emitting', async () => {
    const { fake, sender } = setup()
    sender.close()
    await expect(sender.send('game:start', {})).rejects.toBeInstanceOf(ConnectionClosedError)
    expect(fake.sent).toHaveLength(0)
  })

  it('does not reject commands that were already answered when closed', async () => {
    const { fake, sender } = setup()
    const reply = sender.send('game:start', {})
    fake
      .last('game:start')
      .answer({ ok: true, data: { roundId: 'r1', mode: 'classic', players: [] } })
    sender.close()
    await expect(reply).resolves.toEqual({
      ok: true,
      data: { roundId: 'r1', mode: 'classic', players: [] },
    })
  })
})

// Type-level checks: tsc -b fails if a client could build a payload shared/ does not allow.
describe('command types', () => {
  it('derives bodies and acknowledgement data from shared/', () => {
    expectTypeOf<CommandBody<'spectrum:update'>>().toEqualTypeOf<
      Omit<SpectrumUpdatePayload, 'requestId'>
    >()
    expectTypeOf<CommandBody<'game:linesCleared'>>().toEqualTypeOf<
      Omit<LinesClearedPayload, 'requestId'>
    >()
    expectTypeOf<CommandBody<'player:topOut'>>().toEqualTypeOf<Omit<TopOutPayload, 'requestId'>>()
    expectTypeOf<CommandData<'game:start'>>().toEqualTypeOf<BonusGameRoundData>()
    expectTypeOf<CommandData<'piece:request'>>().toEqualTypeOf<PieceRequestData>()
  })

  it('rejects payloads that do not match shared/', () => {
    const { sender } = setup()
    // @ts-expect-error unknown command
    void sender.send('room:kick', {})
    // @ts-expect-error room:join needs playerName
    void sender.send('room:join', { room: 'red' })
    // @ts-expect-error count is 1-4, not 5
    void sender.send('game:linesCleared', { roundId: 'r', eventId: 'e', count: 5 })
    // @ts-expect-error a spectrum has ten heights
    void sender.send('spectrum:update', { roundId: 'r', sequence: 1, heights: [0, 0] })
    // @ts-expect-error piece:request needs fromIndex
    void sender.send('piece:request', { roundId: 'r', count: 1 })
    // @ts-expect-error player:topOut needs an eventId
    void sender.send('player:topOut', { roundId: 'r' })
    expect(true).toBe(true)
  })
})
