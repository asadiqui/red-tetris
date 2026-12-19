import { DomainError } from './domain-error.js'

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/
const MAX_OPAQUE_ID_LENGTH = 64

export function validateOpaqueId(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_OPAQUE_ID_LENGTH || CONTROL_CHARACTERS.test(value)) {
    throw new DomainError('BAD_REQUEST', `${field} must contain 1–64 characters without control characters`)
  }
  return value
}

export function normalizeRoomValue(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new DomainError('BAD_REQUEST', `${field} must be a string`)
  }
  const normalized = value.trim()
  if (normalized.length < 1 || normalized.length > 64 || CONTROL_CHARACTERS.test(normalized)) {
    throw new DomainError('BAD_REQUEST', `${field} must contain 1–64 characters without control characters`)
  }
  return normalized
}

export function validateRoundIndex(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new DomainError('BAD_REQUEST', 'Piece index must be a non-negative safe integer')
  }
  return value as number
}
