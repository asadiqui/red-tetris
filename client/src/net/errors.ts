import type { ClientError } from '../store/actions'

// A command could not finish because its socket closed first.
export class ConnectionClosedError extends Error {
  constructor() {
    super('The connection to the game server is closed')
    this.name = 'ConnectionClosedError'
  }
}

// The server answered a command with { ok: false, error }.
export class CommandFailedError extends Error {
  readonly error: ClientError

  constructor(error: ClientError) {
    super(`${error.code}: ${error.message}`)
    this.name = 'CommandFailedError'
    this.error = error
  }
}
