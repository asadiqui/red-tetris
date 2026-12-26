import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join as joinPath } from 'node:path'
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client'
import type {
  Ack,
  BonusClientToServerEvents,
  BonusGameRoundData,
  BonusGameOverPayload,
  BonusRoomJoinData,
  BonusServerToClientEvents,
  BonusMode,
  GameOverPayload,
  LinesClearedData,
  PieceRequestData,
  PieceRequestPayload,
  PlayerEliminatedPayload,
  RoomLeaveData,
  ScoreUpdatedPayload,
  Spectrum,
  SpectrumUpdateData,
  TopOutData,
} from '@red-tetris/shared'
import { createGameServer } from './index.js'
import { MAX_CACHED_COMMANDS_PER_SOCKET, MAX_LINE_CLEAR_EVENTS_PER_PLAYER_PER_ROUND } from './rooms.js'
import { JsonScoreStore, type ScoreStore } from './bonus/score-store.js'
import type { ServerLimits } from './rooms.js'

type TestClient = ClientSocket<BonusServerToClientEvents, BonusClientToServerEvents>

function listen<T>(socket: TestClient, event: string, timeout = 2_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeout)
    socket.once(event, (payload: T) => {
      clearTimeout(timer)
      resolve(payload)
    })
  })
}

function connect(url: string, address = '198.51.100.1', forwardedFor = '203.0.113.250'): Promise<TestClient> {
  const socket = createClient<BonusServerToClientEvents, BonusClientToServerEvents>(url, {
    autoConnect: false,
    forceNew: true,
    extraHeaders: { 'cf-connecting-ip': address, 'x-forwarded-for': forwardedFor },
  })
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket))
    socket.once('connect_error', reject)
    socket.connect()
  })
}

function join(socket: TestClient, requestId: string, room: string, playerName: string) {
  return new Promise<Ack<BonusRoomJoinData>>((resolve) => socket.emit('room:join', { requestId, room, playerName }, resolve))
}

function setMode(socket: TestClient, requestId: string, mode: unknown) {
  return new Promise<Ack<{ mode: BonusMode }>>((resolve) => socket.emit('room:setMode', { requestId, mode } as { requestId: string; mode: BonusMode }, resolve))
}

function leave(socket: TestClient, requestId: string) {
  return new Promise<Ack<RoomLeaveData>>((resolve) => socket.emit('room:leave', { requestId }, resolve))
}

function start(socket: TestClient, requestId: string) {
  return new Promise<Ack<BonusGameRoundData>>((resolve) => socket.emit('game:start', { requestId }, resolve))
}

function restart(socket: TestClient, requestId: string) {
  return new Promise<Ack<BonusGameRoundData>>((resolve) => socket.emit('game:restart', { requestId }, resolve))
}

function topOut(socket: TestClient, requestId: string, roundId: string, eventId: string) {
  return new Promise<Ack<TopOutData>>((resolve) => socket.emit('player:topOut', { requestId, roundId, eventId }, resolve))
}

function requestPieces(socket: TestClient, payload: unknown) {
  return new Promise<Ack<PieceRequestData>>((resolve) => socket.emit('piece:request', payload as PieceRequestPayload, resolve))
}

function updateSpectrum(socket: TestClient, requestId: string, roundId: string, sequence: number, heights: unknown) {
  return new Promise<Ack<SpectrumUpdateData>>((resolve) => socket.emit('spectrum:update', {
    requestId, roundId, sequence, heights: heights as Spectrum,
  }, resolve))
}

function reportLines(socket: TestClient, requestId: string, roundId: string, eventId: string, count: number) {
  return new Promise<Ack<LinesClearedData>>((resolve) => socket.emit('game:linesCleared', {
    requestId, roundId, eventId, count,
  }, resolve))
}

function expectNoEvent(socket: TestClient, event: string, timeout = 40) {
  return listen(socket, event, timeout).then(() => false, () => true)
}

describe('Socket.IO room membership', () => {
  let clients: TestClient[] = []
  let currentServer: ReturnType<typeof createGameServer> | undefined
  let baseUrl: string
  let scoreDirectory: string | undefined
  let activeScoreStore: ScoreStore | undefined

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.disconnect())
    if (currentServer) {
      const server = currentServer
      currentServer = undefined
      await new Promise<void>((resolve) => server.io.close(() => resolve()))
    }
    await activeScoreStore?.flush()
    if (scoreDirectory) {
      const directory = scoreDirectory
      scoreDirectory = undefined
      await rm(directory, { recursive: true, force: true })
    }
  })

  async function setup(scoreFileIsDirectory = false, providedScoreStore?: ScoreStore, limits?: Partial<ServerLimits>) {
    scoreDirectory = await mkdtemp(joinPath(tmpdir(), 'red-tetris-room-scores-'))
    let id = 0
    let round = 0
    const pieceTypes = ['O', 'I', 'J', 'L', 'S', 'T', 'Z'] as const
    let piece = 0
    activeScoreStore = providedScoreStore ?? new JsonScoreStore(scoreFileIsDirectory ? scoreDirectory : joinPath(scoreDirectory, 'scores.json'))
    currentServer = createGameServer(
      () => `server-player-${++id}`,
      () => `round-${++round}`,
      () => pieceTypes[piece++ % pieceTypes.length],
      undefined,
      activeScoreStore,
      limits,
    )
    await new Promise<void>((resolve) => currentServer!.httpServer.listen(0, '127.0.0.1', resolve))
    const address = currentServer.httpServer.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP listener')
    baseUrl = `http://127.0.0.1:${address.port}`
  }

  async function client(address?: string, forwardedFor?: string) {
    const socket = await connect(baseUrl, address, forwardedFor)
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

  it('configures a room mode, isolates broadcasts, and returns the mode to later joiners', async () => {
    await setup()
    const host = await client()
    const guest = await client()
    const otherRoomMember = await client()
    await join(host, 'mode-host-join', 'mode-room', 'Host')
    await join(guest, 'mode-guest-join', 'mode-room', 'Guest')
    await join(otherRoomMember, 'mode-other-join', 'other-mode-room', 'Other')

    const hostChange = listen<{ mode: BonusMode }>(host, 'room:modeChanged')
    const guestChange = listen<{ mode: BonusMode }>(guest, 'room:modeChanged')
    const otherRoomIsolated = expectNoEvent(otherRoomMember, 'room:modeChanged')
    expect(await setMode(host, 'mode-set-gravity', 'increased_gravity')).toEqual({
      ok: true,
      data: { mode: 'increased_gravity' },
    })
    expect(await hostChange).toEqual({ mode: 'increased_gravity' })
    expect(await guestChange).toEqual({ mode: 'increased_gravity' })
    expect(await otherRoomIsolated).toBe(true)

    const laterJoiner = await client()
    expect(await join(laterJoiner, 'mode-late-join', 'mode-room', 'Later')).toMatchObject({
      ok: true,
      data: { mode: 'increased_gravity' },
    })
  })

  it('rejects unauthorized, invalid, and running mode changes without a broadcast or state change', async () => {
    await setup()
    const host = await client()
    const guest = await client()
    await join(host, 'mode-guards-host-join', 'mode-guards', 'Host')
    await join(guest, 'mode-guards-guest-join', 'mode-guards', 'Guest')

    const noUnauthorizedBroadcast = expectNoEvent(host, 'room:modeChanged')
    expect(await setMode(guest, 'mode-guest-denied', 'increased_gravity')).toMatchObject({
      ok: false,
      error: { code: 'HOST_ONLY' },
    })
    expect(await setMode(host, 'mode-invalid', 'invisible')).toMatchObject({
      ok: false,
      error: { code: 'BAD_REQUEST' },
    })
    expect(await noUnauthorizedBroadcast).toBe(true)

    const startedNotice = listen<BonusGameRoundData>(guest, 'game:started')
    const started = await start(host, 'mode-guards-start')
    expect(started).toMatchObject({ ok: true, data: { mode: 'classic' } })
    expect(await startedNotice).toMatchObject({ mode: 'classic' })
    const noRunningBroadcast = expectNoEvent(host, 'room:modeChanged')
    expect(await setMode(host, 'mode-running-denied', 'increased_gravity')).toMatchObject({
      ok: false,
      error: { code: 'GAME_ALREADY_RUNNING' },
    })
    expect(await noRunningBroadcast).toBe(true)
  })

  it('allows mode changes after a round and carries the selected mode through restart and score persistence', async () => {
    await setup()
    const host = await client()
    await join(host, 'mode-over-host-join', 'mode-over', 'Host')
    const started = await start(host, 'mode-over-start')
    if (!started.ok) throw new Error('Expected round to start')
    expect(await topOut(host, 'mode-over-topout', started.data.roundId, 'mode-over-out')).toEqual({ ok: true, data: {} })

    const modeChanged = listen<{ mode: BonusMode }>(host, 'room:modeChanged')
    expect(await setMode(host, 'mode-over-set', 'increased_gravity')).toEqual({
      ok: true,
      data: { mode: 'increased_gravity' },
    })
    expect(await modeChanged).toEqual({ mode: 'increased_gravity' })
    const restartedNotice = listen<BonusGameRoundData>(host, 'game:restarted')
    const restarted = await restart(host, 'mode-over-restart')
    expect(restarted).toMatchObject({ ok: true, data: { mode: 'increased_gravity' } })
    expect(await restartedNotice).toMatchObject({ mode: 'increased_gravity' })
    expect(await topOut(host, 'mode-over-restarted-topout', restarted.data.roundId, 'mode-over-out-2')).toEqual({ ok: true, data: {} })
    await activeScoreStore?.flush()
    expect(await activeScoreStore?.readAll()).toMatchObject([
      { playerName: 'Host', score: 0, mode: 'classic' },
      { playerName: 'Host', score: 0, mode: 'increased_gravity' },
    ])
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

  it('rejects a sixth room member, isolates the cap by room, and frees a slot after leave', async () => {
    await setup()
    const members = await Promise.all(Array.from({ length: 6 }, () => client()))
    for (let index = 0; index < 5; index += 1) {
      expect(await join(members[index], `cap-join-${index + 1}`, 'capped', `Player ${index + 1}`)).toMatchObject({ ok: true })
    }

    const sixthJoinEvent = expectNoEvent(members[0], 'room:playerJoined', 80)
    expect(await join(members[5], 'cap-join-6', 'capped', 'Player 6'))
      .toMatchObject({ ok: false, error: { code: 'ROOM_FULL' } })
    expect(await sixthJoinEvent).toBe(true)

    expect(await join(members[5], 'cap-other-room', 'uncapped', 'Player 6')).toMatchObject({ ok: true })
    expect(await leave(members[5], 'cap-leave-other-room')).toMatchObject({ ok: true })
    expect(await leave(members[2], 'cap-leave-slot')).toMatchObject({ ok: true })
    expect(await join(members[5], 'cap-retry-after-leave', 'capped', 'Player 6')).toMatchObject({ ok: true })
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

    const hostStarted = listen<BonusGameRoundData>(host, 'game:started')
    const guestStarted = listen<BonusGameRoundData>(guest, 'game:started')
    const started = await start(host, 'start-once')
    expect(started).toEqual({ ok: true, data: { roundId: 'round-3', players: [
      { playerId: 'server-player-1', playerName: 'Host' },
      { playerId: 'server-player-2', playerName: 'Guest' },
    ], mode: 'classic' } })
    expect(await hostStarted).toEqual(started.data)
    expect(await guestStarted).toEqual(started.data)

    const lateJoiner = await client()
    expect(await join(lateJoiner, 'start-late-join', 'lifecycle', 'Late'))
      .toMatchObject({ ok: false, error: { code: 'ROOM_LOCKED' } })

    const repeatedNotification = listen<BonusGameRoundData>(guest, 'game:started', 60).then(() => false).catch(() => true)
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

    const restartedHost = listen<BonusGameRoundData>(host, 'game:restarted')
    const restartedGuest = listen<BonusGameRoundData>(guest, 'game:restarted')
    const restartedLate = listen<BonusGameRoundData>(lateJoiner, 'game:restarted')
    const nextRound = await restart(host, 'restart-host')
    expect(nextRound).toEqual({ ok: true, data: {
      roundId: 'round-5',
      players: [
        { playerId: 'server-player-1', playerName: 'Host' },
        { playerId: 'server-player-2', playerName: 'Guest' },
        { playerId: 'server-player-3', playerName: 'Late' },
      ],
      mode: 'classic',
    } })
    expect(await restartedHost).toEqual(nextRound.data)
    expect(await restartedGuest).toEqual(nextRound.data)
    expect(await restartedLate).toEqual(nextRound.data)
    const repeatedRestart = listen<BonusGameRoundData>(host, 'game:restarted', 60).then(() => false).catch(() => true)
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

  it('validates and relays only newer spectra to peers in the same room', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const zoe = await client()
    await join(alice, 'spectrum-alice-join', 'spectrum-red', 'Alice')
    await join(bob, 'spectrum-bob-join', 'spectrum-red', 'Bob')
    await join(zoe, 'spectrum-zoe-join', 'spectrum-blue', 'Zoe')
    const { data: redRound } = await start(alice, 'spectrum-red-start')
    await start(zoe, 'spectrum-blue-start')

    const bobUpdate = listen(bob, 'spectrum:updated')
    const noSenderEcho = expectNoEvent(alice, 'spectrum:updated')
    const noCrossRoom = expectNoEvent(zoe, 'spectrum:updated')
    const heights = [0, 2, 5, 8, 10, 7, 3, 1, 0, 0]
    expect(await updateSpectrum(alice, 'spectrum-valid-1', redRound.roundId, 1, heights))
      .toEqual({ ok: true, data: {} })
    expect(await bobUpdate).toEqual({
      roundId: redRound.roundId,
      playerId: 'server-player-1',
      playerName: 'Alice',
      sequence: 1,
      heights,
    })
    expect(await noSenderEcho).toBe(true)
    expect(await noCrossRoom).toBe(true)

    const sparseHeights = [...heights]
    delete sparseHeights[4]
    for (const [requestId, badHeights] of [
      ['spectrum-short', heights.slice(1)],
      ['spectrum-fraction', [0, 1, 2, 3, 4, 5, 6, 7, 8, 0.5]],
      ['spectrum-negative', [-1, ...heights.slice(1)]],
      ['spectrum-too-high', [21, ...heights.slice(1)]],
      ['spectrum-hole', sparseHeights],
    ] as const) {
      expect(await updateSpectrum(alice, requestId, redRound.roundId, 2, badHeights))
        .toMatchObject({ ok: false, error: { code: 'INVALID_SPECTRUM' } })
    }
    expect(await updateSpectrum(alice, 'spectrum-invalid-sequence', redRound.roundId, 0, heights))
      .toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })

    const noStaleRelay = expectNoEvent(bob, 'spectrum:updated')
    expect(await updateSpectrum(alice, 'spectrum-duplicate', redRound.roundId, 1, heights))
      .toEqual({ ok: true, data: { ignored: true } })
    expect(await updateSpectrum(alice, 'spectrum-older', redRound.roundId, 0 + 1, heights))
      .toEqual({ ok: true, data: { ignored: true } })
    expect(await noStaleRelay).toBe(true)

    const newerRelay = listen(bob, 'spectrum:updated')
    expect(await updateSpectrum(alice, 'spectrum-valid-2', redRound.roundId, 2, heights))
      .toEqual({ ok: true, data: {} })
    expect((await newerRelay).sequence).toBe(2)
    const noOlderRelay = expectNoEvent(bob, 'spectrum:updated')
    expect(await updateSpectrum(alice, 'spectrum-older', redRound.roundId, 1, heights))
      .toEqual({ ok: true, data: { ignored: true } })
    expect(await noOlderRelay).toBe(true)
    expect(await updateSpectrum(alice, 'spectrum-stale-round', 'stale-round', 3, heights))
      .toMatchObject({ ok: false, error: { code: 'ROUND_MISMATCH' } })
  })

  it('resets spectrum sequence for a new round and rejects updates from eliminated members', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const carol = await client()
    await join(alice, 'spectrum-reset-alice', 'spectrum-reset', 'Alice')
    await join(bob, 'spectrum-reset-bob', 'spectrum-reset', 'Bob')
    await join(carol, 'spectrum-reset-carol', 'spectrum-reset', 'Carol')
    const { data: round } = await start(alice, 'spectrum-reset-start')
    expect(await updateSpectrum(alice, 'spectrum-reset-seq-3', round.roundId, 3, Array(10).fill(0)))
      .toEqual({ ok: true, data: {} })
    expect(await updateSpectrum(alice, 'spectrum-reset-old-seq', round.roundId, 2, Array(10).fill(0)))
      .toEqual({ ok: true, data: { ignored: true } })

    expect(await topOut(carol, 'spectrum-reset-topout', round.roundId, 'spectrum-reset-event'))
      .toEqual({ ok: true, data: {} })
    expect(await updateSpectrum(carol, 'spectrum-eliminated', round.roundId, 1, Array(10).fill(0)))
      .toMatchObject({ ok: false, error: { code: 'PLAYER_NOT_ACTIVE' } })

    const nextRound = await topOut(bob, 'spectrum-reset-bob-out', round.roundId, 'spectrum-reset-bob-event')
    expect(nextRound).toEqual({ ok: true, data: {} })
    const restarted = await restart(alice, 'spectrum-reset-restart')
    if (!restarted.ok) throw new Error('Expected a new round after game over')
    const restartedRelay = listen<{ sequence: number; roundId: string }>(bob, 'spectrum:updated')
    expect(await updateSpectrum(alice, 'spectrum-reset-seq-1', restarted.data.roundId, 1, Array(10).fill(0)))
      .toEqual({ ok: true, data: {} })
    expect(await restartedRelay).toMatchObject({ sequence: 1, roundId: restarted.data.roundId })
  })

  it('routes n minus one penalties to active opponents only and deduplicates clear events', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const carol = await client()
    const zoe = await client()
    await join(alice, 'lines-alice-join', 'lines-red', 'Alice')
    await join(bob, 'lines-bob-join', 'lines-red', 'Bob')
    await join(carol, 'lines-carol-join', 'lines-red', 'Carol')
    await join(zoe, 'lines-zoe-join', 'lines-blue', 'Zoe')
    const { data: redRound } = await start(alice, 'lines-red-start')
    await start(zoe, 'lines-blue-start')
    expect(await topOut(carol, 'lines-carol-topout', redRound.roundId, 'lines-carol-event'))
      .toEqual({ ok: true, data: {} })
    expect(await reportLines(carol, 'lines-eliminated-sender', redRound.roundId, 'eliminated-clear', 2))
      .toMatchObject({ ok: false, error: { code: 'PLAYER_NOT_ACTIVE' } })

    for (const count of [0, 5, 1.5]) {
      expect(await reportLines(alice, `lines-invalid-${count}`, redRound.roundId, `invalid-${count}`, count))
        .toMatchObject({ ok: false, error: { code: 'INVALID_LINE_COUNT' } })
    }
    expect(await reportLines(alice, 'lines-invalid-string', redRound.roundId, 'invalid-string', '2' as unknown as number))
      .toMatchObject({ ok: false, error: { code: 'INVALID_LINE_COUNT' } })
    expect(await reportLines(alice, 'lines-stale-round', 'stale-round', 'stale-event', 2))
      .toMatchObject({ ok: false, error: { code: 'ROUND_MISMATCH' } })
    expect(await reportLines(alice, 'lines-bad-event', redRound.roundId, '', 2))
      .toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })

    const noOneLinePenalty = expectNoEvent(bob, 'penalty:received')
    expect(await reportLines(alice, 'lines-count-1', redRound.roundId, 'clear-one', 1))
      .toEqual({ ok: true, data: { penaltyCount: 0, scoreAwarded: 40, totalScore: 40 } })
    expect(await noOneLinePenalty).toBe(true)

    const noSenderPenalty = expectNoEvent(alice, 'penalty:received')
    const noEliminatedPenalty = expectNoEvent(carol, 'penalty:received')
    const noCrossRoomPenalty = expectNoEvent(zoe, 'penalty:received')
    for (const count of [2, 3, 4]) {
      const expectedCount = count - 1
      const expectedScore = { 2: 100, 3: 300, 4: 1200 }[count]
      const expectedTotal = { 2: 140, 3: 440, 4: 1640 }[count]
      const received = listen<{ roundId: string; fromPlayerId: string; count: number; indestructible: boolean }>(bob, 'penalty:received')
      expect(await reportLines(alice, `lines-count-${count}`, redRound.roundId, `clear-${count}`, count))
        .toEqual({ ok: true, data: { penaltyCount: expectedCount, scoreAwarded: expectedScore, totalScore: expectedTotal } })
      expect(await received).toEqual({
        roundId: redRound.roundId,
        fromPlayerId: 'server-player-1',
        count: expectedCount,
        indestructible: true,
      })
    }
    expect(await noSenderPenalty).toBe(true)
    expect(await noEliminatedPenalty).toBe(true)
    expect(await noCrossRoomPenalty).toBe(true)

    const gameOver = listen<BonusGameOverPayload>(bob, 'game:over')
    expect(await topOut(alice, 'lines-alice-topout', redRound.roundId, 'lines-alice-event'))
      .toEqual({ ok: true, data: {} })
    expect(await gameOver).toMatchObject({ reason: 'last_player', winner: { playerName: 'Bob' } })
    const noDuplicatePenalty = expectNoEvent(bob, 'penalty:received')
    expect(await reportLines(alice, 'lines-duplicate-request', redRound.roundId, 'clear-2', 4))
      .toEqual({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 140 } })
    expect(await noDuplicatePenalty).toBe(true)

    const nextRound = await restart(alice, 'lines-restart')
    if (!nextRound.ok) throw new Error('Expected a new round after game over')
    const newRoundPenalty = listen(bob, 'penalty:received')
    expect(await reportLines(alice, 'lines-new-round-event', nextRound.data.roundId, 'clear-2', 3))
      .toEqual({ ok: true, data: { penaltyCount: 2, scoreAwarded: 300, totalScore: 300 } })
    expect(await newRoundPenalty).toMatchObject({ roundId: nextRound.data.roundId, count: 2 })
    expect(await reportLines(alice, 'lines-old-round-event', redRound.roundId, 'clear-new', 2))
      .toMatchObject({ ok: false, error: { code: 'ROUND_MISMATCH' } })
  })

  it('rejects spectrum and line-clear commands without membership or outside a running round', async () => {
    await setup()
    const absent = await client()
    expect(await updateSpectrum(absent, 'spectrum-absent', 'round-1', 1, Array(10).fill(0)))
      .toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })
    expect(await reportLines(absent, 'lines-absent', 'round-1', 'absent-event', 2))
      .toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })

    const host = await client()
    await join(host, 'spectrum-waiting-join', 'spectrum-waiting', 'Host')
    expect(await updateSpectrum(host, 'spectrum-waiting', 'round-1', 1, Array(10).fill(0)))
      .toMatchObject({ ok: false, error: { code: 'GAME_NOT_RUNNING' } })
    expect(await reportLines(host, 'lines-waiting', 'round-1', 'waiting-event', 2))
      .toMatchObject({ ok: false, error: { code: 'GAME_NOT_RUNNING' } })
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
    expect(await topOut(bob, 'topout-long-event', started.data.roundId, 'e'.repeat(65)))
      .toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })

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
    const otherStarted = listen<BonusGameRoundData>(other, 'game:started', 60).then(() => false).catch(() => true)
    const started = await start(solo, 'isolated-start')
    if (!started.ok) throw new Error('Expected round to start')
    expect(await otherStarted).toBe(true)
    const over = listen<GameOverPayload>(other, 'game:over', 60).then(() => false).catch(() => true)
    solo.disconnect()
    expect(await over).toBe(true)
  })

  it('caps unique command acknowledgements per socket without evicting retry history', async () => {
    await setup(false, undefined, { maxCommandsPerSecond: 20_000 })
    const socket = await client()

    for (let offset = 0; offset < MAX_CACHED_COMMANDS_PER_SOCKET; offset += 256) {
      const batch = Array.from({ length: 256 }, (_, index) => start(socket, `cache-${offset + index}`))
      const responses = await Promise.all(batch)
      expect(responses.every((response) => !response.ok && response.error.code === 'NOT_IN_ROOM')).toBe(true)
    }

    expect(await start(socket, 'cache-0')).toMatchObject({ ok: false, error: { code: 'NOT_IN_ROOM' } })
    expect(await join(socket, 'cache-0', 'other', 'Other'))
      .toMatchObject({ ok: false, error: { code: 'REQUEST_ID_REUSED' } })
    expect(await start(socket, 'cache-overflow'))
      .toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })
  })

  it('caps line-clear event history per player per round while replaying accepted events', async () => {
    await setup(false, undefined, { maxCommandsPerSecond: 20_000 })
    const host = await client()
    const bob = await client()
    await join(host, 'line-cache-join', 'line-cache', 'Host')
    await join(bob, 'line-cache-bob-join', 'line-cache', 'Bob')
    const started = await start(host, 'line-cache-start')
    if (!started.ok) throw new Error('Expected the round to start')

    for (let offset = 0; offset < MAX_LINE_CLEAR_EVENTS_PER_PLAYER_PER_ROUND; offset += 256) {
      const batch = Array.from({ length: 256 }, (_, index) => {
        const eventNumber = offset + index
        return reportLines(host, `line-cache-r-${eventNumber}`, started.data.roundId, `line-cache-e-${eventNumber}`, 1)
      })
      const responses = await Promise.all(batch)
      responses.forEach((response) => {
        expect(response).toMatchObject({
          ok: true,
          data: {
            penaltyCount: 0,
            scoreAwarded: 40,
          },
        })
      })
    }

    expect(await reportLines(host, 'line-cache-replay', started.data.roundId, 'line-cache-e-0', 4))
      .toEqual({ ok: true, data: { penaltyCount: 0, scoreAwarded: 40, totalScore: 40 } })
    expect(await reportLines(host, 'line-cache-overflow', started.data.roundId, 'line-cache-overflow-event', 1))
      .toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })
    expect(await reportLines(bob, 'line-cache-bob-first', started.data.roundId, 'line-cache-bob-event', 1))
      .toEqual({ ok: true, data: { penaltyCount: 0, scoreAwarded: 40, totalScore: 40 } })
  })

  it('broadcasts accepted scores, replays duplicate clear results, persists the full round, and resets score on restart', async () => {
    await setup()
    const host = await client()
    const guest = await client()
    await join(host, 'score-host-join', 'scoring', 'Alice')
    await join(guest, 'score-guest-join', 'scoring', 'Bob')
    const started = await start(host, 'score-start')
    if (!started.ok) throw new Error('Expected the round to start')

    const scoreUpdate = listen<ScoreUpdatedPayload>(guest, 'score:updated')
    const scoreUpdateForSender = listen<ScoreUpdatedPayload>(host, 'score:updated')
    const otherRoom = await client()
    await join(otherRoom, 'other-room-join', 'unrelated-room', 'Carol')
    const noCrossRoomScore = expectNoEvent(otherRoom, 'score:updated')
    expect(await reportLines(host, 'score-clear-first', started.data.roundId, 'score-event-first', 2))
      .toEqual({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 100 } })
    expect(await scoreUpdate).toEqual({
      roundId: started.data.roundId,
      playerId: 'server-player-1',
      playerName: 'Alice',
      scoreAwarded: 100,
      totalScore: 100,
    })
    expect(await scoreUpdateForSender).toEqual({
      roundId: started.data.roundId,
      playerId: 'server-player-1',
      playerName: 'Alice',
      scoreAwarded: 100,
      totalScore: 100,
    })

    const noDuplicateScore = expectNoEvent(guest, 'score:updated')
    const noDuplicatePenalty = expectNoEvent(guest, 'penalty:received')
    expect(await reportLines(host, 'score-clear-retry', started.data.roundId, 'score-event-first', 4))
      .toEqual({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 100 } })
    expect(await noCrossRoomScore).toBe(true)
    expect(await noDuplicateScore).toBe(true)
    expect(await noDuplicatePenalty).toBe(true)
    expect(await reportLines(host, 'score-invalid-count', started.data.roundId, 'score-event-invalid', 5))
      .toMatchObject({ ok: false, error: { code: 'INVALID_LINE_COUNT' } })

    const over = listen<GameOverPayload>(guest, 'game:over')
    host.disconnect()
    expect(await over).toMatchObject({ reason: 'last_player', winner: { playerName: 'Bob' } })
    expect(await activeScoreStore!.readAll()).toEqual([
      expect.objectContaining({ roundId: started.data.roundId, playerId: 'server-player-1', playerName: 'Alice', score: 100, mode: 'classic' }),
      expect.objectContaining({ roundId: started.data.roundId, playerId: 'server-player-2', playerName: 'Bob', score: 0, mode: 'classic' }),
    ])

    const restarted = await restart(guest, 'score-restart')
    if (!restarted.ok) throw new Error('Expected a fresh round after game over')
    expect(await reportLines(guest, 'score-clear-after-restart', restarted.data.roundId, 'score-event-after-restart', 1))
      .toEqual({ ok: true, data: { penaltyCount: 0, scoreAwarded: 40, totalScore: 40 } })
  })

  it('still emits mandatory game-over when score persistence fails', async () => {
    await setup(true)
    const host = await client()
    const guest = await client()
    await join(host, 'score-failure-join', 'score-failure', 'Solo')
    await join(guest, 'score-failure-guest', 'score-failure', 'Guest')
    const started = await start(host, 'score-failure-start')
    if (!started.ok) throw new Error('Expected the round to start')
    const over = listen<GameOverPayload>(guest, 'game:over')
    host.disconnect()
    expect(await over).toMatchObject({ roundId: started.data.roundId, reason: 'last_player', winner: { playerName: 'Guest' } })
    await activeScoreStore!.flush()
  })

  it('emits mandatory game-over without waiting for a score store that never settles', async () => {
    const neverSettlingStore: ScoreStore = {
      recordCompletedRound: vi.fn(() => new Promise<void>(() => {})),
      readAll: async () => [],
      flush: async () => {},
    }
    await setup(false, neverSettlingStore)
    const host = await client()
    const guest = await client()
    await join(host, 'hung-store-host-join', 'hung-store', 'Host')
    await join(guest, 'hung-store-guest-join', 'hung-store', 'Guest')
    const started = await start(host, 'hung-store-start')
    if (!started.ok) throw new Error('Expected the round to start')
    const over = listen<GameOverPayload>(guest, 'game:over')

    host.disconnect()

    expect(await over).toMatchObject({ roundId: started.data.roundId, reason: 'last_player', winner: { playerName: 'Guest' } })
    expect(neverSettlingStore.recordCompletedRound).toHaveBeenCalledOnce()
  })

  it('persists zero and scored results for players eliminated by top-out', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    await join(alice, 'topout-score-alice-join', 'topout-scores', 'Alice')
    await join(bob, 'topout-score-bob-join', 'topout-scores', 'Bob')
    const started = await start(alice, 'topout-score-start')
    if (!started.ok) throw new Error('Expected the round to start')
    await reportLines(alice, 'topout-score-clear', started.data.roundId, 'topout-score-event', 1)
    const over = listen<GameOverPayload>(bob, 'game:over')
    await topOut(alice, 'topout-score-alice', started.data.roundId, 'topout-score-alice-event')
    expect(await over).toEqual({
      roundId: started.data.roundId,
      reason: 'last_player',
      winner: { playerId: 'server-player-2', playerName: 'Bob' },
    })
    expect(await activeScoreStore!.readAll()).toEqual([
      expect.objectContaining({ roundId: started.data.roundId, playerId: 'server-player-1', playerName: 'Alice', score: 40 }),
      expect.objectContaining({ roundId: started.data.roundId, playerId: 'server-player-2', playerName: 'Bob', score: 0 }),
    ])
  })

  it('does not end a Classic round when a solo player reports a line clear', async () => {
    await setup()
    const solo = await client()
    await join(solo, 'classic-solo-score-join', 'classic-solo-score', 'Solo')
    const started = await start(solo, 'classic-solo-score-start')
    if (!started.ok) throw new Error('Expected the Classic round to start')

    const noEarlyGameOver = expectNoEvent(solo, 'game:over')
    expect(await reportLines(solo, 'classic-solo-score-clear', started.data.roundId, 'classic-solo-score-event', 1))
      .toMatchObject({ ok: true, data: { scoreAwarded: 40, totalScore: 40 } })
    expect(await noEarlyGameOver).toBe(true)
  })

  it('keeps solo Score Rush running after a clear and ends it only at top-out', async () => {
    await setup()
    const solo = await client()
    await join(solo, 'rush-solo-join', 'rush-solo', 'Solo')
    expect(await setMode(solo, 'rush-solo-set', 'score_rush')).toEqual({
      ok: true,
      data: { mode: 'score_rush' },
    })
    const started = await start(solo, 'rush-solo-start')
    if (!started.ok) throw new Error('Expected solo Score Rush round to start')

    const noEarlyGameOver = expectNoEvent(solo, 'game:over')
    expect(await reportLines(solo, 'rush-solo-clear', started.data.roundId, 'rush-solo-clear-event', 1))
      .toMatchObject({ ok: true, data: { scoreAwarded: 40, totalScore: 40 } })
    expect(await noEarlyGameOver).toBe(true)

    const over = listen<BonusGameOverPayload>(solo, 'game:over')
    await topOut(solo, 'rush-solo-topout', started.data.roundId, 'rush-solo-topout-event')
    expect(await over).toEqual({ roundId: started.data.roundId, reason: 'solo_top_out', winner: null })
  })

  it('awards a tied Score Rush score to the last eliminated player', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    const carol = await client()
    await join(alice, 'rush-tie-alice-join', 'rush-tie', 'Alice')
    await join(bob, 'rush-tie-bob-join', 'rush-tie', 'Bob')
    await join(carol, 'rush-tie-carol-join', 'rush-tie', 'Carol')
    await setMode(alice, 'rush-tie-set-mode', 'score_rush')
    const started = await start(alice, 'rush-tie-start')
    if (!started.ok) throw new Error('Expected Score Rush round to start')

    await reportLines(alice, 'rush-tie-alice-score', started.data.roundId, 'rush-tie-alice-event', 2)
    await reportLines(bob, 'rush-tie-bob-score', started.data.roundId, 'rush-tie-bob-event', 2)
    const noEarlyGameOver = expectNoEvent(alice, 'game:over')
    await topOut(alice, 'rush-tie-alice-topout', started.data.roundId, 'rush-tie-alice-out-event')
    await topOut(bob, 'rush-tie-bob-topout', started.data.roundId, 'rush-tie-bob-out-event')
    expect(await noEarlyGameOver).toBe(true)

    const over = listen<BonusGameOverPayload>(alice, 'game:over')
    await topOut(carol, 'rush-tie-carol-topout', started.data.roundId, 'rush-tie-carol-out-event')
    expect(await over).toEqual({
      roundId: started.data.roundId,
      reason: 'highest_score',
      winner: { playerId: 'server-player-2', playerName: 'Bob' },
    })
  })

  it('applies Score Rush levels before a clear, ignores duplicate clear scores, and resets on restart', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    await join(alice, 'rush-level-alice-join', 'rush-level', 'Alice')
    await join(bob, 'rush-level-bob-join', 'rush-level', 'Bob')
    expect(await setMode(alice, 'rush-level-set', 'score_rush')).toEqual({
      ok: true,
      data: { mode: 'score_rush' },
    })
    const started = await start(alice, 'rush-level-start')
    if (!started.ok) throw new Error('Expected Score Rush round to start')

    expect(await reportLines(alice, 'rush-level-4-a', started.data.roundId, 'rush-level-e-4-a', 4))
      .toMatchObject({ ok: true, data: { scoreAwarded: 1200, totalScore: 1200 } })
    expect(await reportLines(alice, 'rush-level-4-b', started.data.roundId, 'rush-level-e-4-b', 4))
      .toMatchObject({ ok: true, data: { scoreAwarded: 1200, totalScore: 2400 } })
    expect(await reportLines(alice, 'rush-level-1-a', started.data.roundId, 'rush-level-e-1-a', 1))
      .toMatchObject({ ok: true, data: { scoreAwarded: 40, totalScore: 2440 } })

    const accepted = await reportLines(alice, 'rush-level-crossing', started.data.roundId, 'rush-level-e-crossing', 2)
    expect(accepted).toEqual({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 2540 } })
    const noDuplicateUpdate = expectNoEvent(bob, 'score:updated')
    expect(await reportLines(alice, 'rush-level-crossing-retry', started.data.roundId, 'rush-level-e-crossing', 4))
      .toEqual(accepted)
    expect(await noDuplicateUpdate).toBe(true)
    expect(await reportLines(alice, 'rush-level-after-crossing', started.data.roundId, 'rush-level-e-after-crossing', 1))
      .toMatchObject({ ok: true, data: { scoreAwarded: 80, totalScore: 2620 } })

    const roundOver = listen<BonusGameOverPayload>(bob, 'game:over')
    await topOut(bob, 'rush-level-bob-out', started.data.roundId, 'rush-level-bob-out-event')
    expect(await roundOver).toEqual({
      roundId: started.data.roundId,
      reason: 'highest_score',
      winner: { playerId: 'server-player-1', playerName: 'Alice' },
    })
    const restarted = await restart(alice, 'rush-level-restart')
    if (!restarted.ok) throw new Error('Expected Score Rush restart')
    expect(restarted.data.mode).toBe('score_rush')
    expect(await reportLines(alice, 'rush-level-reset-clear', restarted.data.roundId, 'rush-level-reset-event', 1))
      .toEqual({ ok: true, data: { penaltyCount: 0, scoreAwarded: 40, totalScore: 40 } })
  })

  it('keeps a Score Rush round running while its only active player is behind, then ends after an accepted clear', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    await join(alice, 'rush-chase-alice-join', 'rush-chase', 'Alice')
    await join(bob, 'rush-chase-bob-join', 'rush-chase', 'Bob')
    await setMode(alice, 'rush-chase-set', 'score_rush')
    const started = await start(alice, 'rush-chase-start')
    if (!started.ok) throw new Error('Expected Score Rush round to start')
    await reportLines(bob, 'rush-chase-bob-score', started.data.roundId, 'rush-chase-bob-score-event', 2)

    const noEarlyGameOver = expectNoEvent(alice, 'game:over')
    await topOut(bob, 'rush-chase-bob-out', started.data.roundId, 'rush-chase-bob-out-event')
    expect(await noEarlyGameOver).toBe(true)

    const eventOrder: string[] = []
    const scoreUpdated = listen<ScoreUpdatedPayload>(alice, 'score:updated').then((event) => {
      eventOrder.push('score:updated')
      return event
    })
    const gameOver = listen<BonusGameOverPayload>(alice, 'game:over').then((event) => {
      eventOrder.push('game:over')
      return event
    })
    expect(await reportLines(alice, 'rush-chase-alice-score', started.data.roundId, 'rush-chase-alice-score-event', 2))
      .toEqual({ ok: true, data: { penaltyCount: 1, scoreAwarded: 100, totalScore: 100 } })
    expect(await scoreUpdated).toMatchObject({ totalScore: 100 })
    expect(await gameOver).toEqual({
      roundId: started.data.roundId,
      reason: 'highest_score',
      winner: { playerId: 'server-player-1', playerName: 'Alice' },
    })
    expect(eventOrder).toEqual(['score:updated', 'game:over'])
  })

  it('lets the highest-scoring topped-out player win, but a departing high scorer forfeits', async () => {
    await setup()
    const alice = await client()
    const bob = await client()
    await join(alice, 'rush-topout-alice-join', 'rush-topout', 'Alice')
    await join(bob, 'rush-topout-bob-join', 'rush-topout', 'Bob')
    await setMode(alice, 'rush-topout-set', 'score_rush')
    const started = await start(alice, 'rush-topout-start')
    if (!started.ok) throw new Error('Expected Score Rush round to start')
    await reportLines(bob, 'rush-topout-bob-score', started.data.roundId, 'rush-topout-bob-score-event', 2)
    await reportLines(alice, 'rush-topout-alice-score', started.data.roundId, 'rush-topout-alice-score-event', 1)

    const gameOver = listen<BonusGameOverPayload>(alice, 'game:over')
    await topOut(bob, 'rush-topout-bob-out', started.data.roundId, 'rush-topout-bob-out-event')
    await topOut(alice, 'rush-topout-alice-out', started.data.roundId, 'rush-topout-alice-out-event')
    expect(await gameOver).toEqual({
      roundId: started.data.roundId,
      reason: 'highest_score',
      winner: { playerId: 'server-player-2', playerName: 'Bob' },
    })

    const carol = await client()
    const dave = await client()
    await join(carol, 'rush-forfeit-carol-join', 'rush-forfeit', 'Carol')
    await join(dave, 'rush-forfeit-dave-join', 'rush-forfeit', 'Dave')
    await setMode(carol, 'rush-forfeit-set', 'score_rush')
    const forfeitRound = await start(carol, 'rush-forfeit-start')
    if (!forfeitRound.ok) throw new Error('Expected Score Rush round to start')
    await reportLines(dave, 'rush-forfeit-dave-score', forfeitRound.data.roundId, 'rush-forfeit-dave-score-event', 4)
    const forfeitedWinner = listen<BonusGameOverPayload>(carol, 'game:over')
    await leave(dave, 'rush-forfeit-dave-leave')
    expect(await forfeitedWinner).toEqual({
      roundId: forfeitRound.data.roundId,
      reason: 'highest_score',
      winner: { playerId: 'server-player-3', playerName: 'Carol' },
    })

    const erin = await client()
    const frank = await client()
    await join(erin, 'rush-disconnect-erin-join', 'rush-disconnect', 'Erin')
    await join(frank, 'rush-disconnect-frank-join', 'rush-disconnect', 'Frank')
    await setMode(erin, 'rush-disconnect-set', 'score_rush')
    const disconnectRound = await start(erin, 'rush-disconnect-start')
    if (!disconnectRound.ok) throw new Error('Expected Score Rush round to start')
    await reportLines(frank, 'rush-disconnect-frank-score', disconnectRound.data.roundId, 'rush-disconnect-frank-score-event', 4)
    const disconnectWinner = listen<BonusGameOverPayload>(erin, 'game:over')
    frank.disconnect()
    expect(await disconnectWinner).toEqual({
      roundId: disconnectRound.data.roundId,
      reason: 'highest_score',
      winner: { playerId: 'server-player-5', playerName: 'Erin' },
    })
  })

  it('limits commands per socket, including piece requests, without rate-limiting another socket', async () => {
    await setup(false, undefined, { maxCommandsPerSecond: 2 })
    const first = await client('198.51.100.10')
    await join(first, 'rate-first-join', 'rate-first', 'First')
    const started = await start(first, 'rate-first-start')
    expect(started).toMatchObject({ ok: true })
    expect(await requestPieces(first, {
      roundId: started.ok ? started.data.roundId : '',
      fromIndex: 0,
      count: 1,
    })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: 'Command rate limit exceeded' } })
    await new Promise<void>((resolve) => setTimeout(resolve, 1010))
    expect(await requestPieces(first, {
      roundId: started.ok ? started.data.roundId : '',
      fromIndex: 0,
      count: 1,
    })).toMatchObject({ ok: true })

    const second = await client('198.51.100.11')
    await join(second, 'rate-second-join', 'rate-second', 'Second')
    expect(await start(second, 'rate-second-start')).toMatchObject({ ok: true })
  })

  it('limits connections by trusted client address and releases a slot on disconnect', async () => {
    await setup(false, undefined, { maxConnectionsPerAddress: 2 })
    const first = await client('198.51.100.20', '192.0.2.10')
    const second = await client('198.51.100.20', '192.0.2.11')
    const rejected = await client('198.51.100.20', '192.0.2.12')
    if (rejected.connected) {
      await new Promise<void>((resolve) => rejected.once('disconnect', () => resolve()))
    }
    expect(rejected.connected).toBe(false)

    const otherAddress = await client('198.51.100.21')
    expect(otherAddress.connected).toBe(true)
    first.disconnect()
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    const replacement = await client('198.51.100.20')
    expect(replacement.connected).toBe(true)
    expect(second.connected).toBe(true)
  })

  it('limits total rooms, allows joining an existing room at capacity, and frees a room when empty', async () => {
    await setup(false, undefined, { maxRooms: 1 })
    const first = await client('198.51.100.30')
    const second = await client('198.51.100.31')
    const third = await client('198.51.100.32')
    expect(await join(first, 'rooms-first-join', 'only-room', 'First')).toMatchObject({ ok: true })
    expect(await join(second, 'rooms-existing-join', 'only-room', 'Second')).toMatchObject({ ok: true })
    expect(await join(third, 'rooms-full-join', 'another-room', 'Third')).toMatchObject({
      ok: false,
      error: { code: 'BAD_REQUEST', message: 'Server room capacity reached' },
    })

    await leave(first, 'rooms-first-leave')
    await leave(second, 'rooms-second-leave')
    expect(await join(third, 'rooms-after-empty', 'another-room', 'Third')).toMatchObject({ ok: true })
  })
})
