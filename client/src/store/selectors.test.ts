import { describe, expect, it } from 'vitest'
import { createBoard } from '../engine/board'
import { boardToRows } from '../test/boardArt'
import { initialPlayState, type PlayState } from './play'
import { initialSessionState } from './session'
import { isRoundActive, selectIsPlaying, selectVisibleBoard } from './selectors'
import type { RootState } from './store'

const root = (play: Partial<PlayState>): RootState => ({
  session: initialSessionState,
  play: { ...initialPlayState, ...play },
})

describe('isRoundActive and selectIsPlaying', () => {
  it.each([
    ['no round yet', { roundId: null }, false],
    ['a round in progress', { roundId: 'r1' }, true],
    ['after top-out', { roundId: 'r1', toppedOut: true }, false],
    ['after game over', { roundId: 'r1', roundOver: true }, false],
  ] as const)('is %s → %s', (_label, play, expected) => {
    expect(isRoundActive({ ...initialPlayState, ...play })).toBe(expected)
    expect(selectIsPlaying(root(play))).toBe(expected)
  })
})

describe('selectVisibleBoard', () => {
  it('returns the locked board when no piece is falling', () => {
    const state = root({})
    expect(selectVisibleBoard(state)).toBe(state.play.board)
  })

  it('draws the falling piece over the board without changing the stored board', () => {
    const state = root({ piece: { type: 'T', rotation: 0, x: 3, y: 18 } })
    expect(boardToRows(selectVisibleBoard(state))).toEqual(['....T.....', '...TTT....'])
    expect(state.play.board).toEqual(createBoard())
  })

  it('returns the same array while board and piece are unchanged', () => {
    const state = root({ piece: { type: 'O', rotation: 0, x: 3, y: 0 } })
    expect(selectVisibleBoard(state)).toBe(selectVisibleBoard({ ...state }))
  })
})
