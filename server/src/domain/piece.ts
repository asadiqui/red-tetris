import type { PieceDescriptor, PieceType } from '@red-tetris/shared'
import { DomainError } from './domain-error.js'
import { validateOpaqueId, validateRoundIndex } from './validation.js'

const PIECE_TYPES: readonly PieceType[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z']

/** Immutable server descriptor for a piece's shared-sequence spawn. */
export class Piece {
  readonly roundId: string
  readonly index: number
  readonly type: PieceType
  readonly origin: Readonly<{ x: 3; y: 0 }>
  readonly rotation = 0 as const

  constructor(descriptor: PieceDescriptor) {
    this.roundId = validateOpaqueId(descriptor.roundId, 'roundId')
    this.index = validateRoundIndex(descriptor.index)
    if (!PIECE_TYPES.includes(descriptor.type)) {
      throw new DomainError('BAD_REQUEST', 'Piece type must be one of I, J, L, O, S, T, or Z')
    }
    if (!descriptor.origin || descriptor.origin.x !== 3 || descriptor.origin.y !== 0) {
      throw new DomainError('BAD_REQUEST', 'Piece origin must be the agreed spawn coordinate (3, 0)')
    }
    if (descriptor.rotation !== 0) {
      throw new DomainError('BAD_REQUEST', 'Piece spawn rotation must be 0')
    }
    this.type = descriptor.type
    this.origin = Object.freeze({ x: 3, y: 0 })
    Object.freeze(this)
  }

  toDescriptor(): PieceDescriptor {
    return {
      roundId: this.roundId,
      index: this.index,
      type: this.type,
      origin: { x: this.origin.x, y: this.origin.y },
      rotation: this.rotation,
    }
  }
}
