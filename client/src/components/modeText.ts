import type { BonusMode } from '@red-tetris/shared'

export const MODES: readonly BonusMode[] = ['classic', 'increased_gravity', 'score_rush']

export const MODE_TEXT: Readonly<Record<BonusMode, { name: string; description: string }>> = {
  classic: { name: 'Classic', description: 'Normal speed.' },
  increased_gravity: { name: 'Fast', description: 'Pieces fall twice as fast.' },
  score_rush: {
    name: 'Score Rush',
    description: 'Speeds up as you clear lines. Highest score wins.',
  },
}
