import { levelAt } from '../game/level'
import type { PlayState } from '../store/play'
import type { RootState } from '../store/store'

export type SoundName =
  | 'move'
  | 'rotate'
  | 'lock'
  | 'hardDrop'
  | 'clear1'
  | 'clear2'
  | 'clear3'
  | 'clear4'
  | 'levelUp'
  | 'penalty'
  | 'topOut'
  | 'roundStart'
  | 'win'
  | 'click'
  | 'modeChange'

const CLEAR_SOUNDS: Readonly<Record<number, SoundName>> = {
  1: 'clear1',
  2: 'clear2',
  3: 'clear3',
  4: 'clear4',
}

const pieceSound = (before: PlayState, after: PlayState): SoundName | null => {
  if (before.piece === null) return null
  if (after.piece === null) {
    const landing = after.lastHardDrop === before.lastHardDrop ? 'lock' : 'hardDrop'
    return CLEAR_SOUNDS[after.lastCleared] ?? landing
  }
  if (after.piece.rotation !== before.piece.rotation) return 'rotate'
  return after.piece.x === before.piece.x ? null : 'move'
}

export const soundsFor = (before: RootState, after: RootState): SoundName[] => {
  const { muted, volume } = after.settings
  if (muted) return []
  if (before.settings.muted || before.settings.volume !== volume) return ['rotate']

  const { playerId, phase, winner, mode } = after.session
  if (before.session.mode !== mode && before.session.phase === phase) return ['modeChange']
  if (before.session.phase !== 'over' && phase === 'over') {
    return winner !== null && winner.playerId === playerId ? ['win'] : []
  }

  if (after.play.roundId !== before.play.roundId) {
    return after.play.roundId === null ? [] : ['roundStart']
  }
  const sounds: SoundName[] = []
  const piece = pieceSound(before.play, after.play)
  if (piece !== null) sounds.push(piece)
  const reachedLevel = levelAt(after.play.acceptedLines) > levelAt(before.play.acceptedLines)
  if (mode === 'score_rush' && reachedLevel) {
    sounds.push('levelUp')
  }
  if (after.play.pendingPenalty > before.play.pendingPenalty) sounds.push('penalty')
  if (!before.play.toppedOut && after.play.toppedOut) sounds.push('topOut')
  return sounds
}
