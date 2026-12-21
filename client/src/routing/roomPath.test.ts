import { describe, expect, it } from 'vitest'
import {
  fitsInAddress,
  generateRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  roomPath,
} from './roomPath'
import { validateRouteParams } from './validateRoute'

// Replays fixed numbers in place of Math.random.
const sequence = (...values: number[]) => {
  let index = 0
  return () => values[index++ % values.length]
}

describe('generateRoomCode', () => {
  it('maps each random number to one alphabet character', () => {
    expect(generateRoomCode(sequence(0, 0.25, 0.5, 0.75))).toBe('AJS2')
  })

  it('uses the last character for numbers just below 1', () => {
    expect(generateRoomCode(sequence(0.999999))).toBe('9999')
  })

  it('stays in range even if the source returns exactly 1', () => {
    expect(generateRoomCode(sequence(1))).toBe('9999')
  })

  it('makes codes of the fixed length from the safe alphabet', () => {
    for (let run = 0; run < 200; run++) {
      const code = generateRoomCode()
      expect(code).toHaveLength(ROOM_CODE_LENGTH)
      expect([...code].every((character) => ROOM_CODE_ALPHABET.includes(character))).toBe(true)
    }
  })

  it('leaves out characters that are easy to mix up', () => {
    for (const confusing of ['0', 'O', '1', 'I'])
      expect(ROOM_CODE_ALPHABET).not.toContain(confusing)
  })
})

describe('fitsInAddress', () => {
  it.each(['.', '..'])('rejects %s, which browsers drop from paths', (value) => {
    expect(fitsInAddress(value)).toBe(false)
  })

  it.each(['...', '.a', 'a.', 'J.Doe'])('accepts %s', (value) => {
    expect(fitsInAddress(value)).toBe(true)
  })
})

describe('roomPath', () => {
  it.each([
    ['red', 'alice'],
    ['Red Room', 'Al ice'],
    ['a/b', 'x?y#z'],
    ['%20', '100%'],
    ['caf\u00e9', '\u{1F600}'],
    ['...', 'J.Doe'],
  ])('builds an address the router reads back as room %j and name %j', (room, playerName) => {
    const path = roomPath(room, playerName)
    // The browser parses the path; React Router then decodes each segment once.
    const segments = new URL(path, 'http://localhost').pathname.split('/').slice(1)
    expect(segments).toHaveLength(2)
    const decoded = segments.map((segment) => decodeURIComponent(segment))
    expect(validateRouteParams(decoded[0], decoded[1])).toEqual({
      ok: true,
      route: { room, playerName },
    })
  })
})
