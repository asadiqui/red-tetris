import { RECIPES, type Note } from './recipes'
import type { SoundName } from './soundEvents'

export type SoundPlayer = {
  readonly unlock: () => void
  readonly play: (name: SoundName, volume: number) => void
}

const ATTACK_S = 0.005
const SILENCE = 0.0001

const playNote = (context: AudioContext, note: Note, loudness: number) => {
  const start = context.currentTime + note.startMs / 1000
  const end = start + note.durationMs / 1000
  const oscillator = context.createOscillator()
  oscillator.type = note.wave
  oscillator.frequency.setValueAtTime(note.from, start)
  oscillator.frequency.exponentialRampToValueAtTime(note.to, end)

  const envelope = context.createGain()
  envelope.gain.setValueAtTime(SILENCE, start)
  envelope.gain.linearRampToValueAtTime(note.gain * loudness, start + ATTACK_S)
  envelope.gain.exponentialRampToValueAtTime(SILENCE, end)

  oscillator.connect(envelope).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(end)
}

export const createSoundPlayer = (openContext: () => AudioContext): SoundPlayer => {
  let context: AudioContext | null = null
  let unavailable = false

  const unlock = () => {
    if (unavailable) return
    try {
      context ??= openContext()
    } catch (error) {
      unavailable = true
      console.warn('Sound is off: this browser cannot play it.', error)
      return
    }
    if (context.state === 'running') return
    context.resume().catch((error: unknown) => {
      console.warn('The browser did not start the sound.', error)
    })
  }

  const play = (name: SoundName, volume: number) => {
    if (context === null || context.state !== 'running') return
    const loudness = (volume / 100) ** 2
    for (const note of RECIPES[name]) playNote(context, note, loudness)
  }

  return { unlock, play }
}
