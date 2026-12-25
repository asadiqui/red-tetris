import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSoundPlayer } from './player'
import { RECIPES } from './recipes'

const fakeContext = (initialState: AudioContextState = 'running') => {
  const oscillators: { type: string; start: number; stop: number }[] = []
  const peaks: number[] = []
  const context = {
    state: initialState,
    currentTime: 10,
    destination: {},
    resume: vi.fn(async () => {
      context.state = 'running'
    }),
    createOscillator: () => {
      const record = { type: '', start: -1, stop: -1 }
      oscillators.push(record)
      return {
        set type(value: string) {
          record.type = value
        },
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: (next: unknown) => next,
        start: (time: number) => (record.start = time),
        stop: (time: number) => (record.stop = time),
      }
    },
    createGain: () => ({
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: (value: number) => peaks.push(value),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: (next: unknown) => next,
    }),
  }
  return { context, oscillators, peaks, open: vi.fn(() => context as unknown as AudioContext) }
}

const silenceWarnings = () => vi.spyOn(console, 'warn').mockImplementation(() => {})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createSoundPlayer', () => {
  it('opens no audio and plays nothing before the first click or key', () => {
    const { open, oscillators } = fakeContext()
    createSoundPlayer(open).play('move', 50)
    expect(open).not.toHaveBeenCalled()
    expect(oscillators).toEqual([])
  })

  it('plays every note of a sound at its time', () => {
    const { open, oscillators } = fakeContext()
    const player = createSoundPlayer(open)
    player.unlock()
    player.play('clear2', 50)
    expect(oscillators).toHaveLength(RECIPES.clear2.length)
    for (const [index, note] of RECIPES.clear2.entries()) {
      expect(oscillators[index].type).toBe(note.wave)
      expect(oscillators[index].start).toBeCloseTo(10 + note.startMs / 1000)
      expect(oscillators[index].stop).toBeCloseTo(10 + (note.startMs + note.durationMs) / 1000)
    }
  })

  it('is louder at a higher volume and never above the recipe', () => {
    const { open, peaks } = fakeContext()
    const player = createSoundPlayer(open)
    player.unlock()
    for (const volume of [10, 50, 100]) player.play('hardDrop', volume)
    expect(peaks[0]).toBeLessThan(peaks[1])
    expect(peaks[1]).toBeLessThan(peaks[2])
    expect(peaks[2]).toBe(RECIPES.hardDrop[0].gain)
  })

  it('uses one context, and resumes it when the browser suspended it', async () => {
    const { context, open } = fakeContext('suspended')
    const player = createSoundPlayer(open)
    player.unlock()
    await vi.waitFor(() => expect(context.state).toBe('running'))
    player.unlock()
    expect(open).toHaveBeenCalledOnce()
    expect(context.resume).toHaveBeenCalledOnce()
  })

  it('drops sounds while suspended instead of queueing them', () => {
    const { context, open, oscillators } = fakeContext('suspended')
    context.resume.mockReturnValue(new Promise(() => {}))
    const player = createSoundPlayer(open)
    player.unlock()
    player.play('move', 50)
    expect(oscillators).toEqual([])
  })

  it('warns once and stays silent when the browser has no audio', () => {
    const warn = silenceWarnings()
    const open = vi.fn(() => {
      throw new Error('AudioContext is not defined')
    })
    const player = createSoundPlayer(open)
    player.unlock()
    player.unlock()
    expect(() => player.play('move', 50)).not.toThrow()
    expect(open).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledOnce()
  })

  it('warns when the browser refuses to resume', async () => {
    const warn = silenceWarnings()
    const { context, open } = fakeContext('suspended')
    context.resume.mockRejectedValue(new Error('NotAllowedError'))
    createSoundPlayer(open).unlock()
    await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce())
  })
})

describe('RECIPES', () => {
  it.each(Object.entries(RECIPES))('%s is short and has playable values', (_name, notes) => {
    expect(notes.length).toBeGreaterThan(0)
    for (const note of notes) {
      // An exponential ramp to or from 0 throws in Web Audio.
      expect(Math.min(note.from, note.to)).toBeGreaterThan(0)
      expect(note.gain).toBeGreaterThan(0)
      expect(note.gain).toBeLessThanOrEqual(1)
      expect(note.startMs + note.durationMs).toBeLessThanOrEqual(1000)
    }
  })
})
