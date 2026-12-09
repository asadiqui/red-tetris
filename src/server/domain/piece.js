import { domainError } from './errors'
import { requireIdentifier, requireNonNegativeInteger } from './validation'

const PIECE_TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z']
const SPAWN_ORIGIN = Object.freeze({ x: 3, y: 0 })

export class Piece {
  constructor({ roundId, index, type, origin = SPAWN_ORIGIN, rotation = 0 }) {
    this.roundId = requireIdentifier(roundId, 'roundId')
    this.index = requireNonNegativeInteger(index, 'index')

    if (PIECE_TYPES.indexOf(type) === -1) {
      throw domainError('BAD_REQUEST', 'type must be an original Tetrimino type')
    }
    if (!origin || origin.x !== SPAWN_ORIGIN.x || origin.y !== SPAWN_ORIGIN.y || rotation !== 0) {
      throw domainError('BAD_REQUEST', 'A spawned piece must use origin (3, 0) and rotation 0')
    }

    this.type = type
    this.origin = Object.freeze({ x: SPAWN_ORIGIN.x, y: SPAWN_ORIGIN.y })
    this.rotation = 0
    Object.freeze(this)
  }

  toJSON() {
    return {
      roundId: this.roundId,
      index: this.index,
      type: this.type,
      origin: { x: this.origin.x, y: this.origin.y },
      rotation: this.rotation,
    }
  }
}

Piece.types = Object.freeze(PIECE_TYPES.slice())
