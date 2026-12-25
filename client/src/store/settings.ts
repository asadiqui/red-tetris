import type { UnknownAction } from '@reduxjs/toolkit'
import { muteToggled, paletteChosen, volumeChosen } from './actions'

export const PALETTES = ['red', 'colorblind', 'vivid'] as const
export type Palette = (typeof PALETTES)[number]
export const DEFAULT_PALETTE: Palette = 'red'
export const DEFAULT_VOLUME = 50

export const isPalette = (value: unknown): value is Palette =>
  typeof value === 'string' && (PALETTES as readonly string[]).includes(value)

export const isVolume = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 100

export type SettingsState = {
  readonly palette: Palette
  readonly volume: number
  readonly muted: boolean
}

export const initialSettingsState: SettingsState = {
  palette: DEFAULT_PALETTE,
  volume: DEFAULT_VOLUME,
  muted: false,
}

export function settingsReducer(
  state: SettingsState = initialSettingsState,
  action: UnknownAction,
): SettingsState {
  if (paletteChosen.match(action)) {
    if (!isPalette(action.payload) || action.payload === state.palette) return state
    return { ...state, palette: action.payload }
  }
  if (volumeChosen.match(action)) {
    const volume = action.payload
    if (!isVolume(volume)) return state
    return { ...state, volume, muted: volume === 0 }
  }
  if (muteToggled.match(action)) {
    if (!state.muted) return { ...state, muted: true }
    return { ...state, muted: false, volume: state.volume === 0 ? DEFAULT_VOLUME : state.volume }
  }
  return state
}
