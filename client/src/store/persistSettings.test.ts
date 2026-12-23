import { afterEach, describe, expect, it, vi } from 'vitest'
import { joinRequested, paletteChosen } from './actions'
import {
  browserStorage,
  createPersistedStore,
  loadPalette,
  PALETTE_STORAGE_KEY,
  savePalette,
  type KeyValueStorage,
} from './persistSettings'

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

describe('loadPalette', () => {
  it('uses red without any storage', () => {
    expect(loadPalette(null)).toBe('red')
  })

  it('uses red when nothing was saved', () => {
    expect(loadPalette(memoryStorage().storage)).toBe('red')
  })

  it.each(['colorblind', 'vivid', 'red'])('restores a saved %s palette', (palette) => {
    expect(loadPalette(memoryStorage({ [PALETTE_STORAGE_KEY]: palette }).storage)).toBe(palette)
  })

  it.each(['pink', '', 'Colorblind', '"vivid"'])('uses red for a saved value %j', (saved) => {
    expect(loadPalette(memoryStorage({ [PALETTE_STORAGE_KEY]: saved }).storage)).toBe('red')
  })

  it('uses red and warns when reading fails', () => {
    const warn = silenceWarnings()
    expect(loadPalette(failing())).toBe('red')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('saved palette'), expect.any(Error))
  })
})

describe('savePalette', () => {
  it('writes the palette under its key', () => {
    const { storage, writes } = memoryStorage()
    savePalette(storage, 'vivid')
    expect(writes).toEqual([[PALETTE_STORAGE_KEY, 'vivid']])
  })

  it('does nothing without storage', () => {
    expect(() => savePalette(null, 'vivid')).not.toThrow()
  })

  it('warns instead of throwing when writing fails', () => {
    const warn = silenceWarnings()
    expect(() => savePalette(failing(), 'vivid')).not.toThrow()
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
    const store = createPersistedStore(memoryStorage({ [PALETTE_STORAGE_KEY]: 'vivid' }).storage)
    expect(store.getState().settings.palette).toBe('vivid')
    expect(store.getState().session.phase).toBe('idle')
  })

  it('saves each newly chosen palette, and a new store (a reload) restores it', () => {
    const { storage, writes } = memoryStorage()
    const store = createPersistedStore(storage)
    store.dispatch(paletteChosen('colorblind'))
    store.dispatch(paletteChosen('vivid'))
    expect(writes).toEqual([
      [PALETTE_STORAGE_KEY, 'colorblind'],
      [PALETTE_STORAGE_KEY, 'vivid'],
    ])
    expect(createPersistedStore(storage).getState().settings.palette).toBe('vivid')
  })

  it('writes nothing for game actions or for choosing the same palette again', () => {
    const { storage, writes } = memoryStorage({ [PALETTE_STORAGE_KEY]: 'vivid' })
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
