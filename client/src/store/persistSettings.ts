import { DEFAULT_PALETTE, isPalette, type Palette } from './settings'
import { makeStore, type AppStore } from './store'

export const PALETTE_STORAGE_KEY = 'red-tetris.palette'

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>

export function browserStorage(): KeyValueStorage | null {
  try {
    return window.localStorage
  } catch (error) {
    console.warn('Settings will not be saved: browser storage is unavailable.', error)
    return null
  }
}

export function loadPalette(storage: KeyValueStorage | null): Palette {
  if (storage === null) return DEFAULT_PALETTE
  try {
    const saved = storage.getItem(PALETTE_STORAGE_KEY)
    return isPalette(saved) ? saved : DEFAULT_PALETTE
  } catch (error) {
    console.warn('Could not read the saved palette; using the default.', error)
    return DEFAULT_PALETTE
  }
}

export function savePalette(storage: KeyValueStorage | null, palette: Palette): void {
  if (storage === null) return
  try {
    storage.setItem(PALETTE_STORAGE_KEY, palette)
  } catch (error) {
    console.warn('Could not save the palette.', error)
  }
}

export function createPersistedStore(storage: KeyValueStorage | null): AppStore {
  const store = makeStore({ settings: { palette: loadPalette(storage) } })
  let saved = store.getState().settings.palette
  store.subscribe(() => {
    const palette = store.getState().settings.palette
    if (palette === saved) return
    saved = palette
    savePalette(storage, palette)
  })
  return store
}
