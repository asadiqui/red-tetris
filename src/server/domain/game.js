import { domainError } from './errors'
import { normalizeRoomOrName, requireIdentifier } from './validation'
import { Player } from './player'
import { Piece } from './piece'

const PHASES = Object.freeze({
  WAITING: 'waiting',
  RUNNING: 'running',
  OVER: 'over',
})

const GAME_OVER_REASONS = ['last_player', 'no_active_players', 'solo_top_out']

export class Game {
  constructor(room) {
    this.room = normalizeRoomOrName(room, 'room')
    this._players = []
    this._host = null
    this._phase = PHASES.WAITING
    this._roundId = null
    this._winner = null
    this._winnerReason = null
    this._pieceSequence = []
  }

  get players() {
    return this._players.slice()
  }

  get host() {
    return this._host
  }

  get phase() {
    return this._phase
  }

  get roundId() {
    return this._roundId
  }

  get winner() {
    return this._winner
  }

  get winnerReason() {
    return this._winnerReason
  }

  get pieces() {
    return this._pieceSequence.slice()
  }

  get activePlayers() {
    return this._players.filter(player => player.active && player.connected)
  }

  addPlayer(player) {
    if (!(player instanceof Player)) {
      throw domainError('BAD_REQUEST', 'player must be a Player instance')
    }
    if (this._phase === PHASES.RUNNING) {
      throw domainError('ROOM_LOCKED', 'Players cannot join a running round')
    }
    if (this._players.some(member => member.playerId === player.playerId || member.socketId === player.socketId)) {
      throw domainError('ALREADY_JOINED', 'Player or socket already belongs to this room')
    }

    player._attachToRoom(this.room)
    this._players.push(player)
    if (this._host === null) {
      this._assignHost(player)
    }
    return player
  }

  removePlayer(playerId) {
    const index = this._players.findIndex(player => player.playerId === playerId)
    if (index === -1) {
      return null
    }

    const [player] = this._players.splice(index, 1)
    const wasHost = this._host === player
    player._markDisconnected()
    if (wasHost) {
      this._assignHost(this._players.find(member => member.connected) || null)
    }
    return player
  }

  eliminatePlayer(playerId) {
    if (this._phase !== PHASES.RUNNING) {
      throw domainError('GAME_NOT_RUNNING', 'Players can only be eliminated during a running round')
    }
    const player = this._players.find(member => member.playerId === playerId)
    if (!player) {
      throw domainError('NOT_IN_ROOM', 'Player does not belong to this room')
    }
    if (!player.active) {
      return null
    }

    player._markEliminated()
    return player
  }

  startRound(roundId) {
    if (this._phase !== PHASES.WAITING) {
      throw domainError('GAME_ALREADY_RUNNING', 'A round can only start from waiting')
    }
    this._beginRound(roundId)
  }

  restartRound(roundId) {
    if (this._phase !== PHASES.OVER) {
      throw domainError('GAME_NOT_OVER', 'A round can only restart after game over')
    }
    this._beginRound(roundId)
  }

  finishRound(winnerPlayerId, reason) {
    if (this._phase !== PHASES.RUNNING) {
      throw domainError('GAME_NOT_RUNNING', 'Only a running round can finish')
    }
    if (GAME_OVER_REASONS.indexOf(reason) === -1) {
      throw domainError('BAD_REQUEST', 'reason must be a protocol game-over reason')
    }
    if ((reason === 'last_player') !== (winnerPlayerId !== null)) {
      throw domainError('BAD_REQUEST', 'last_player requires a winner; other game-over reasons do not')
    }
    const activePlayers = this.activePlayers
    if (reason === 'last_player' && activePlayers.length !== 1) {
      throw domainError('BAD_REQUEST', 'last_player requires exactly one active player')
    }
    if (reason === 'no_active_players' && activePlayers.length !== 0) {
      throw domainError('BAD_REQUEST', 'no_active_players requires an empty active roster')
    }
    if (reason === 'solo_top_out' && (this._players.length !== 1 || activePlayers.length !== 0)) {
      throw domainError('BAD_REQUEST', 'solo_top_out requires one eliminated room member')
    }

    if (winnerPlayerId === null) {
      this._winner = null
    }
    else {
      this._winner = this._players.find(
        player => player.playerId === winnerPlayerId && player.active && player.connected,
      )
      if (!this._winner) {
        throw domainError('BAD_REQUEST', 'winner must be an active player in this room')
      }
    }

    this._winnerReason = reason
    this._phase = PHASES.OVER
    return this._winner
  }

  appendPiece(piece) {
    if (this._phase !== PHASES.RUNNING) {
      throw domainError('GAME_NOT_RUNNING', 'Pieces can only be sequenced during a running round')
    }
    if (!(piece instanceof Piece)) {
      throw domainError('BAD_REQUEST', 'piece must be a Piece instance')
    }
    if (piece.roundId !== this._roundId) {
      throw domainError('ROUND_MISMATCH', 'Piece belongs to another round')
    }
    if (piece.index !== this._pieceSequence.length) {
      throw domainError('PIECE_INDEX_MISMATCH', 'Piece index must be the next sequence index')
    }

    this._pieceSequence.push(piece)
    return piece
  }

  _beginRound(roundId) {
    requireIdentifier(roundId, 'roundId')
    if (this._players.length === 0) {
      throw domainError('BAD_REQUEST', 'A room needs at least one connected player to start')
    }
    if (roundId === this._roundId) {
      throw domainError('BAD_REQUEST', 'Each round must use a new roundId')
    }

    this._roundId = roundId
    this._phase = PHASES.RUNNING
    this._winner = null
    this._winnerReason = null
    this._pieceSequence = []
    this._players.forEach(player => player._resetForRound())
  }

  _assignHost(player) {
    this._players.forEach(member => member._setHost(member === player))
    this._host = player
  }
}

Game.phases = PHASES
