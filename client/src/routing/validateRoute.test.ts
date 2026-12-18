import { describe, expect, it } from 'vitest'
import { MAX_ROUTE_VALUE_LENGTH, validateRouteParams } from './validateRoute'

const long = (length: number) => 'a'.repeat(length)

describe('validateRouteParams accepts', () => {
  it.each([
    ['a plain room and name', 'red', 'alice', 'red', 'alice'],
    ['room names case-sensitively', 'Red', 'Alice', 'Red', 'Alice'],
    ['inner spaces', 'red room', 'al ice', 'red room', 'al ice'],
    ['a literal percent sign', '%20', '100%', '%20', '100%'],
    ['a slash inside a value', 'a/b', 'x', 'a/b', 'x'],
    ['values trimmed of surrounding whitespace', '  red ', '\talice\n', 'red', 'alice'],
    ['non-ASCII names', 'salle', 'élodie', 'salle', 'élodie'],
    ['the maximum length', long(64), long(64), long(64), long(64)],
    ['the maximum length after trimming', ` ${long(64)} `, 'x', long(64), 'x'],
    ['one-character values', 'r', 'p', 'r', 'p'],
  ])('%s', (_label, rawRoom, rawName, room, playerName) => {
    expect(validateRouteParams(rawRoom, rawName)).toEqual({ ok: true, route: { room, playerName } })
  })
})

describe('validateRouteParams rejects', () => {
  it.each([
    ['a missing room', undefined, 'alice', 'room name is empty'],
    ['a missing name', 'red', undefined, 'player name is empty'],
    ['an empty room', '', 'alice', 'room name is empty'],
    ['a whitespace-only room', '   ', 'alice', 'room name is empty'],
    ['a whitespace-only name', 'red', ' \t ', 'player name is empty'],
    ['a room that is too long', long(65), 'alice', 'room name is longer than 64'],
    ['a name that is too long', 'red', long(65), 'player name is longer than 64'],
    ['an inner newline', 'red', 'al\nice', 'control character'],
    ['an inner tab', 're\td', 'alice', 'control character'],
    ['a NUL', 'red', 'a\u0000lice', 'control character'],
    ['DEL', 'red', 'alice\u007f1', 'control character'],
  ])('%s', (_label, room, playerName, fragment) => {
    const result = validateRouteParams(room, playerName)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain(fragment)
      expect(result.message).toContain('/<room>/<player_name>')
    }
  })

  it('reports the room before the name when both are wrong', () => {
    const result = validateRouteParams('', '')
    expect(!result.ok && result.message).toContain('room name')
  })

  it('uses 64 as the limit', () => {
    expect(MAX_ROUTE_VALUE_LENGTH).toBe(64)
  })
})
