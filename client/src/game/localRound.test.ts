import { describe, expect, it } from 'vitest'
import { nextLocalRoundId } from './localRound'

describe('nextLocalRoundId', () => {
  it.each([
    [null, 'local-1'],
    ['local-1', 'local-2'],
    ['local-41', 'local-42'],
    ['server-round', 'local-1'],
    ['local-', 'local-1'],
    ['local-x', 'local-1'],
    ['local--3', 'local-1'],
  ])('%j → %j', (current, next) => {
    expect(nextLocalRoundId(current)).toBe(next)
  })
})
