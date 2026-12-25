import type { LineClearCount } from '@red-tetris/shared'
import type { PlayState } from '../store/play'

export type PlayReport =
  | { readonly kind: 'spectrum' }
  | { readonly kind: 'linesCleared'; readonly count: LineClearCount }
  | { readonly kind: 'softDrop' }
  | { readonly kind: 'topOut' }

const isLineClearCount = (count: number): count is LineClearCount => count >= 1 && count <= 4

export const playReports = (before: PlayState, after: PlayState): PlayReport[] => {
  if (after.roundId === null || after.roundId !== before.roundId) return []
  const locked = before.piece !== null && after.piece === null
  const penaltyInserted =
    before.pendingPenalty > 0 && after.pendingPenalty === 0 && after.board !== before.board
  const cleared = locked ? after.lastCleared : 0
  const reports: PlayReport[] = []
  if (locked || penaltyInserted) reports.push({ kind: 'spectrum' })
  if (isLineClearCount(cleared)) reports.push({ kind: 'linesCleared', count: cleared })
  if (after.softDropCells > before.softDropCells) reports.push({ kind: 'softDrop' })
  if (!before.toppedOut && after.toppedOut) reports.push({ kind: 'topOut' })
  return reports
}
