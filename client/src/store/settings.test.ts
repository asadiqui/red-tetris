import { describe, expect, it } from 'vitest'
import { deepFreeze } from '../test/boardArt'
import { connectionLost, gameOver, joinSucceeded, paletteChosen, roundStarted } from './actions'
import {
  DEFAULT_PALETTE,
  initialSettingsState,
  isPalette,
  PALETTES,
  settingsReducer,
  type Palette,
} from './settings'

const me = { playerId: 'me', playerName: 'A', host: true, active: true }
const colorblind = deepFreeze({ palette: 'colorblind' as const })

describe('isPalette', () => {
  it.each(PALETTES)('accepts %s', (palette) => {
    expect(isPalette(palette)).toBe(true)
  })

  it.each([null, undefined, '', 'Red', 'pink', 1, {}])('rejects %j', (value) => {
    expect(isPalette(value)).toBe(false)
  })
})

describe('settingsReducer', () => {
  it('starts with the red palette', () => {
    expect(settingsReducer(undefined, { type: '@@init' })).toEqual({ palette: 'red' })
    expect(initialSettingsState.palette).toBe(DEFAULT_PALETTE)
  })

  it.each(PALETTES)('switches to the %s palette', (palette) => {
    const start = deepFreeze({ palette: palette === 'red' ? 'vivid' : ('red' as Palette) })
    expect(settingsReducer(start, paletteChosen(palette))).toEqual({ palette })
  })

  it('returns the same state when the current palette is chosen again', () => {
    expect(settingsReducer(colorblind, paletteChosen('colorblind'))).toBe(colorblind)
  })

  it('ignores a palette it does not know', () => {
    expect(settingsReducer(colorblind, paletteChosen('pink' as Palette))).toBe(colorblind)
  })

  it.each([
    [
      'joining a room',
      joinSucceeded({
        room: 'r',
        player: me,
        phase: 'waiting',
        roundId: null,
        players: [{ ...me, spectrum: null }],
      }),
    ],
    ['a round starting', roundStarted({ roundId: 'r1', players: [me] })],
    ['game over', gameOver({ roundId: 'r1', reason: 'solo_top_out', winner: null })],
    ['losing the connection', connectionLost()],
  ])('keeps the palette through %s', (_, action) => {
    expect(settingsReducer(colorblind, action)).toBe(colorblind)
  })
})
