import { describe, expect, it } from 'vitest'
import { createBoard } from '../engine/board'
import { boardToRows } from '../test/boardArt'
import { initialPlayState, type PlayState } from './play'
import {
  initialSessionState,
  ZERO_SPECTRUM,
  type SessionPlayer,
  type SessionState,
} from './session'
import { initialSettingsState } from './settings'
import {
  isRoundActive,
  selectIsHost,
  selectIsPlaying,
  selectNextPieceType,
  selectOpponents,
  selectOwnScore,
  selectRankedScores,
  selectSelf,
  selectVisibleBoard,
} from './selectors'
import type { RootState } from './store'

const root = (play: Partial<PlayState>): RootState => ({
  session: initialSessionState,
  settings: initialSettingsState,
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

const member = (playerId: string, host = false): SessionPlayer => ({
  playerId,
  playerName: playerId.toUpperCase(),
  host,
  active: true,
  spectrum: ZERO_SPECTRUM,
  score: 0,
})

const withSession = (session: Partial<SessionState>): RootState => ({
  session: { ...initialSessionState, ...session },
  settings: initialSettingsState,
  play: initialPlayState,
})

describe('selectSelf and selectIsHost', () => {
  it('finds this player by id', () => {
    const state = withSession({ playerId: 'me', players: [member('bob', true), member('me')] })
    expect(selectSelf(state)?.playerId).toBe('me')
    expect(selectIsHost(state)).toBe(false)
  })

  it('reports the host flag of this player', () => {
    const state = withSession({ playerId: 'me', players: [member('me', true)] })
    expect(selectIsHost(state)).toBe(true)
  })

  it('returns null and not host before joining', () => {
    const state = withSession({ playerId: null, players: [member('bob', true)] })
    expect(selectSelf(state)).toBeNull()
    expect(selectIsHost(state)).toBe(false)
  })

  it('returns null when this player is missing from the list', () => {
    expect(selectSelf(withSession({ playerId: 'me', players: [member('bob')] }))).toBeNull()
  })
})

describe('selectOpponents', () => {
  it('lists every other member in join order', () => {
    const state = withSession({
      playerId: 'me',
      players: [member('bob'), member('me'), member('carol')],
    })
    expect(selectOpponents(state).map((player) => player.playerId)).toEqual(['bob', 'carol'])
  })

  it('is empty when playing solo', () => {
    expect(selectOpponents(withSession({ playerId: 'me', players: [member('me')] }))).toEqual([])
  })
})

describe('selectNextPieceType', () => {
  it('is the first buffered piece', () => {
    const state: RootState = {
      session: initialSessionState,
      settings: initialSettingsState,
      play: {
        ...initialPlayState,
        buffer: [
          { roundId: 'r', index: 1, type: 'S', origin: { x: 3, y: 0 }, rotation: 0 },
          { roundId: 'r', index: 2, type: 'I', origin: { x: 3, y: 0 }, rotation: 0 },
        ],
      },
    }
    expect(selectNextPieceType(state)).toBe('S')
  })

  it('is null when the buffer is empty', () => {
    expect(selectNextPieceType(root({}))).toBeNull()
  })
})

describe('score selectors', () => {
  const withPlayers = (players: SessionPlayer[], playerId: string | null = 'a'): RootState => ({
    session: { ...initialSessionState, playerId, players },
    play: initialPlayState,
    settings: initialSettingsState,
  })
  const scored = (playerId: string, score: number): SessionPlayer => ({
    ...member(playerId),
    score,
  })

  it('selectOwnScore returns your score, or 0 when you are not in the room', () => {
    const players = [scored('a', 1200), scored('b', 300)]
    expect(selectOwnScore(withPlayers(players))).toBe(1200)
    expect(selectOwnScore(withPlayers(players, null))).toBe(0)
  })

  it('selectRankedScores orders by score, keeping join order for ties', () => {
    const players = [scored('a', 100), scored('b', 800), scored('c', 100), scored('d', 300)]
    expect(selectRankedScores(withPlayers(players)).map((player) => player.playerId)).toEqual([
      'b',
      'd',
      'a',
      'c',
    ])
    expect(players.map((player) => player.playerId)).toEqual(['a', 'b', 'c', 'd'])
  })
})
