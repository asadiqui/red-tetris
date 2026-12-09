import { domainError } from './errors'
import { normalizeRoomOrName, requireIdentifier } from './validation'

export class Player {
  constructor({ playerId, playerName, socketId }) {
    this.playerId = requireIdentifier(playerId, 'playerId')
    this.playerName = normalizeRoomOrName(playerName, 'playerName')
    this.socketId = requireIdentifier(socketId, 'socketId')
    this.room = null
    this.connected = true
    this.active = true
    this.spectrum = null
    this.spectrumSequence = 0
    this._host = false
  }

  get host() {
    return this._host
  }

  _attachToRoom(room) {
    if (this.room !== null || !this.connected) {
      throw domainError('ALREADY_JOINED', 'Player already belongs to a room')
    }
    this.room = room
  }

  _setHost(isHost) {
    this._host = Boolean(isHost)
  }

  _markDisconnected() {
    this.connected = false
    this.active = false
    this.room = null
    this._host = false
  }

  _resetForRound() {
    this.active = true
    this.spectrum = null
    this.spectrumSequence = 0
  }

  _markEliminated() {
    this.active = false
  }
}
