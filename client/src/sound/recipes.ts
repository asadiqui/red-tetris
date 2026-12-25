import type { SoundName } from './soundEvents'

export type Note = {
  readonly wave: OscillatorType
  readonly from: number
  readonly to: number
  readonly startMs: number
  readonly durationMs: number
  readonly gain: number
}

const melody = (frequencies: readonly number[], stepMs: number, gain: number): Note[] =>
  frequencies.map((frequency, index) => ({
    wave: 'square',
    from: frequency,
    to: frequency,
    startMs: index * stepMs,
    durationMs: stepMs * 1.6,
    gain,
  }))

const sweep = (
  wave: OscillatorType,
  from: number,
  to: number,
  durationMs: number,
  gain: number,
): Note[] => [{ wave, from, to, startMs: 0, durationMs, gain }]

const [C4, E4, G4, C5, E5, G5, C6, E6] = [262, 330, 392, 523, 659, 784, 1047, 1319]

const AFTER_CLEAR_MS = 300

export const RECIPES: Readonly<Record<SoundName, readonly Note[]>> = {
  move: sweep('square', 220, 220, 30, 0.12),
  rotate: sweep('square', 330, 440, 45, 0.14),
  lock: sweep('triangle', 160, 90, 80, 0.5),
  hardDrop: sweep('triangle', 220, 50, 130, 0.8),
  clear1: melody([C5, E5], 60, 0.2),
  clear2: melody([C5, E5, G5], 60, 0.2),
  clear3: melody([C5, E5, G5, C6], 60, 0.2),
  clear4: melody([C5, G5, E5, G5, C6, C6], 70, 0.25),
  levelUp: melody([G5, C6, E6], 70, 0.2).map((note) => ({
    ...note,
    startMs: note.startMs + AFTER_CLEAR_MS,
  })),
  penalty: sweep('sawtooth', 130, 70, 200, 0.25),
  topOut: melody([G4, E4, C4], 130, 0.2),
  roundStart: melody([C4, G4], 90, 0.2),
  win: melody([C5, C5, E5, G5, C6], 100, 0.2),
  click: sweep('triangle', 600, 400, 35, 0.35),
  modeChange: melody([E5, G5], 50, 0.16),
}
