import { describe, expect, it } from 'vitest'
import { PIECE_TYPES } from '../engine/types'
import { alwaysPick } from '../test/pieces'
import { createLocalPieceSource, MAX_PIECE_REQUEST } from './pieceSource'

const request = (fromIndex: number, count: number, roundId = 'r1') => ({
  roundId,
  fromIndex,
  count,
})

describe('createLocalPieceSource', () => {
  it('returns descriptors in the protocol shape', async () => {
    const source = createLocalPieceSource(alwaysPick('T'))
    const { pieces } = await source(request(0, 2))
    expect(pieces).toEqual([
      { roundId: 'r1', index: 0, type: 'T', origin: { x: 3, y: 0 }, rotation: 0 },
      { roundId: 'r1', index: 1, type: 'T', origin: { x: 3, y: 0 }, rotation: 0 },
    ])
  })

  it('numbers pieces from fromIndex', async () => {
    const { pieces } = await createLocalPieceSource()(request(5, 3))
    expect(pieces.map((piece) => piece.index)).toEqual([5, 6, 7])
  })

  it('returns the same piece for the same round and index on every read', async () => {
    const source = createLocalPieceSource()
    const first = await source(request(0, 16))
    const overlap = await source(request(4, 8))
    expect(overlap.pieces).toEqual(first.pieces.slice(4, 12))
  })

  it('fills a gap when the first read starts past the end', async () => {
    const source = createLocalPieceSource()
    const later = await source(request(10, 2))
    const earlier = await source(request(0, 12))
    expect(earlier.pieces.slice(10)).toEqual(later.pieces)
  })

  it('keeps a separate sequence per round', async () => {
    const values = [0, 0.99]
    let call = 0
    const source = createLocalPieceSource(() => values[call++ % values.length])
    const one = await source(request(0, 1, 'r1'))
    const two = await source(request(0, 1, 'r2'))
    expect(one.pieces[0].type).toBe('I')
    expect(two.pieces[0].type).toBe('Z')
    expect((await source(request(0, 1, 'r1'))).pieces[0].type).toBe('I')
  })

  it.each(PIECE_TYPES.map((type, index) => [type, index / PIECE_TYPES.length] as const))(
    'can produce %s',
    async (type, value) => {
      const { pieces } = await createLocalPieceSource(() => value)(request(0, 1))
      expect(pieces[0].type).toBe(type)
    },
  )

  it('maps a value just below 1 to the last type', async () => {
    const { pieces } = await createLocalPieceSource(() => 0.999999)(request(0, 1))
    expect(pieces[0].type).toBe('Z')
  })

  it('returns fresh origin objects, so callers cannot alter the spawn constant', async () => {
    const { pieces } = await createLocalPieceSource()(request(0, 2))
    expect(pieces[0].origin).not.toBe(pieces[1].origin)
  })

  it.each([
    ['count 0', request(0, 0)],
    [`count ${MAX_PIECE_REQUEST + 1}`, request(0, MAX_PIECE_REQUEST + 1)],
    ['fractional count', request(0, 1.5)],
    ['negative fromIndex', request(-1, 1)],
    ['fractional fromIndex', request(0.5, 1)],
    ['NaN fromIndex', request(Number.NaN, 1)],
  ])('rejects %s', async (_label, invalid) => {
    await expect(createLocalPieceSource()(invalid)).rejects.toThrow(RangeError)
  })

  it(`accepts the full range of 1 to ${MAX_PIECE_REQUEST}`, async () => {
    const source = createLocalPieceSource()
    expect((await source(request(0, 1))).pieces).toHaveLength(1)
    expect((await source(request(0, MAX_PIECE_REQUEST))).pieces).toHaveLength(MAX_PIECE_REQUEST)
  })

  it.each([1, -0.1, Number.NaN])('rejects random() returning %s', async (value) => {
    await expect(createLocalPieceSource(() => value)(request(0, 1))).rejects.toThrow(RangeError)
  })
})
