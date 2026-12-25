import type { PieceType } from '@red-tetris/shared'
import { describe, expect, it } from 'vitest'
import {
  clearAccepted,
  gameOver,
  hardDropped,
  joinSucceeded,
  modeChanged,
  movedLeft,
  muteToggled,
  paletteChosen,
  penaltyReceived,
  piecesReceived,
  rotated,
  roundStarted,
  spawnNext,
  ticked,
  volumeChosen,
} from '../store/actions'
import { initialPlayState, type PlayState } from '../store/play'
import { initialSessionState, type SessionState } from '../store/session'
import { initialSettingsState } from '../store/settings'
import { makeStore, type RootState } from '../store/store'
import { boardFromRows } from '../test/boardArt'
import { member } from '../test/renderWithStore'
import { soundsFor } from './soundEvents'

const ROUND = 'r1'
const penalty = (roundId: string) =>
  penaltyReceived({ roundId, count: 2, fromPlayerId: 'bob', indestructible: true })
const me = { playerId: 'me', playerName: 'Alice', host: true, active: true }
const alice = { playerId: 'me', playerName: 'Alice' }
const bob = { playerId: 'bob', playerName: 'Bob' }
const falling = (type: PieceType = 'T', change = {}) =>
  ({ type, rotation: 0, x: 3, y: 0, ...change }) as const

const state = (
  play: Partial<PlayState> = {},
  session: Partial<SessionState> = {},
  settings: Partial<RootState['settings']> = {},
): RootState => ({
  play: { ...initialPlayState, roundId: ROUND, piece: falling(), ...play },
  session: {
    ...initialSessionState,
    phase: 'running',
    roundId: ROUND,
    playerId: 'me',
    players: [member('me', 'Alice'), member('bob', 'Bob')],
    ...session,
  },
  settings: { ...initialSettingsState, ...settings },
})

const soundsOf = (
  before: RootState,
  action: Parameters<ReturnType<typeof makeStore>['dispatch']>[0],
) => {
  const store = makeStore(before)
  store.dispatch(action)
  return soundsFor(before, store.getState())
}

const rows = (count: number) => boardFromRows(Array.from({ length: count }, () => 'IIII.IIIII'))
// A vertical I over column 4, the gap in `rows`.
const verticalI = { type: 'I', rotation: 1, x: 2, y: 0 } as const

describe('soundsFor', () => {
  it.each([
    ['a move', state(), movedLeft(), ['move']],
    ['a move into the wall', state({ piece: falling('T', { x: 0 }) }), movedLeft(), []],
    ['a rotation', state(), rotated(), ['rotate']],
    ['a tick that falls', state(), ticked(), []],
    ['a tick that only grounds the piece', state({ piece: falling('O', { y: 18 }) }), ticked(), []],
    [
      'a tick that locks',
      state({ piece: falling('O', { y: 18 }), grounded: true }),
      ticked(),
      ['lock'],
    ],
    ['a hard drop', state(), hardDropped(), ['hardDrop']],
    ['a spawn', state({ piece: null }), spawnNext(), []],
    ['received pieces', state(), piecesReceived({ pieces: [] }), []],
    ['a penalty', state(), penalty(ROUND), ['penalty']],
    ['a penalty of another round', state(), penalty('old'), []],
    ['a key after a top-out', state({ toppedOut: true }), movedLeft(), []],
    ['a palette change', state(), paletteChosen('vivid'), []],
  ])('%s', (_label, before, action, expected) => {
    expect(soundsOf(before, action)).toEqual(expected)
  })

  it.each([1, 2, 3, 4])('a clear of %d replaces the landing sound', (count) => {
    const before = state({ board: rows(count), piece: verticalI })
    expect(soundsOf(before, hardDropped())).toEqual([`clear${count}`])
  })

  it.each([
    ['reaching a level in Score Rush', 'score_rush', 9, ['levelUp']],
    ['staying below it', 'score_rush', 8, []],
    ['a clear just after a level', 'score_rush', 10, []],
    ['ten lines in Classic', 'classic', 9, []],
    ['ten lines in Fast', 'increased_gravity', 9, []],
  ] as const)('an accepted clear: %s', (_label, mode, acceptedLines, expected) => {
    const before = state({ acceptedLines }, { mode })
    expect(soundsOf(before, clearAccepted({ roundId: ROUND, count: 1 }))).toEqual(expected)
  })

  it('plays only the clear until the server accepts the tenth line', () => {
    const before = state(
      { board: rows(1), piece: verticalI, acceptedLines: 9 },
      { mode: 'score_rush' },
    )
    expect(soundsOf(before, hardDropped())).toEqual(['clear1'])
  })

  it('plays the drop sound again for a second hard drop', () => {
    const before = state({ lastHardDrop: { count: 1, trail: [] } })
    expect(soundsOf(before, hardDropped())).toEqual(['hardDrop'])
  })

  it('a spawn that tops out', () => {
    const buffer = [
      { roundId: ROUND, index: 0, type: 'T', origin: { x: 3, y: 0 }, rotation: 0 },
    ] as const
    const before = state({
      piece: null,
      buffer,
      pendingPenalty: 1,
      board: boardFromRows(Array.from({ length: 20 }, () => 'I.........')),
    })
    expect(soundsOf(before, spawnNext())).toEqual(['topOut'])
  })

  it.each([
    ['the first round', null],
    ['a restart', 'old'],
  ])('starts %s with one sound', (_label, roundId) => {
    const before = state({ roundId, lastHardDrop: { count: 3, trail: [] } }, { phase: 'over' })
    expect(soundsOf(before, roundStarted({ roundId: ROUND, players: [me] }))).toEqual([
      'roundStart',
    ])
  })

  it.each([
    ['another mode', 'increased_gravity', ['modeChange']],
    ['the same mode', 'classic', []],
  ] as const)('choosing %s', (_label, mode, expected) => {
    const before = state({ roundId: null, piece: null }, { phase: 'waiting' })
    expect(soundsOf(before, modeChanged({ mode }))).toEqual(expected)
  })

  it('plays only the round start when a round also brings a new mode', () => {
    const before = state({ roundId: null, piece: null }, { phase: 'waiting' })
    const start = roundStarted({ roundId: ROUND, players: [me], mode: 'increased_gravity' })
    expect(soundsOf(before, start)).toEqual(['roundStart'])
  })

  it('is silent when joining a room that has another mode', () => {
    const joined = joinSucceeded({
      room: 'red',
      player: me,
      phase: 'waiting',
      roundId: null,
      players: [{ ...me, spectrum: null }],
      mode: 'increased_gravity',
    })
    const before = state({ roundId: null, piece: null }, { phase: 'joining' })
    expect(soundsOf(before, joined)).toEqual([])
  })

  it('is silent when joining a room resets the board', () => {
    const joined = joinSucceeded({
      room: 'red',
      player: me,
      phase: 'waiting',
      roundId: null,
      players: [{ ...me, spectrum: null }],
    })
    expect(soundsOf(state(), joined)).toEqual([])
  })

  it.each([
    ['you win', { roundId: ROUND, reason: 'last_player', winner: alice }, ['win']],
    ['someone else wins', { roundId: ROUND, reason: 'last_player', winner: bob }, []],
    ['nobody wins', { roundId: ROUND, reason: 'solo_top_out', winner: null }, []],
    ['another round ends', { roundId: 'old', reason: 'last_player', winner: alice }, []],
  ] as const)('game over when %s', (_label, payload, expected) => {
    expect(soundsOf(state(), gameOver(payload))).toEqual(expected)
  })

  it.each([
    ['muted: a hard drop', { muted: true }, hardDropped(), []],
    ['muting', {}, muteToggled(), []],
    ['unmuting gives a sample', { muted: true }, muteToggled(), ['rotate']],
    ['a new volume gives a sample', {}, volumeChosen(80), ['rotate']],
    ['the same volume', {}, volumeChosen(50), []],
    ['volume 0', {}, volumeChosen(0), []],
  ])('%s', (_label, settings, action, expected) => {
    expect(soundsOf(state({}, {}, settings), action)).toEqual(expected)
  })
})
