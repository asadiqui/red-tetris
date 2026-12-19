import { afterEach, describe, expect, it } from 'vitest'
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client'
import type {
  Ack,
  ClientToServerEvents,
  GameOverPayload,
  GameRoundData,
  PieceRequestData,
  PieceRequestPayload,
  PlayerEliminatedPayload,
  RoomJoinData,
  RoomLeaveData,
  ServerToClientEvents,
  TopOutData,
} from '@red-tetris/shared'
import { createGameServer } from './index.js'

type TestClient = ClientSocket<ServerToClientEvents, ClientToServerEvents>

function listen<T>(socket: TestClient, event: string, timeout = 2_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout)
    socket.once(event, (payload: T) => {
      clearTimeout(timer)
      resolve(payload)
    })
  })
}

function connect(url: string): Promise<TestClient> {
  const socket = createClient<ServerToClientEvents, ClientToServerEvents>(url, { autoConnect: false, forceNew: true })
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket))
    socket.once('connect_error', reject)
    socket.connect()
  })
}

function join(socket: TestClient, requestId: string, room: string, playerName: string) {
  return new Promise<Ack<RoomJoinData>>((resolve) => socket.emit('room:join', { requestId, room, playerName }, resolve))
}

function leave(socket: TestClient, requestId: string) {
  return new Promise<Ack<RoomLeaveData>>((resolve) => socket.emit('room:leave', { requestId }, resolve))
}

function start(socket: TestClient, requestId: string) {
  return new Promise<Ack<GameRoundData>>((resolve) => socket.emit('game:start', { requestId }, resolve))
}

function restart(socket: TestClient, requestId: string) {
  return new Promise<Ack<GameRoundData>>((resolve) => socket.emit('game:restart', { requestId }, resolve))
}

function topOut(socket: TestClient, requestId: string, roundId: string, eventId: string) {
  return new Promise<Ack<TopOutData>>((resolve) => socket.emit('player:topOut', { requestId, roundId, eventId }, resolve))
}

function requestPieces(socket: TestClient, payload: unknown) {
  return new Promise<Ack<PieceRequestData>>((resolve) => socket.emit('piece:request', payload as PieceRequestPayload, resolve))
}

describe('Socket.IO room membership', () => {
  let clients: TestClient[] = []
  let currentServer: ReturnType<typeof createGameServer> | undefined
  let baseUrl: string

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.disconnect())
    if (currentServer) {
      const server = currentServer
      currentServer = undefined
      await new Promise<void>((resolve) => server.io.close(() => resolve()))
    }
  })

  async function setup() {
    let id = 0
    let round = 0
    const pieceTypes = ['O', 'I', 'J', 'L', 'S', 'T', 'Z'] as const
    let piece = 0
    currentServer = createGameServer(
      () => `server-player-${++id}`,
      () => `round-${++round}`,
      () => pieceTypes[piece++ % pieceTypes.length],
    )
    await new Promise<void>((resolve) => currentServer!.httpServer.listen(0, '127.0.0.1', resolve))
    const address = currentServer.httpServer.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP listener')
    baseUrl = `http://127.0.0.1:${address.port}`
  }

  async function client() {
    const socket = await connect(baseUrl)
    clients.push(socket)
    return socket
  }

  it('assigns the first host, returns the full roster, and replays a retried join once', async () => {
    await setup()
    const alice = await client()
    const hostEvent = listen(alice, 'room:hostChanged')
    const first = await join(alice, 'join-a', ' red ', 'Same')
    expect(first).toMatchObject({ ok: true, data: { room: 'red', player: { playerId: 'server-player-1', host: true }, phase: 'waiting', roundId: null } })
    expect(first.data.players).toEqual([{ playerId: 'server-player-1', playerName: 'Same', host: true, active: true, spectrum: null }])
    expect(await hostEvent).toEqual({ playerId: 'server-player-1', playerName: 'Same' })

    const bob = await client()
    const joined = listen(alice, 'room:playerJoined')
    const second = await join(bob, 'join-b', 'red', 'Same')
    expect(second.data.players).toHaveLength(2)
    expect(second.data.players[0].playerId).not.toBe(second.data.players[1].playerId)
    expect(await joined).toEqual({ player: { playerId: 'server-player-2', playerName: 'Same', host: false, active: true } })

    const retry = await join(alice, 'join-a', ' red ', 'Same')
    expect(retry).toEqual(first)
    expect(await leave(alice, 'join-a')).toMatchObject({ ok: false, error: { code: 'REQUEST_ID_REUSED' } })
  })

  it('isolates equal display names and host notifications across concurrent rooms', async () => {
    await setup()
    const redAlice = await client()
    const blueAlice = await client()
    const blueHost = listen(blueAlice, 'room:hostChanged')
    const redJoin = await join(redAlice, 'red-join', 'red', 'Alice')
    const blueJoin = await join(blueAlice, 'blue-join', 'blue', 'Alice')
    expect(redJoin.data.player.playerId).not.toBe(blueJoin.data.player.playerId)
    expect(await blueHost).toEqual({ playerId: blueJoin.data.player.playerId, playerName: 'Alice' })

    const redGuest = await client()
    const redMigrated = listen(redGuest, 'room:hostChanged')
    const redJoined = listen(redAlice, 'room:playerJoined')
    const blueJoined = listen(blueAlice, 'room:playerJoined', 80)
    const redGuestJoin = await join(redGuest, 'red-guest', 'red', 'Bob')
    expect(await redJoined).toMatchObject({ player: { playerName: 'Bob' } })
    await expect(blueJoined).rejects.toThrow('Timed out')

    const blueHostChanged = listen(blueAlice, 'room:hostChanged', 80)
    await leave(redAlice, 'red-leave')
    expect(await redMigrated).toEqual({ playerId: redGuestJoin.data.player.playerId, playerName: 'Bob' })
    await expect(blueHostChanged).rejects.toThrow('Timed out')
  })

  it('migrates host to the earliest survivor on leave and disconnect, then deletes an empty room', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const carol = await client()
    const dave = await client()
    const aliceJoinHost = listen(alice, 'room:hostChanged')
    await join(alice, 'a', 'duo', 'Alice')
    await aliceJoinHost
    await join(bob, 'b', 'duo', 'Bob')
    await join(carol, 'c', 'duo', 'Carol')
    await join(dave, 'd', 'duo', 'Dave')

    const nonHostLeft = listen(alice, 'room:playerLeft')
    expect(await leave(dave, 'leave-d')).toEqual({ ok: true, data: { room: 'duo' } })
    expect(await nonHostLeft).toMatchObject({ playerId: 'server-player-4', reason: 'leave' })

    const bobLeft = listen(bob, 'room:playerLeft')
    const migrated = listen(bob, 'room:hostChanged')
    expect(await leave(alice, 'leave-a')).toEqual({ ok: true, data: { room: 'duo' } })
    expect(await bobLeft).toMatchObject({ playerId: 'server-player-1', reason: 'leave' })
    expect(await migrated).toEqual({ playerId: 'server-player-2', playerName: 'Bob' })

    const carolLeft = listen(carol, 'room:playerLeft')
    const carolHost = listen(carol, 'room:hostChanged')
    bob.disconnect()
    expect(await carolLeft).toMatchObject({ playerId: 'server-player-2', reason: 'disconnect' })
    expect(await carolHost).toEqual({ playerId: 'server-player-3', playerName: 'Carol' })

    await leave(carol, 'leave-c')
    const replacement = await client()
    const recreated = await join(replacement, 'rejoin', 'duo', 'Dan')
    expect(recreated.data.player.host).toBe(true)
    expect(recreated.data.players).toHaveLength(1)
  })

  it('rejects malformed payloads, duplicate/cross-room joins, and leave without membership', async () => {
    await setup()
    const socket = await client()
    expect(await leave(socket, 'leave-first')).toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })
    expect(await join(socket, 'bad', '  ', 'Alice')).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })
    expect(await join(socket, 'join', 'red', 'Alice')).toMatchObject({ ok: true })
    expect(await join(socket, 'join-2', 'blue', 'Alice')).toMatchObject({ ok: false, error: { code: 'ALREADY_JOINED' } })
    expect(await join(socket, 'join', 'blue', 'Alice')).toMatchObject({ ok: false, error: { code: 'REQUEST_ID_REUSED' } })
  })

  it('enforces host-only start and the waiting/running/over transition errors', async () => {
    await setup()
    const absent = await client()
    expect(await start(absent, 'start-absent')).toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })
    expect(await restart(absent, 'restart-absent')).toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })
    expect(await topOut(absent, 'topout-absent', 'round-1', 'event-absent')).toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })

    const host = await client()
    const guest = await client()
    await join(host, 'start-host-join', 'lifecycle', 'Host')
    await join(guest, 'start-guest-join', 'lifecycle', 'Guest')
    expect(await topOut(host, 'topout-waiting', 'round-1', 'waiting-event'))
      .toMatchObject({ ok: false, error: { code: 'GAME_NOT_RUNNING' } })
    expect(await start(guest, 'start-nonhost')).toMatchObject({ ok: false, error: { code: 'HOST_ONLY' } })
    expect(await restart(host, 'restart-waiting')).toMatchObject({ ok: false, error: { code: 'GAME_NOT_OVER' } })

    const hostStarted = listen<GameRoundData>(host, 'game:started')
    const guestStarted = listen<GameRoundData>(guest, 'game:started')
    const started = await start(host, 'start-once')
    expect(started).toEqual({ ok: true, data: { roundId: 'round-3', players: [
      { playerId: 'server-player-1', playerName: 'Host' },
      { playerId: 'server-player-2', playerName: 'Guest' },
    ] } })
    expect(await hostStarted).toEqual(started.data)
    expect(await guestStarted).toEqual(started.data)

    const lateJoiner = await client()
    expect(await join(lateJoiner, 'start-late-join', 'lifecycle', 'Late'))
      .toMatchObject({ ok: false, error: { code: 'ROOM_LOCKED' } })

    const repeatedNotification = listen<GameRoundData>(guest, 'game:started', 60).then(() => false).catch(() => true)
    expect(await start(host, 'start-once')).toEqual(started)
    expect(await repeatedNotification).toBe(true)
    expect(await start(host, 'start-running')).toMatchObject({ ok: false, error: { code: 'GAME_ALREADY_RUNNING' } })
    expect(await start(guest, 'start-nonhost-running')).toMatchObject({ ok: false, error: { code: 'GAME_ALREADY_RUNNING' } })
  })

  it('restarts only from over, reactivates current members, and emits one fresh-round event', async () => {
    await setup()
    const host = await client()
    const guest = await client()
    await join(host, 'restart-host-join', 'restart-room', 'Host')
    await join(guest, 'restart-guest-join', 'restart-room', 'Guest')
    expect(await restart(guest, 'restart-nonhost-waiting')).toMatchObject({ ok: false, error: { code: 'GAME_NOT_OVER' } })
    const started = await start(host, 'restart-start')
    if (!started.ok) throw new Error('Expected the first round to start')

    const eliminated = listen<PlayerEliminatedPayload>(host, 'player:eliminated')
    const over = listen<GameOverPayload>(host, 'game:over')
    expect(await topOut(guest, 'restart-guest-out', started.data.roundId, 'guest-out-1')).toEqual({ ok: true, data: {} })
    expect(await eliminated).toMatchObject({ playerId: 'server-player-2', reason: 'top_out' })
    expect(await over).toEqual({ roundId: started.data.roundId, reason: 'last_player', winner: { playerId: 'server-player-1', playerName: 'Host' } })
    expect(await topOut(guest, 'restart-guest-out-retry', started.data.roundId, 'guest-out-1'))
      .toEqual({ ok: true, data: {} })
    expect(await topOut(guest, 'restart-guest-out-new', started.data.roundId, 'guest-out-2'))
      .toMatchObject({ ok: false, error: { code: 'GAME_NOT_RUNNING' } })

    const lateJoiner = await client()
    const joined = await join(lateJoiner, 'restart-late-join', 'restart-room', 'Late')
    expect(joined).toMatchObject({ ok: true, data: { phase: 'over' } })
    expect(await restart(guest, 'restart-nonhost-over')).toMatchObject({ ok: false, error: { code: 'HOST_ONLY' } })
    expect(await start(host, 'start-after-over')).toMatchObject({ ok: false, error: { code: 'GAME_ALREADY_RUNNING' } })

    const restartedHost = listen<GameRoundData>(host, 'game:restarted')
    const restartedGuest = listen<GameRoundData>(guest, 'game:restarted')
    const restartedLate = listen<GameRoundData>(lateJoiner, 'game:restarted')
    const nextRound = await restart(host, 'restart-host')
    expect(nextRound).toEqual({ ok: true, data: {
      roundId: 'round-5',
      players: [
        { playerId: 'server-player-1', playerName: 'Host' },
        { playerId: 'server-player-2', playerName: 'Guest' },
        { playerId: 'server-player-3', playerName: 'Late' },
      ],
    } })
    expect(await restartedHost).toEqual(nextRound.data)
    expect(await restartedGuest).toEqual(nextRound.data)
    expect(await restartedLate).toEqual(nextRound.data)
    const repeatedRestart = listen<GameRoundData>(host, 'game:restarted', 60).then(() => false).catch(() => true)
    expect(await restart(host, 'restart-host')).toEqual(nextRound)
    expect(await repeatedRestart).toBe(true)
    expect(await restart(host, 'restart-running')).toMatchObject({ ok: false, error: { code: 'GAME_NOT_OVER' } })
    expect(await topOut(guest, 'restart-stale-topout', started.data.roundId, 'stale-event')).toMatchObject({ ok: false, error: { code: 'ROUND_MISMATCH' } })
  })

  it('serves one cached sequence across players, timings, overlapping batches, and sequence extension', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    await join(alice, 'pieces-alice-join', 'piece-room', 'Alice')
    await join(bob, 'pieces-bob-join', 'piece-room', 'Bob')
    const { data: round } = await start(alice, 'pieces-start')

    const aliceFirst = await requestPieces(alice, { roundId: round.roundId, fromIndex: 0, count: 2 })
    expect(aliceFirst).toEqual({ ok: true, data: { pieces: [
      { roundId: round.roundId, index: 0, type: 'O', origin: { x: 3, y: 0 }, rotation: 0 },
      { roundId: round.roundId, index: 1, type: 'I', origin: { x: 3, y: 0 }, rotation: 0 },
    ] } })

    const bobOverlap = await requestPieces(bob, { roundId: round.roundId, fromIndex: 1, count: 2 })
    expect(bobOverlap).toEqual({ ok: true, data: { pieces: [
      aliceFirst.ok && aliceFirst.data.pieces[1],
      { roundId: round.roundId, index: 2, type: 'J', origin: { x: 3, y: 0 }, rotation: 0 },
    ] } })
    const extended = await requestPieces(bob, { roundId: round.roundId, fromIndex: 4, count: 2 })
    const aliceLater = await requestPieces(alice, { roundId: round.roundId, fromIndex: 4, count: 2 })
    expect(aliceLater).toEqual(extended)
    expect(extended.ok && extended.data.pieces.map(({ index }) => index)).toEqual([4, 5])
  })

  it('rejects piece requests without membership and validates round, index, count, phase, and lookahead', async () => {
    await setup()
    const absent = await client()
    expect(await requestPieces(absent, { roundId: 'round-1', fromIndex: 0, count: 1 }))
      .toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })

    const host = await client()
    await join(host, 'piece-validation-join', 'piece-validation', 'Host')
    expect(await requestPieces(host, { roundId: 'round-1', fromIndex: 0, count: 1 }))
      .toMatchObject({ ok: false, error: { code: 'GAME_NOT_RUNNING' } })
    const { data: round } = await start(host, 'piece-validation-start')
    expect(await requestPieces(host, { roundId: 'stale-round', fromIndex: 0, count: 1 }))
      .toMatchObject({ ok: false, error: { code: 'ROUND_MISMATCH' } })

    const invalid = [
      null,
      { roundId: '', fromIndex: 0, count: 1 },
      { roundId: round.roundId, fromIndex: -1, count: 1 },
      { roundId: round.roundId, fromIndex: 0.5, count: 1 },
      { roundId: round.roundId, fromIndex: 0, count: 0 },
      { roundId: round.roundId, fromIndex: 0, count: 17 },
      { roundId: round.roundId, fromIndex: 0, count: 1.5 },
      { roundId: round.roundId, fromIndex: Number.MAX_SAFE_INTEGER, count: 2 },
      { roundId: round.roundId, fromIndex: 65, count: 1 },
    ]
    for (const payload of invalid) {
      expect(await requestPieces(host, payload))
        .toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })
    }
    expect(await requestPieces(host, { roundId: round.roundId, fromIndex: 64, count: 1 }))
      .toMatchObject({ ok: true, data: { pieces: [{ index: 64 }] } })
  })

  it('starts an independent sequence for another room and a fresh sequence after restart', async () => {
    await setup()
    const redHost = await client()
    const blueHost = await client()
    await join(redHost, 'piece-red-join', 'red-pieces', 'Red')
    await join(blueHost, 'piece-blue-join', 'blue-pieces', 'Blue')
    const redRound = await start(redHost, 'piece-red-start')
    const blueRound = await start(blueHost, 'piece-blue-start')
    if (!redRound.ok || !blueRound.ok) throw new Error('Expected both rooms to start')
    const redFirst = await requestPieces(redHost, { roundId: redRound.data.roundId, fromIndex: 0, count: 1 })
    const blueFirst = await requestPieces(blueHost, { roundId: blueRound.data.roundId, fromIndex: 0, count: 1 })
    expect(redFirst.ok && redFirst.data.pieces[0]).toMatchObject({ roundId: redRound.data.roundId, index: 0 })
    expect(blueFirst.ok && blueFirst.data.pieces[0]).toMatchObject({ roundId: blueRound.data.roundId, index: 0 })

    expect(await topOut(redHost, 'piece-red-topout', redRound.data.roundId, 'piece-red-event')).toEqual({ ok: true, data: {} })
    const nextRound = await restart(redHost, 'piece-red-restart')
    if (!nextRound.ok) throw new Error('Expected red room to restart')
    const reset = await requestPieces(redHost, { roundId: nextRound.data.roundId, fromIndex: 0, count: 2 })
    expect(reset.ok && reset.data.pieces.map(({ index, roundId }) => ({ index, roundId }))).toEqual([
      { index: 0, roundId: nextRound.data.roundId },
      { index: 1, roundId: nextRound.data.roundId },
    ])
    expect(await requestPieces(redHost, { roundId: redRound.data.roundId, fromIndex: 0, count: 1 }))
      .toMatchObject({ ok: false, error: { code: 'ROUND_MISMATCH' } })
  })

  it('rejects piece requests from an eliminated player', async () => {
    await setup()
    const host = await client()
    const eliminated = await client()
    const survivor = await client()
    await join(host, 'inactive-piece-host-join', 'inactive-piece', 'Host')
    await join(eliminated, 'inactive-piece-eliminated-join', 'inactive-piece', 'Eliminated')
    await join(survivor, 'inactive-piece-survivor-join', 'inactive-piece', 'Survivor')
    const started = await start(host, 'inactive-piece-start')
    if (!started.ok) throw new Error('Expected the round to start')

    expect(await topOut(eliminated, 'inactive-piece-topout', started.data.roundId, 'inactive-piece-event'))
      .toEqual({ ok: true, data: {} })
    expect(await requestPieces(eliminated, { roundId: started.data.roundId, fromIndex: 0, count: 1 }))
      .toMatchObject({ ok: false, error: { code: 'PLAYER_NOT_ACTIVE' } })
    const hostPiece = await requestPieces(host, { roundId: started.data.roundId, fromIndex: 0, count: 1 })
    const survivorPiece = await requestPieces(survivor, { roundId: started.data.roundId, fromIndex: 0, count: 1 })
    expect(survivorPiece).toEqual(hostPiece)
  })

  it('enforces the absolute piece-sequence limit at the end of a long round', async () => {
    await setup()
    const host = await client()
    await join(host, 'piece-limit-join', 'piece-limit', 'Host')
    const started = await start(host, 'piece-limit-start')
    if (!started.ok) throw new Error('Expected the round to start')

    let cachedEnd = 0
    while (cachedEnd < 4096) {
      const fromIndex = Math.min(cachedEnd + 64, 4080)
      const count = Math.min(16, 4096 - fromIndex)
      const response = await requestPieces(host, { roundId: started.data.roundId, fromIndex, count })
      expect(response.ok).toBe(true)
      cachedEnd = fromIndex + count
    }
    expect(await requestPieces(host, { roundId: started.data.roundId, fromIndex: 4096, count: 1 }))
      .toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })
    expect(await requestPieces(host, { roundId: started.data.roundId, fromIndex: 4095, count: 1 }))
      .toMatchObject({ ok: true, data: { pieces: [{ index: 4095 }] } })
  })

  it('handles top-out idempotently, rejects stale rounds, and ends on the last active player', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const carol = await client()
    await join(alice, 'topout-alice-join', 'topout-room', 'Alice')
    await join(bob, 'topout-bob-join', 'topout-room', 'Bob')
    await join(carol, 'topout-carol-join', 'topout-room', 'Carol')
    const started = await start(alice, 'topout-start')
    if (!started.ok) throw new Error('Expected round to start')
    expect(await topOut(bob, 'topout-stale', 'old-round', 'stale')).toMatchObject({ ok: false, error: { code: 'ROUND_MISMATCH' } })
    expect(await topOut(bob, 'topout-bad-event', started.data.roundId, '')).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })

    const aliceEliminated = listen<PlayerEliminatedPayload>(alice, 'player:eliminated')
    const bobSeesElimination = listen<PlayerEliminatedPayload>(bob, 'player:eliminated')
    const carolSeesElimination = listen<PlayerEliminatedPayload>(carol, 'player:eliminated')
    expect(await topOut(alice, 'topout-alice-out', started.data.roundId, 'alice-event')).toEqual({ ok: true, data: {} })
    const aliceEvent = await aliceEliminated
    expect(aliceEvent).toMatchObject({ playerId: 'server-player-1', playerName: 'Alice', roundId: started.data.roundId, reason: 'top_out' })
    expect(await bobSeesElimination).toEqual(aliceEvent)
    expect(await carolSeesElimination).toEqual(aliceEvent)

    const duplicateElimination = listen<PlayerEliminatedPayload>(alice, 'player:eliminated', 60).then(() => false).catch(() => true)
    expect(await topOut(alice, 'topout-alice-retry', started.data.roundId, 'alice-event')).toEqual({ ok: true, data: {} })
    expect(await duplicateElimination).toBe(true)
    expect(await topOut(alice, 'topout-alice-new-event', started.data.roundId, 'alice-event-new'))
      .toMatchObject({ ok: false, error: { code: 'PLAYER_NOT_ACTIVE' } })

    const gameOver = listen<GameOverPayload>(carol, 'game:over')
    const bobEvent = listen<PlayerEliminatedPayload>(carol, 'player:eliminated')
    await topOut(bob, 'topout-bob-out', started.data.roundId, 'bob-event')
    expect(await bobEvent).toMatchObject({ playerId: 'server-player-2', reason: 'top_out' })
    expect(await gameOver).toEqual({ roundId: started.data.roundId, reason: 'last_player', winner: { playerId: 'server-player-3', playerName: 'Carol' } })
    const duplicateGameOver = listen<GameOverPayload>(carol, 'game:over', 60).then(() => false).catch(() => true)
    expect(await topOut(carol, 'topout-after-over', started.data.roundId, 'carol-event')).toMatchObject({ ok: false, error: { code: 'GAME_NOT_RUNNING' } })
    expect(await duplicateGameOver).toBe(true)
  })

  it('ends a solo top-out with no winner and the frozen solo_top_out reason', async () => {
    await setup()
    const solo = await client()
    await join(solo, 'solo-join', 'solo-room', 'Solo')
    const soloStart = await start(solo, 'solo-start')
    if (!soloStart.ok) throw new Error('Expected solo round to start')
    const soloOver = listen<GameOverPayload>(solo, 'game:over')
    await topOut(solo, 'solo-out', soloStart.data.roundId, 'solo-event')
    expect(await soloOver).toEqual({ roundId: soloStart.data.roundId, reason: 'solo_top_out', winner: null })
  })

  it('resolves running disconnects after membership and host notifications', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const carol = await client()
    await join(alice, 'disconnect-alice-join', 'disconnect-room', 'Alice')
    await join(bob, 'disconnect-bob-join', 'disconnect-room', 'Bob')
    await join(carol, 'disconnect-carol-join', 'disconnect-room', 'Carol')
    const started = await start(alice, 'disconnect-start')
    if (!started.ok) throw new Error('Expected round to start')

    const hostLeft = listen(bob, 'room:playerLeft')
    const hostChanged = listen(bob, 'room:hostChanged')
    const aliceLeftCarol = listen(carol, 'room:playerLeft')
    alice.disconnect()
    expect(await hostLeft).toMatchObject({ playerId: 'server-player-1', reason: 'disconnect' })
    expect(await hostChanged).toEqual({ playerId: 'server-player-2', playerName: 'Bob' })
    expect(await aliceLeftCarol).toMatchObject({ playerId: 'server-player-1', reason: 'disconnect' })

    const gameOver = listen<GameOverPayload>(carol, 'game:over')
    const lastLeft = listen(carol, 'room:playerLeft')
    bob.disconnect()
    expect(await lastLeft).toMatchObject({ playerId: 'server-player-2', reason: 'disconnect' })
    expect(await gameOver).toEqual({ roundId: started.data.roundId, reason: 'last_player', winner: { playerId: 'server-player-3', playerName: 'Carol' } })
  })

  it('treats room:leave during a running round as departure and elects the last survivor', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const carol = await client()
    await join(alice, 'leave-alice-join', 'leave-room', 'Alice')
    await join(bob, 'leave-bob-join', 'leave-room', 'Bob')
    await join(carol, 'leave-carol-join', 'leave-room', 'Carol')
    const started = await start(alice, 'leave-start')
    if (!started.ok) throw new Error('Expected round to start')

    const aliceLeft = listen(bob, 'room:playerLeft')
    const hostChanged = listen(bob, 'room:hostChanged')
    await leave(alice, 'leave-alice')
    expect(await aliceLeft).toMatchObject({ playerId: 'server-player-1', reason: 'leave' })
    expect(await hostChanged).toEqual({ playerId: 'server-player-2', playerName: 'Bob' })

    const bobLeft = listen(carol, 'room:playerLeft')
    const gameOver = listen<GameOverPayload>(carol, 'game:over')
    await leave(bob, 'leave-bob')
    expect(await bobLeft).toMatchObject({ playerId: 'server-player-2', reason: 'leave' })
    expect(await gameOver).toEqual({ roundId: started.data.roundId, reason: 'last_player', winner: { playerId: 'server-player-3', playerName: 'Carol' } })
  })

  it('isolates lifecycle notifications between rooms', async () => {
    await setup()
    const solo = await client()
    const other = await client()
    await join(solo, 'isolated-solo-join', 'solo', 'Solo')
    await join(other, 'isolated-other-join', 'other', 'Other')
    const otherStarted = listen<GameRoundData>(other, 'game:started', 60).then(() => false).catch(() => true)
    const started = await start(solo, 'isolated-start')
    if (!started.ok) throw new Error('Expected round to start')
    expect(await otherStarted).toBe(true)
    const over = listen<GameOverPayload>(other, 'game:over', 60).then(() => false).catch(() => true)
    solo.disconnect()
    expect(await over).toBe(true)
  })
})
