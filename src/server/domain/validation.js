import { domainError } from './errors'

const MAX_ROOM_OR_NAME_LENGTH = 64
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/

export const requireIdentifier = (value, label) => {
  if (typeof value !== 'string' || value.length === 0 || CONTROL_CHARACTERS.test(value)) {
    throw domainError('BAD_REQUEST', `${label} must be a non-empty string`)
  }
  return value
}

export const normalizeRoomOrName = (value, label) => {
  if (typeof value !== 'string' || CONTROL_CHARACTERS.test(value)) {
    throw domainError('BAD_REQUEST', `${label} must be a string without control characters`)
  }

  const normalized = value.trim()
  const length = Array.from(normalized).length
  if (length < 1 || length > MAX_ROOM_OR_NAME_LENGTH) {
    throw domainError('BAD_REQUEST', `${label} must contain 1 to ${MAX_ROOM_OR_NAME_LENGTH} characters`)
  }

  return normalized
}

export const requireNonNegativeInteger = (value, label) => {
  if (!Number.isInteger(value) || value < 0) {
    throw domainError('BAD_REQUEST', `${label} must be a non-negative integer`)
  }
  return value
}
