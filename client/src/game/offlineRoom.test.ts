import { describe, expect, it } from 'vitest'
import { hardDropped, piecesReceived, spawnNext } from '../store/actions'
import { makeStore } from '../store/store'
import { createOfflineRoom, OFFLINE_PLAYER_ID } from './offlineRoom'
import { createLocalPieceSource } from './pieceSource'

const connectOffline = createOfflineRoom(createLocalPieceSource())

const route = { room: 'solo', playerName: 'Alice' }

const joinedRoom = () => {
  const store = makeStore()
  const room = connectOffline(store, route)
  room.join()
  return { store, room }
}

// Fills the board until the next piece cannot spawn.
const topOut = (store: ReturnType<typeof makeStore>) => {
  const roundId = store.getState().play.roundId!
  const pieces = Array.from({ length: 12 }, (_, index) => ({
    roundId,
    index,
    type: 'O' as const,
    origin: { x: 3, y: 0 },
    rotation: 0 as const,
  }))
  store.dispatch(piecesReceived({ pieces }))
  // Ten O pieces fill both centre columns; the eleventh cannot enter.
  for (let attempt = 0; attempt < pieces.length; attempt += 1) {
    if (store.getState().play.toppedOut) return
    store.dispatch(spawnNext())
    store.dispatch(hardDropped())
  }
  throw new Error('Board never topped out')
}

describe('createOfflineRoom', () => {
  it('joins as the only player and host, in the waiting phase', () => {
    const { store } = joinedRoom()
    const { session } = store.getState()
    expect(session.phase).toBe('waiting')
    expect(session.room).toBe('solo')
    expect(session.playerId).toBe(OFFLINE_PLAYER_ID)
    expect(session.players).toEqual([
      expect.objectContaining({ playerId: OFFLINE_PLAYER_ID, playerName: 'Alice', host: true }),
    ])
  })

  it('starts a local round with this player active', () => {
    const { store, room } = joinedRoom()
    room.commands.start()
    const { session, play } = store.getState()
    expect(session.phase).toBe('running')
    expect(session.roundId).toBe('local-1')
    expect(play.roundId).toBe('local-1')
    expect(session.players[0].active).toBe(true)
  })

  it('changes the mode at once and plays the round in it', () => {
    const { store, room } = joinedRoom()
    room.commands.setMode('increased_gravity')
    expect(store.getState().session.mode).toBe('increased_gravity')
    room.commands.start()
    expect(store.getState().session.mode).toBe('increased_gravity')
  })

  it('ends the round with solo_top_out and no winner once the player tops out', () => {
    const { store, room } = joinedRoom()
    room.commands.start()
    topOut(store)
    const { session, play } = store.getState()
    expect(session.phase).toBe('over')
    expect(session.winner).toBeNull()
    expect(session.gameOverReason).toBe('solo_top_out')
    expect(play.roundOver).toBe(true)
  })

  it('restarts with a new round id and a clean board', () => {
    const { store, room } = joinedRoom()
    room.commands.start()
    topOut(store)
    room.commands.restart()
    const { session, play } = store.getState()
    expect(session.phase).toBe('running')
    expect(session.roundId).toBe('local-2')
    expect(play.toppedOut).toBe(false)
    expect(play.board.flat().every((cell) => cell === 'empty')).toBe(true)
  })

  it('changes nothing until join is called', () => {
    const store = makeStore()
    const before = store.getState()
    connectOffline(store, route)
    expect(store.getState()).toBe(before)
  })

  it('keeps no extra watcher when joined twice and disposed once', () => {
    const store = makeStore()
    const room = connectOffline(store, route)
    room.join()
    room.join()
    room.commands.start()
    room.dispose()
    topOut(store)
    expect(store.getState().session.phase).toBe('running')
  })

  it('does nothing on top-out after dispose', () => {
    const { store, room } = joinedRoom()
    room.commands.start()
    room.dispose()
    topOut(store)
    expect(store.getState().session.phase).toBe('running')
  })
})
