import type { PlayerSummary } from '@red-tetris/shared'
import { DomainError } from './domain-error.js'
import { normalizeRoomValue, validateOpaqueId } from './validation.js'

export interface PlayerOptions {
  playerId: string
  playerName: string
  room: string
}

/** Server-side identity and connection/round status for one room member. */
export class Player {
  readonly playerId: string
  readonly playerName: string
  readonly room: string
  #connected = true
  #active = true
  #host = false

  constructor(options: PlayerOptions) {
    this.playerId = validateOpaqueId(options.playerId, 'playerId')
    this.playerName = normalizeRoomValue(options.playerName, 'playerName')
    this.room = normalizeRoomValue(options.room, 'room')
  }

  get connected(): boolean {
    return this.#connected
  }

  get active(): boolean {
    return this.#active
  }

  get host(): boolean {
    return this.#host
  }

  /** Game owns host selection; disconnected players cannot be hosts. */
  setHost(isHost: boolean): void {
    if (isHost && !this.#connected) {
      throw new DomainError('BAD_REQUEST', 'A disconnected player cannot be host')
    }
    this.#host = isHost
  }

  /** Marks a connected member out for the current round; safe to repeat. */
  eliminate(): boolean {
    if (!this.#connected || !this.#active) return false
    this.#active = false
    return true
  }

  /** Disconnect also removes host and active status. */
  disconnect(): void {
    this.#connected = false
    this.#active = false
    this.#host = false
  }

  /** A new round reactivates connected members while preserving host assignment. */
  activateForRound(): void {
    if (this.#connected) this.#active = true
  }

  toSummary(): PlayerSummary {
    return { playerId: this.playerId, playerName: this.playerName }
  }
}
