import { afterEach, describe, expect, it } from 'vitest'
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client'
import type { Ack, ClientToServerEvents, RoomJoinData, RoomLeaveData, ServerToClientEvents } from '@red-tetris/shared'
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
    currentServer = createGameServer(() => `server-player-${++id}`)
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
})
