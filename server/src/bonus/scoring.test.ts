import { describe, expect, it } from 'vitest'
import { scoreAwardForClear } from './scoring.js'

describe('scoreAwardForClear', () => {
  it.each([
    [1, 40],
    [2, 100],
    [3, 300],
    [4, 1200],
  ] as const)('awards the classic base points for %i cleared lines', (count, expected) => {
    expect(scoreAwardForClear(count, 0, 'classic')).toBe(expected)
    expect(scoreAwardForClear(count, 100, 'increased_gravity')).toBe(expected)
  })

  it('uses the level before a clear that crosses a 10-line boundary', () => {
    expect(scoreAwardForClear(2, 9, 'score_rush')).toBe(100)
    expect(scoreAwardForClear(1, 10, 'score_rush')).toBe(80)
  })

  it('continues increasing score level after the Score Rush speed cap', () => {
    expect(scoreAwardForClear(1, 90, 'score_rush')).toBe(400)
    expect(scoreAwardForClear(1, 100, 'score_rush')).toBe(440)
  })
})
