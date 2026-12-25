import { describe, expect, it } from 'vitest'
import { levelAt, linesToNextLevel, tickIntervalFor } from './level'

describe('levels', () => {
  it.each([
    [0, 0, 10],
    [9, 0, 1],
    [10, 1, 10],
    [11, 1, 9],
    [90, 9, 10],
    [100, 10, 10],
    [119, 11, 1],
  ])('%i lines is level %i, with %i to the next', (lines, level, toNext) => {
    expect(levelAt(lines)).toBe(level)
    expect(linesToNextLevel(lines)).toBe(toNext)
  })
})

describe('tickIntervalFor', () => {
  // The table of protocol section 9.5, written out so a changed constant fails here.
  it.each([
    [0, 800],
    [9, 800],
    [10, 715],
    [20, 630],
    [30, 550],
    [40, 465],
    [50, 385],
    [60, 300],
    [70, 215],
    [80, 135],
    [90, 100],
    [100, 100],
    [110, 100],
  ])('Score Rush at %i lines falls every %i ms', (lines, interval) => {
    expect(tickIntervalFor('score_rush', lines)).toBe(interval)
  })

  it.each([
    ['classic', 500],
    ['increased_gravity', 250],
  ] as const)('%s stays at %i ms however many lines are cleared', (mode, interval) => {
    for (const lines of [0, 10, 95, 300]) expect(tickIntervalFor(mode, lines)).toBe(interval)
  })
})
