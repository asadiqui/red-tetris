import { describe, expect, it } from 'vitest'
import { deepFreeze } from '../test/boardArt'
import {
  connectionLost,
  gameOver,
  joinSucceeded,
  muteToggled,
  paletteChosen,
  roundStarted,
  volumeChosen,
} from './actions'
import {
  DEFAULT_PALETTE,
  DEFAULT_VOLUME,
  initialSettingsState,
  isPalette,
  isVolume,
  PALETTES,
  settingsReducer,
  type Palette,
  type SettingsState,
} from './settings'

const me = { playerId: 'me', playerName: 'A', host: true, active: true }
const withSettings = (change: Partial<SettingsState>): SettingsState =>
  deepFreeze({ ...initialSettingsState, ...change })
const colorblind = withSettings({ palette: 'colorblind' })

describe('isPalette', () => {
  it.each(PALETTES)('accepts %s', (palette) => {
    expect(isPalette(palette)).toBe(true)
  })

  it.each([null, undefined, '', 'Red', 'pink', 1, {}])('rejects %j', (value) => {
    expect(isPalette(value)).toBe(false)
  })
})

describe('isVolume', () => {
  it.each([0, 1, 50, 100])('accepts %d', (volume) => {
    expect(isVolume(volume)).toBe(true)
  })

  it.each([-1, 101, 0.5, NaN, Infinity, '50', null, undefined])('rejects %j', (value) => {
    expect(isVolume(value)).toBe(false)
  })
})

describe('sound settings', () => {
  it.each([
    ['a new volume', { volume: 50, muted: false }, volumeChosen(80), { volume: 80, muted: false }],
    [
      'a volume while muted',
      { volume: 50, muted: true },
      volumeChosen(80),
      { volume: 80, muted: false },
    ],
    ['volume 0', { volume: 50, muted: false }, volumeChosen(0), { volume: 0, muted: true }],
    ['mute', { volume: 80, muted: false }, muteToggled(), { volume: 80, muted: true }],
    ['unmute', { volume: 80, muted: true }, muteToggled(), { volume: 80, muted: false }],
    [
      'unmute at volume 0',
      { volume: 0, muted: true },
      muteToggled(),
      { volume: DEFAULT_VOLUME, muted: false },
    ],
  ])('handles %s', (_label, start, action, expected) => {
    expect(settingsReducer(withSettings(start), action)).toEqual(withSettings(expected))
  })

  it.each([-10, 110, 5.5, NaN])('ignores the volume %d', (volume) => {
    const state = withSettings({ volume: 30 })
    expect(settingsReducer(state, volumeChosen(volume))).toBe(state)
  })
})

describe('settingsReducer', () => {
  it('starts with the red palette and sound on at the default volume', () => {
    expect(settingsReducer(undefined, { type: '@@init' })).toEqual({
      palette: 'red',
      volume: DEFAULT_VOLUME,
      muted: false,
    })
    expect(initialSettingsState.palette).toBe(DEFAULT_PALETTE)
  })

  it.each(PALETTES)('switches to the %s palette', (palette) => {
    const start = withSettings({ palette: palette === 'red' ? 'vivid' : 'red' })
    expect(settingsReducer(start, paletteChosen(palette))).toEqual({ ...start, palette })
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
  ])('keeps every setting through %s', (_, action) => {
    expect(settingsReducer(colorblind, action)).toBe(colorblind)
  })
})
