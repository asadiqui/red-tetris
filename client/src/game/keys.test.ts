import { describe, expect, it } from 'vitest'
import { hardDropped, movedLeft, movedRight, rotated, softDropRequested } from '../store/actions'
import { bindingForKey } from './keys'

describe('bindingForKey', () => {
  it.each([
    ['ArrowLeft', movedLeft.type, true],
    ['ArrowRight', movedRight.type, true],
    ['ArrowDown', softDropRequested.type, true],
    ['ArrowUp', rotated.type, false],
    [' ', hardDropped.type, false],
  ])('maps %j to %s (repeats: %s)', (key, type, repeats) => {
    const binding = bindingForKey(key)
    expect(binding?.action().type).toBe(type)
    expect(binding?.repeats).toBe(repeats)
  })

  it.each(['a', 'Enter', 'Escape', 'Spacebar', 'arrowleft', '', 'constructor', 'toString'])(
    'returns null for %j',
    (key) => {
      expect(bindingForKey(key)).toBeNull()
    },
  )
})
