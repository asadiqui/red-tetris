import type { PieceDescriptor } from '@red-tetris/shared'
import { describe, expect, it } from 'vitest'
import { boardToRows } from '../test/boardArt'
import {
  gameOver,
  hardDropped,
  joinRequested,
  joinSucceeded,
  penaltyReceived,
  piecesReceived,
  roundStarted,
  spawnNext,
} from './actions'
import { initialPlayState } from './play'
import { initialSessionState } from './session'
import { initialSettingsState } from './settings'
import { makeStore } from './store'

const piece = (index: number, roundId: string): PieceDescriptor => ({
  roundId,
  index,
  type: 'O',
  origin: { x: 3, y: 0 },
  rotation: 0,
})

describe('makeStore', () => {
  it('starts with every slice in its initial state', () => {
    expect(makeStore().getState()).toEqual({
      session: initialSessionState,
      play: initialPlayState,
      settings: initialSettingsState,
    })
  })

  it('runs a solo round through the real store without middleware warnings', () => {
    const store = makeStore()
    store.dispatch(joinRequested({ room: 'solo', playerName: 'Alice' }))
    store.dispatch(
      joinSucceeded({
        room: 'solo',
        player: { playerId: 'me', playerName: 'Alice', host: true, active: true },
        phase: 'waiting',
        roundId: null,
        players: [
          { playerId: 'me', playerName: 'Alice', host: true, active: true, spectrum: null },
        ],
      }),
    )
    store.dispatch(
      roundStarted({ roundId: 'r1', players: [{ playerId: 'me', playerName: 'Alice' }] }),
    )
    store.dispatch(piecesReceived({ pieces: [piece(0, 'r1'), piece(1, 'r1')] }))
    store.dispatch(spawnNext())
    store.dispatch(hardDropped())
    store.dispatch(
      penaltyReceived({ roundId: 'r1', fromPlayerId: 'bob', count: 1, indestructible: true }),
    )
    store.dispatch(spawnNext())

    const { session, play } = store.getState()
    expect(session.phase).toBe('running')
    expect(boardToRows(play.board)).toEqual(['....OO....', '....OO....', 'XXXXXXXXXX'])
    expect(play.piece).toEqual({ type: 'O', rotation: 0, x: 3, y: 0 })

    store.dispatch(gameOver({ roundId: 'r1', reason: 'solo_top_out', winner: null }))
    expect(store.getState().session.phase).toBe('over')
    expect(store.getState().play.roundOver).toBe(true)
  })

  it('resets both slices when a new round starts', () => {
    const store = makeStore()
    store.dispatch(roundStarted({ roundId: 'r1', players: [] }))
    store.dispatch(piecesReceived({ pieces: [piece(0, 'r1')] }))
    store.dispatch(spawnNext())
    store.dispatch(hardDropped())
    store.dispatch(roundStarted({ roundId: 'r2', players: [] }))
    const { play, session } = store.getState()
    expect(play.roundId).toBe('r2')
    expect(boardToRows(play.board)).toEqual([])
    expect(play.buffer).toEqual([])
    expect(play.nextRequestIndex).toBe(0)
    expect(session.roundId).toBe('r2')
  })
})
