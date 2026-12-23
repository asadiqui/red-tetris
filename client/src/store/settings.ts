import type { UnknownAction } from '@reduxjs/toolkit'
import { paletteChosen } from './actions'

export const PALETTES = ['red', 'colorblind', 'vivid'] as const
export type Palette = (typeof PALETTES)[number]
export const DEFAULT_PALETTE: Palette = 'red'

export const isPalette = (value: unknown): value is Palette =>
  typeof value === 'string' && (PALETTES as readonly string[]).includes(value)

export type SettingsState = {
  readonly palette: Palette
}

export const initialSettingsState: SettingsState = { palette: DEFAULT_PALETTE }

export function settingsReducer(
  state: SettingsState = initialSettingsState,
  action: UnknownAction,
): SettingsState {
  if (!paletteChosen.match(action)) return state
  if (!isPalette(action.payload) || action.payload === state.palette) return state
  return { ...state, palette: action.payload }
}
