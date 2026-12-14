import type { PieceRequestData, PieceRequestPayload } from '@red-tetris/shared'
import { SPAWN_ORIGIN, SPAWN_ROTATION } from '../engine/constants'
import { PIECE_TYPES, type PieceType } from '../engine/types'

export type PieceSource = (request: PieceRequestPayload) => Promise<PieceRequestData>

export const MIN_PIECE_REQUEST = 1
export const MAX_PIECE_REQUEST = 16

const assertValidRequest = ({ fromIndex, count }: PieceRequestPayload): void => {
  if (!Number.isInteger(fromIndex) || fromIndex < 0) {
    throw new RangeError(`fromIndex must be a non-negative integer, got ${fromIndex}`)
  }
  if (!Number.isInteger(count) || count < MIN_PIECE_REQUEST || count > MAX_PIECE_REQUEST) {
    throw new RangeError(
      `count must be an integer from ${MIN_PIECE_REQUEST} to ${MAX_PIECE_REQUEST}, got ${count}`,
    )
  }
}

const pickType = (random: () => number): PieceType => {
  const value = random()
  if (!(value >= 0 && value < 1)) {
    throw new RangeError(`random() must return a number in [0, 1), got ${value}`)
  }
  return PIECE_TYPES[Math.floor(value * PIECE_TYPES.length)]
}

// Offline stand-in for the server's piece:request, for tests and solo play.
// Like the server, it is a read by index: the same round and index always give the same piece.
export const createLocalPieceSource = (random: () => number = Math.random): PieceSource => {
  const sequences = new Map<string, PieceType[]>()

  return async (request) => {
    assertValidRequest(request)
    const { roundId, fromIndex, count } = request
    const sequence = sequences.get(roundId) ?? []
    sequences.set(roundId, sequence)
    while (sequence.length < fromIndex + count) sequence.push(pickType(random))

    return {
      pieces: sequence.slice(fromIndex, fromIndex + count).map((type, offset) => ({
        roundId,
        index: fromIndex + offset,
        type,
        origin: { ...SPAWN_ORIGIN },
        rotation: SPAWN_ROTATION,
      })),
    }
  }
}
