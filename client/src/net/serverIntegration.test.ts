// @vitest-environment node
// The real client (socket room, store, reducers, game controller) against the real
// game server, running in this process. Each test is one contract fixture from
// docs/protocol.md section 7. Nothing here is mocked: commands, acknowledgements and
// notifications go over real Socket.IO connections.
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BonusMode, PieceType } from '@red-tetris/shared'
import { io } from 'socket.io-client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGameServer } from '../../../server/src/index.js'
import { createGameController, type GameController } from '../game/controller'
import type { RoomConnection } from '../game/roomCommands'
import { SERVER_FILE_EXTENSIONS, validatePlayerName } from '../routing/validateRoute'
import { selectIsHost } from '../store/selectors'
import { ZERO_SPECTRUM } from '../store/session'
import { makeStore, type AppStore } from '../store/store'
import type { RoomSocket } from './commands'
import { fetchLeaderboard, leaderboardUrl } from './leaderboard'
import { createSocketRoom } from './socketRoom'

const WAIT = { timeout: 3_000, interval: 10 }
// Long enough for a notification that should not come to have arrived if it were sent.
const QUIET_MS = 150

// Spawned O pieces cover columns 4-5; these moves put one at columns 0-1, 2-3, ... 8-9.
const O_ROW_MOVES = [-4, -2, 0, 2, 4] as const

type Client = {
  readonly name: string
  readonly store: AppStore
  readonly connection: RoomConnection
  readonly errors: unknown[]
  controller: GameController | null
}

type Server = ReturnType<typeof createGameServer>

const running: Server[] = []
const clients: Client[] = []

afterEach(async () => {
  for (const client of clients.splice(0)) {
    client.controller?.stop()
    client.connection.dispose()
  }
  for (const server of running.splice(0)) {
    await new Promise<void>((resolve) => {
      server.io.close(() => resolve())
    })
  }
})

// Starts a real server on a free port. `pieces` is the order the server picks types in.
const startServer = async (pieces: readonly PieceType[]): Promise<string> => {
  let next = 0
  const pickPieceType = () => pieces[next++ % pieces.length]
  const server = createGameServer(undefined, undefined, pickPieceType)
  running.push(server)
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve))
  const { port } = server.httpServer.address() as AddressInfo
  return `http://127.0.0.1:${port}`
}

// Same options as openGameSocket, pointed at the test server.
const openSocketAt = (url: string) => (): RoomSocket =>
  io(url, { reconnection: false, forceNew: true, transports: ['websocket'] })

const joinRoom = (url: string, room: string, name: string): Client => {
  const store = makeStore()
  const connection = createSocketRoom(openSocketAt(url))(store, { room, playerName: name })
  const client: Client = { name, store, connection, errors: [], controller: null }
  clients.push(client)
  connection.join()
  return client
}

const joined = async (client: Client) => {
  await vi.waitFor(() => expect(client.store.getState().session.phase).toBe('waiting'), WAIT)
  return client
}

const play = (client: Client) => client.store.getState().play
const session = (client: Client) => client.store.getState().session
const seenBy = (viewer: Client, other: Client) =>
  session(viewer).players.find((player) => player.playerName === other.name)

// What useGameLoop does when a round starts, without its timer: one controller per round.
const startPlaying = async (client: Client) => {
  await vi.waitFor(() => expect(session(client).phase).toBe('running'), WAIT)
  client.controller?.stop()
  const controller = createGameController(client.store, client.connection.pieceSource, (error) =>
    client.errors.push(error),
  )
  client.controller = controller
  controller.start()
  await vi.waitFor(() => expect(play(client).piece).not.toBeNull(), WAIT)
  return controller
}

const press = (client: Client, key: string) => {
  if (client.controller === null) throw new Error(`${client.name} is not playing`)
  client.controller.handleKey(key, false)
}

const pieceReady = (client: Client) =>
  vi.waitFor(() => expect(play(client).piece !== null || play(client).toppedOut).toBe(true), WAIT)

// Moves the falling piece by `shift` columns, then hard-drops it.
const dropAt = async (client: Client, shift: number) => {
  await pieceReady(client)
  const key = shift < 0 ? 'ArrowLeft' : 'ArrowRight'
  for (let step = 0; step < Math.abs(shift); step++) press(client, key)
  press(client, ' ')
}

// Five O pieces side by side fill the two bottom rows: a 2-line clear.
const clearTwoLines = async (client: Client) => {
  for (const shift of O_ROW_MOVES) await dropAt(client, shift)
  await vi.waitFor(
    () => expect(play(client).board[19].every((cell) => cell === 'empty')).toBe(true),
    WAIT,
  )
}

const dropUntilToppedOut = async (client: Client) => {
  for (let drops = 0; drops < 40 && !play(client).toppedOut; drops++) {
    await pieceReady(client)
    if (!play(client).toppedOut) press(client, ' ')
  }
  expect(play(client).toppedOut).toBe(true)
}

const quiet = () => new Promise((resolve) => setTimeout(resolve, QUIET_MS))

const expectNoClientErrors = (...players: Client[]) => {
  for (const client of players) {
    expect(client.errors).toEqual([])
    expect(session(client).lastError).toBeNull()
  }
}

describe('client against the real server (protocol section 7)', () => {
  it('1. solo: join as host, start, request index 0, top out, game over with no winner', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'solo', 'Alice'))
    expect(selectIsHost(alice.store.getState())).toBe(true)

    alice.connection.commands.start()
    await startPlaying(alice)
    expect(play(alice).nextRequestIndex).toBeGreaterThan(0)

    await dropUntilToppedOut(alice)
    await vi.waitFor(() => expect(session(alice).phase).toBe('over'), WAIT)
    expect(session(alice).winner).toBeNull()
    expect(session(alice).gameOverReason).toBe('solo_top_out')
    expectNoClientErrors(alice)
  })

  it('2. same pieces for every player, whenever and however they ask', async () => {
    const url = await startServer(['O', 'I', 'T', 'S', 'Z', 'J', 'L'])
    const alice = await joined(joinRoom(url, 'duo', 'Alice'))
    const bob = await joined(joinRoom(url, 'duo', 'Bob'))
    alice.connection.commands.start()
    await startPlaying(alice)
    await startPlaying(bob)

    const roundId = play(alice).roundId
    expect(roundId).not.toBeNull()
    expect(play(bob).roundId).toBe(roundId)

    const first = await alice.connection.pieceSource({ roundId: roundId!, fromIndex: 0, count: 2 })
    const later = await bob.connection.pieceSource({ roundId: roundId!, fromIndex: 0, count: 2 })
    expect(later).toEqual(first)
    expect(first.pieces.map(({ type, origin, rotation }) => ({ type, origin, rotation }))).toEqual([
      { type: 'O', origin: { x: 3, y: 0 }, rotation: 0 },
      { type: 'I', origin: { x: 3, y: 0 }, rotation: 0 },
    ])
    const single = await bob.connection.pieceSource({ roundId: roundId!, fromIndex: 1, count: 1 })
    expect(single.pieces).toEqual([first.pieces[1]])

    // What each player's game actually holds: the same falling piece and queue.
    const sequence = (client: Client) => [
      play(client).piece?.type,
      ...play(client).buffer.map((piece) => piece.type),
    ]
    expect(sequence(bob)).toEqual(sequence(alice))
    expectNoClientErrors(alice, bob)
  })

  it('3. a 2-line clear sends one penalty row to the opponent and none to the clearer', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'duo', 'Alice'))
    const bob = await joined(joinRoom(url, 'duo', 'Bob'))
    alice.connection.commands.start()
    await startPlaying(alice)
    await startPlaying(bob)

    // A spectrum goes out after every lock, and Bob sees Alice's columns rise.
    await dropAt(alice, O_ROW_MOVES[0])
    await vi.waitFor(
      () => expect(seenBy(bob, alice)?.spectrum).toEqual([2, 2, 0, 0, 0, 0, 0, 0, 0, 0]),
      WAIT,
    )

    for (const shift of O_ROW_MOVES.slice(1)) await dropAt(alice, shift)
    await vi.waitFor(() => expect(play(bob).pendingPenalty).toBe(1), WAIT)
    await vi.waitFor(() => expect(seenBy(bob, alice)?.spectrum).toEqual(ZERO_SPECTRUM), WAIT)
    await quiet()
    expect(play(alice).pendingPenalty).toBe(0)

    // The row arrives at Bob's next spawn, at the bottom, and cannot be cleared.
    await dropAt(bob, 0)
    await vi.waitFor(
      () => expect(play(bob).board[19].every((cell) => cell === 'penalty')).toBe(true),
      WAIT,
    )
    expect(
      play(alice)
        .board.flat()
        .every((cell) => cell === 'empty' || cell === 'O'),
    ).toBe(true)
    expectNoClientErrors(alice, bob)
  })

  it('4. the host leaves mid-round: the next player becomes host and the round goes on', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'trio', 'Alice'))
    const bob = await joined(joinRoom(url, 'trio', 'Bob'))
    const carol = await joined(joinRoom(url, 'trio', 'Carol'))
    alice.connection.commands.start()
    await startPlaying(bob)
    await startPlaying(carol)

    alice.connection.dispose()
    for (const viewer of [bob, carol]) {
      await vi.waitFor(() => expect(seenBy(viewer, alice)).toBeUndefined(), WAIT)
      expect(seenBy(viewer, bob)?.host).toBe(true)
      expect(session(viewer).phase).toBe('running')
    }
    expect(selectIsHost(bob.store.getState())).toBe(true)

    // Bob's game still runs after the change.
    await dropAt(bob, 0)
    await vi.waitFor(() => expect(play(bob).board[19][4]).toBe('O'), WAIT)
    expectNoClientErrors(bob, carol)
  })

  it('5. a late join is refused with ROOM_LOCKED, and another room still accepts the player', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'red', 'Alice'))
    alice.connection.commands.start()
    await startPlaying(alice)

    const late = joinRoom(url, 'red', 'Charlie')
    await vi.waitFor(() => expect(session(late).phase).toBe('locked'), WAIT)
    expect(session(late).lastError?.code).toBe('ROOM_LOCKED')

    const elsewhere = await joined(joinRoom(url, 'blue', 'Charlie'))
    expect(selectIsHost(elsewhere.store.getState())).toBe(true)
    expectNoClientErrors(alice)
  })

  it('6. rooms are isolated, and spectrums and penalties never go back to the sender', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'red', 'Alice'))
    const bob = await joined(joinRoom(url, 'red', 'Bob'))
    const carol = await joined(joinRoom(url, 'blue', 'Carol'))
    const dave = await joined(joinRoom(url, 'blue', 'Dave'))
    alice.connection.commands.start()
    carol.connection.commands.start()
    for (const client of [alice, bob, carol, dave]) await startPlaying(client)

    await dropAt(alice, O_ROW_MOVES[0])
    await vi.waitFor(() => expect(seenBy(bob, alice)?.spectrum[0]).toBe(2), WAIT)
    for (const shift of O_ROW_MOVES.slice(1)) await dropAt(alice, shift)
    await vi.waitFor(() => expect(play(bob).pendingPenalty).toBe(1), WAIT)
    await quiet()

    for (const outsider of [carol, dave]) {
      expect(seenBy(outsider, alice)).toBeUndefined()
      expect(play(outsider).pendingPenalty).toBe(0)
      expect(
        session(outsider).players.every((player) => player.spectrum.every((h) => h === 0)),
      ).toBe(true)
    }
    // Alice's own entry never gets her spectrum echoed back.
    expect(seenBy(alice, alice)?.spectrum).toEqual(ZERO_SPECTRUM)
    expect(play(alice).pendingPenalty).toBe(0)
    expectNoClientErrors(alice, bob, carol, dave)
  })

  it('7. a refresh mid-round eliminates the player; the new tab joins after the round, not during the next', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'duo', 'Alice'))
    const bob = await joined(joinRoom(url, 'duo', 'Bob'))
    alice.connection.commands.start()
    await startPlaying(alice)
    await startPlaying(bob)

    alice.connection.dispose()
    await vi.waitFor(() => expect(session(bob).phase).toBe('over'), WAIT)
    expect(session(bob).winner?.playerName).toBe('Bob')
    expect(session(bob).gameOverReason).toBe('last_player')
    expect(seenBy(bob, alice)).toBeUndefined()

    // The refreshed tab is a new player; the room is over, so it may join.
    const aliceAgain = joinRoom(url, 'duo', 'Alice')
    await vi.waitFor(() => expect(session(aliceAgain).phase).toBe('over'), WAIT)
    expect(session(aliceAgain).gameOverReason).toBeNull()

    // Once a new round runs, the room is locked again.
    bob.connection.commands.restart()
    await startPlaying(bob)
    await startPlaying(aliceAgain)
    const tooLate = joinRoom(url, 'duo', 'Alice')
    await vi.waitFor(() => expect(session(tooLate).phase).toBe('locked'), WAIT)
    expectNoClientErrors(bob, aliceAgain)
  })

  it('8. no penalty reaches a player who has topped out', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'trio', 'Alice'))
    const bob = await joined(joinRoom(url, 'trio', 'Bob'))
    const carol = await joined(joinRoom(url, 'trio', 'Carol'))
    alice.connection.commands.start()
    for (const client of [alice, bob, carol]) await startPlaying(client)

    await dropUntilToppedOut(alice)
    await vi.waitFor(() => expect(seenBy(bob, alice)?.active).toBe(false), WAIT)
    const aliceBoard = play(alice).board

    await clearTwoLines(bob)
    await vi.waitFor(() => expect(play(carol).pendingPenalty).toBe(1), WAIT)
    await quiet()
    expect(play(alice).pendingPenalty).toBe(0)
    expect(play(alice).board).toBe(aliceBoard)
    expect(session(alice).phase).toBe('running')
    expectNoClientErrors(alice, bob, carol)
  })
})

// Issue #37: the client refuses exactly the player names whose address the server
// would answer with 404, so a name the client accepts always loads the app.
describe('scores from the real server (bonus A2)', () => {
  const scoreSeenBy = (viewer: Client, other: Client) => seenBy(viewer, other)?.score

  it('every player sees the same totals, kept at game over and reset by a restart', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'scores', 'Alice'))
    const bob = await joined(joinRoom(url, 'scores', 'Bob'))
    alice.connection.commands.start()
    await startPlaying(alice)
    await startPlaying(bob)

    // A 2-line clear is worth 300; the second one brings Alice to 600.
    await clearTwoLines(alice)
    await vi.waitFor(() => expect(scoreSeenBy(bob, alice)).toBe(300), WAIT)
    expect(scoreSeenBy(alice, alice)).toBe(300)
    await clearTwoLines(alice)
    await vi.waitFor(() => expect(scoreSeenBy(bob, alice)).toBe(600), WAIT)
    await vi.waitFor(() => expect(scoreSeenBy(alice, alice)).toBe(600), WAIT)
    expect([scoreSeenBy(alice, bob), scoreSeenBy(bob, bob)]).toEqual([0, 0])

    // Alice tops out, so Bob wins with fewer points; both keep the final totals.
    await dropUntilToppedOut(alice)
    await vi.waitFor(() => expect(session(bob).phase).toBe('over'), WAIT)
    await vi.waitFor(() => expect(session(alice).phase).toBe('over'), WAIT)
    expect(session(bob).winner?.playerName).toBe('Bob')
    expect([scoreSeenBy(alice, alice), scoreSeenBy(bob, alice)]).toEqual([600, 600])

    alice.connection.commands.restart()
    await vi.waitFor(() => expect(session(bob).phase).toBe('running'), WAIT)
    await vi.waitFor(() => expect(session(alice).phase).toBe('running'), WAIT)
    expect([scoreSeenBy(alice, alice), scoreSeenBy(bob, alice)]).toEqual([0, 0])
    expectNoClientErrors(alice, bob)
  })
})

describe('player names and the file paths of the server', () => {
  // Written out here, not taken from the client's list, so a missing or extra entry
  // on either side fails: the extensions the server serves today, then common ones
  // it might add later.
  const PROBED_EXTENSIONS = [
    '.css',
    '.gif',
    '.html',
    '.ico',
    '.jpeg',
    '.jpg',
    '.js',
    '.json',
    '.map',
    '.png',
    '.svg',
    '.webp',
    '.woff',
    '.woff2',
    '.txt',
    '.xml',
    '.ttf',
    '.otf',
    '.eot',
    '.avif',
    '.bmp',
    '.mp3',
    '.mp4',
    '.webm',
    '.wasm',
    '.pdf',
    '.zip',
    '.mjs',
    '.cjs',
    '.ts',
    '.tsx',
    '.jsx',
    '.webmanifest',
  ]

  let buildDirectory: string | null = null

  afterEach(async () => {
    if (buildDirectory !== null) await rm(buildDirectory, { recursive: true, force: true })
    buildDirectory = null
  })

  // A real server with a minimal client build, so app paths return its index.html.
  const startServerWithBuild = async (): Promise<string> => {
    buildDirectory = await mkdtemp(join(tmpdir(), 'red-tetris-build-'))
    await writeFile(join(buildDirectory, 'index.html'), '<!doctype html><title>app</title>')
    const server = createGameServer(undefined, undefined, undefined, buildDirectory)
    running.push(server)
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve))
    const { port } = server.httpServer.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  it.each(PROBED_EXTENSIONS)(
    'a name ending in %s: the client refuses it exactly when the server answers 404',
    async (extension) => {
      const url = await startServerWithBuild()
      for (const name of [`bob${extension}`, `bob${extension.toUpperCase()}`]) {
        const response = await fetch(`${url}/red/${encodeURIComponent(name)}`)
        const clientAccepts = validatePlayerName(name).ok
        expect({ name, status: response.status }).toEqual({
          name,
          status: clientAccepts ? 200 : 404,
        })
      }
    },
  )

  it('probes every extension the client refuses', () => {
    expect(PROBED_EXTENSIONS).toEqual(expect.arrayContaining([...SERVER_FILE_EXTENSIONS]))
  })

  it('serves the app for a room name with a file extension', async () => {
    const url = await startServerWithBuild()
    const response = await fetch(`${url}/red.png/bob`)
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('<title>app</title>')
  })
})

describe('the files index.html links to, served by the real server', () => {
  const CLIENT_ROOT = fileURLToPath(new URL('../../', import.meta.url))

  // The server sends X-Content-Type-Options: nosniff, so a browser trusts this header
  // alone: a manifest sent as application/octet-stream would be ignored.
  const EXPECTED_CONTENT_TYPE: Readonly<Record<string, RegExp>> = {
    '.ico': /^image\/x-icon$/,
    '.png': /^image\/png$/,
    '.json': /^application\/(manifest\+)?json(;|$)/,
  }

  let buildDirectory: string | null = null

  afterEach(async () => {
    if (buildDirectory !== null) await rm(buildDirectory, { recursive: true, force: true })
    buildDirectory = null
  })

  // A real server over a build made of the real index.html and public/ files,
  // which Vite copies into the build unchanged.
  const startServerWithPublicFiles = async (): Promise<string> => {
    buildDirectory = await mkdtemp(join(tmpdir(), 'red-tetris-public-'))
    await cp(join(CLIENT_ROOT, 'public'), buildDirectory, { recursive: true })
    await cp(join(CLIENT_ROOT, 'index.html'), join(buildDirectory, 'index.html'))
    const server = createGameServer(undefined, undefined, undefined, buildDirectory)
    running.push(server)
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve))
    const { port } = server.httpServer.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  const linkedFiles = async (): Promise<string[]> => {
    const html = await readFile(join(CLIENT_ROOT, 'index.html'), 'utf8')
    return [...html.matchAll(/<link [^>]*href="([^"]+)"/g)].map((match) => match[1])
  }

  const expectServedAs = async (url: string, path: string) => {
    const response = await fetch(`${url}${path}`)
    const extension = path.slice(path.lastIndexOf('.'))
    expect({ path, status: response.status }).toEqual({ path, status: 200 })
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(EXPECTED_CONTENT_TYPE[extension], `no expected type for ${path}`).toBeDefined()
    expect(response.headers.get('content-type'), path).toMatch(EXPECTED_CONTENT_TYPE[extension])
  }

  it('serves every file index.html links to with a content type browsers accept', async () => {
    const url = await startServerWithPublicFiles()
    const files = await linkedFiles()
    expect(files).toContain('/manifest.json')
    for (const path of files) await expectServedAs(url, path)
  })

  it('serves the manifest as JSON naming the app, and every icon it lists', async () => {
    const url = await startServerWithPublicFiles()
    const response = await fetch(`${url}/manifest.json`)
    const manifest = (await response.json()) as { name: string; icons: { src: string }[] }
    expect(manifest.name).toBe('Red Tetris')
    expect(manifest.icons.length).toBeGreaterThan(0)
    for (const icon of manifest.icons) await expectServedAs(url, icon.src)
  })
})

describe('leaderboard from the real server (bonus A3)', () => {
  const leaderboardAt = (url: string, mode: BonusMode = 'classic') =>
    fetchLeaderboard(mode, new AbortController().signal, `${url}${leaderboardUrl(mode)}`)

  it('is empty before any round, then lists a round as soon as it ends', async () => {
    const url = await startServer(['O'])
    await expect(leaderboardAt(url)).resolves.toEqual([])

    const alice = await joined(joinRoom(url, 'solo', 'Alice'))
    alice.connection.commands.start()
    await startPlaying(alice)
    await clearTwoLines(alice)
    await dropUntilToppedOut(alice)
    await vi.waitFor(() => expect(session(alice).phase).toBe('over'), WAIT)

    await expect(leaderboardAt(url)).resolves.toEqual([
      { playerName: 'Alice', score: 300, completedAt: expect.any(String), mode: 'classic' },
    ])
    await expect(leaderboardAt(url, 'increased_gravity')).resolves.toEqual([])
  })
})

describe('room modes from the real server (bonus A4)', () => {
  const FAST = 'increased_gravity'
  const expectMode = (client: Client, mode: string) =>
    vi.waitFor(() => expect(session(client).mode).toBe(mode), WAIT)

  it('reaches everyone, including a late join, and stays through a restart', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'duo', 'Alice'))
    const bob = await joined(joinRoom(url, 'duo', 'Bob'))
    expect(session(alice).mode).toBe('classic')

    alice.connection.commands.setMode(FAST)
    await expectMode(alice, FAST)
    await expectMode(bob, FAST)
    const carol = await joined(joinRoom(url, 'duo', 'Carol'))
    expect(session(carol).mode).toBe(FAST)
    const other = await joined(joinRoom(url, 'elsewhere', 'Dan'))
    expect(session(other).mode).toBe('classic')

    alice.connection.commands.start()
    for (const client of [alice, bob, carol]) await startPlaying(client)
    await dropUntilToppedOut(alice)
    await dropUntilToppedOut(bob)
    await vi.waitFor(() => expect(session(alice).phase).toBe('over'), WAIT)
    const firstRound = session(alice).roundId

    alice.connection.commands.restart()
    await vi.waitFor(() => expect(session(bob).roundId).not.toBe(firstRound), WAIT)
    expect(session(bob).phase).toBe('running')
    expect(session(bob).mode).toBe(FAST)
    expectNoClientErrors(alice, bob, carol, other)
  })

  it('refuses a change from another player or during a round', async () => {
    const url = await startServer(['O'])
    const alice = await joined(joinRoom(url, 'duo', 'Alice'))
    const bob = await joined(joinRoom(url, 'duo', 'Bob'))

    bob.connection.commands.setMode(FAST)
    await vi.waitFor(() => expect(session(bob).lastError?.code).toBe('HOST_ONLY'), WAIT)

    alice.connection.commands.start()
    await startPlaying(alice)
    alice.connection.commands.setMode(FAST)
    await vi.waitFor(
      () => expect(session(alice).lastError?.code).toBe('GAME_ALREADY_RUNNING'),
      WAIT,
    )
    expect(session(alice).mode).toBe('classic')
    expect(session(bob).mode).toBe('classic')
  })
})
