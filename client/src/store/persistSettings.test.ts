import { afterEach, describe, expect, it, vi } from 'vitest'
import { joinRequested, muteToggled, paletteChosen, volumeChosen } from './actions'
import {
  browserStorage,
  createPersistedStore,
  loadSettings,
  saveChangedSettings,
  STORAGE_KEYS,
  type KeyValueStorage,
} from './persistSettings'
import { DEFAULT_VOLUME, initialSettingsState } from './settings'

const PALETTE_KEY = STORAGE_KEYS.palette

// An in-memory Storage that records every write.
const memoryStorage = (initial: Record<string, string> = {}) => {
  const values = new Map(Object.entries(initial))
  const writes: [string, string][] = []
  const storage: KeyValueStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      writes.push([key, value])
      values.set(key, value)
    },
  }
  return { storage, writes, values }
}

const failing = (): KeyValueStorage => ({
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
})

const silenceWarnings = () => vi.spyOn(console, 'warn').mockImplementation(() => {})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('loadSettings', () => {
  it('uses the defaults without any storage', () => {
    expect(loadSettings(null)).toEqual(initialSettingsState)
  })

  it('uses the defaults when nothing was saved', () => {
    expect(loadSettings(memoryStorage().storage)).toEqual(initialSettingsState)
  })

  it.each(['colorblind', 'vivid', 'red'])('restores a saved %s palette', (palette) => {
    expect(loadSettings(memoryStorage({ [PALETTE_KEY]: palette }).storage).palette).toBe(palette)
  })

  it.each(['pink', '', 'Colorblind', '"vivid"'])('uses red for a saved value %j', (saved) => {
    expect(loadSettings(memoryStorage({ [PALETTE_KEY]: saved }).storage).palette).toBe('red')
  })

  it.each([
    ['80', 'false', 80, false],
    ['80', 'true', 80, true],
    ['100', null, 100, false],
    // Volume 0 is always muted.
    ['0', 'false', 0, true],
    ['', 'yes', DEFAULT_VOLUME, false],
    ['101', 'false', DEFAULT_VOLUME, false],
    ['-5', 'false', DEFAULT_VOLUME, false],
    ['5.5', 'false', DEFAULT_VOLUME, false],
    ['loud', 'true', DEFAULT_VOLUME, true],
  ])('reads saved volume %j and muted %j', (volume, muted, expectedVolume, expectedMuted) => {
    const { storage } = memoryStorage({
      [STORAGE_KEYS.volume]: volume,
      ...(muted === null ? {} : { [STORAGE_KEYS.muted]: muted }),
    })
    const loaded = loadSettings(storage)
    expect(loaded.volume).toBe(expectedVolume)
    expect(loaded.muted).toBe(expectedMuted)
  })

  it('uses the defaults and warns when reading fails', () => {
    const warn = silenceWarnings()
    expect(loadSettings(failing())).toEqual(initialSettingsState)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('saved settings'), expect.any(Error))
  })
})

describe('saveChangedSettings', () => {
  const changed = { palette: 'vivid', volume: 80, muted: true } as const

  it('writes each changed setting under its own key', () => {
    const { storage, writes } = memoryStorage()
    saveChangedSettings(storage, initialSettingsState, changed)
    expect(writes).toEqual([
      [STORAGE_KEYS.palette, 'vivid'],
      [STORAGE_KEYS.volume, '80'],
      [STORAGE_KEYS.muted, 'true'],
    ])
  })

  it('does nothing without storage', () => {
    expect(() => saveChangedSettings(null, initialSettingsState, changed)).not.toThrow()
  })

  it('warns instead of throwing when writing fails', () => {
    const warn = silenceWarnings()
    expect(() => saveChangedSettings(failing(), initialSettingsState, changed)).not.toThrow()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('save'), expect.any(Error))
  })
})

describe('browserStorage', () => {
  it('is the browser localStorage', () => {
    expect(browserStorage()).toBe(window.localStorage)
  })

  it('is null, with a warning, when the browser blocks storage', () => {
    const warn = silenceWarnings()
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(browserStorage()).toBeNull()
    expect(warn).toHaveBeenCalledOnce()
  })
})

describe('createPersistedStore', () => {
  it('starts from the saved palette, with the rest of the state fresh', () => {
    const store = createPersistedStore(memoryStorage({ [PALETTE_KEY]: 'vivid' }).storage)
    expect(store.getState().settings.palette).toBe('vivid')
    expect(store.getState().session.phase).toBe('idle')
  })

  it('saves each newly chosen palette, and a new store (a reload) restores it', () => {
    const { storage, writes } = memoryStorage()
    const store = createPersistedStore(storage)
    store.dispatch(paletteChosen('colorblind'))
    store.dispatch(paletteChosen('vivid'))
    expect(writes).toEqual([
      [PALETTE_KEY, 'colorblind'],
      [PALETTE_KEY, 'vivid'],
    ])
    expect(createPersistedStore(storage).getState().settings.palette).toBe('vivid')
  })

  it('restores the volume and mute after a reload', () => {
    const { storage } = memoryStorage()
    const store = createPersistedStore(storage)
    store.dispatch(volumeChosen(80))
    store.dispatch(muteToggled())
    expect(createPersistedStore(storage).getState().settings).toMatchObject({
      volume: 80,
      muted: true,
    })
  })

  it('writes nothing for game actions or for choosing the same palette again', () => {
    const { storage, writes } = memoryStorage({ [PALETTE_KEY]: 'vivid' })
    const store = createPersistedStore(storage)
    store.dispatch(joinRequested({ room: 'red', playerName: 'Alice' }))
    store.dispatch(paletteChosen('vivid'))
    expect(writes).toEqual([])
  })

  it('still changes the palette when saving fails', () => {
    silenceWarnings()
    const store = createPersistedStore(failing())
    store.dispatch(paletteChosen('colorblind'))
    expect(store.getState().settings.palette).toBe('colorblind')
  })

  it('works without storage at all', () => {
    const store = createPersistedStore(null)
    store.dispatch(paletteChosen('vivid'))
    expect(store.getState().settings.palette).toBe('vivid')
  })
})
