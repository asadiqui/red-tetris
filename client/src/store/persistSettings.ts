import {
  DEFAULT_VOLUME,
  initialSettingsState,
  isPalette,
  isVolume,
  type SettingsState,
} from './settings'
import { makeStore, type AppStore } from './store'

export const STORAGE_KEYS: Readonly<Record<keyof SettingsState, string>> = {
  palette: 'red-tetris.palette',
  volume: 'red-tetris.volume',
  muted: 'red-tetris.muted',
}

const SETTING_NAMES = ['palette', 'volume', 'muted'] as const

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>

export function browserStorage(): KeyValueStorage | null {
  try {
    return window.localStorage
  } catch (error) {
    console.warn('Settings will not be saved: browser storage is unavailable.', error)
    return null
  }
}

const parseVolume = (saved: string | null): number => {
  const volume = saved !== null && /^\d+$/.test(saved) ? Number(saved) : null
  return isVolume(volume) ? volume : DEFAULT_VOLUME
}

export function loadSettings(storage: KeyValueStorage | null): SettingsState {
  if (storage === null) return initialSettingsState
  try {
    const palette = storage.getItem(STORAGE_KEYS.palette)
    const volume = parseVolume(storage.getItem(STORAGE_KEYS.volume))
    return {
      palette: isPalette(palette) ? palette : initialSettingsState.palette,
      volume,
      muted: volume === 0 || storage.getItem(STORAGE_KEYS.muted) === 'true',
    }
  } catch (error) {
    console.warn('Could not read the saved settings; using the defaults.', error)
    return initialSettingsState
  }
}

export function saveChangedSettings(
  storage: KeyValueStorage | null,
  before: SettingsState,
  after: SettingsState,
): void {
  if (storage === null) return
  try {
    for (const name of SETTING_NAMES) {
      if (after[name] !== before[name]) storage.setItem(STORAGE_KEYS[name], String(after[name]))
    }
  } catch (error) {
    console.warn('Could not save the settings.', error)
  }
}

export function createPersistedStore(storage: KeyValueStorage | null): AppStore {
  const store = makeStore({ settings: loadSettings(storage) })
  let saved = store.getState().settings
  store.subscribe(() => {
    const before = saved
    saved = store.getState().settings
    if (saved !== before) saveChangedSettings(storage, before, saved)
  })
  return store
}
