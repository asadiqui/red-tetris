import type { ErrorCode } from '@red-tetris/shared'

/** A domain failure that the transport layer can map to the frozen ack envelope. */
export class DomainError extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message)
    this.name = 'DomainError'
  }
}
