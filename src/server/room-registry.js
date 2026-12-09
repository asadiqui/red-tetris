import { domainError } from './domain/errors'
import { Game } from './domain/game'
import { normalizeRoomOrName } from './domain/validation'
import { Player } from './domain/player'

export class RoomRegistry {
  constructor() {
    this._games = new Map()
    this._membersBySocket = new Map()
  }

  get size() {
    return this._games.size
  }

  get(room) {
    const roomName = normalizeRoomOrName(room, 'room')
    return this._games.get(roomName) || null
  }

  join({ room, playerId, playerName, socketId }) {
    if (this._membersBySocket.has(socketId)) {
      throw domainError('ALREADY_JOINED', 'Socket already belongs to a room')
    }

    const player = new Player({ playerId, playerName, socketId })
    const roomName = normalizeRoomOrName(room, 'room')
    let game = this._games.get(roomName)
    if (!game) {
      game = new Game(roomName)
    }

    const previousHost = game.host
    game.addPlayer(player)
    this._games.set(roomName, game)
    this._membersBySocket.set(socketId, { room: roomName, playerId })
    return { game, player, hostChanged: previousHost !== game.host }
  }

  getMembership(socketId) {
    const member = this._membersBySocket.get(socketId)
    if (!member) {
      throw domainError('NOT_IN_ROOM', 'Socket has not joined a room')
    }

    const game = this._games.get(member.room)
    const player = game && game.players.find(item => item.playerId === member.playerId)
    if (!player) {
      throw domainError('NOT_IN_ROOM', 'Socket room membership no longer exists')
    }

    return { game, player }
  }

  assertHost(socketId) {
    const membership = this.getMembership(socketId)
    if (membership.game.host !== membership.player) {
      throw domainError('HOST_ONLY', 'Only the current room host may perform this action')
    }
    return membership
  }

  leave(socketId) {
    const member = this._membersBySocket.get(socketId)
    if (!member) {
      throw domainError('NOT_IN_ROOM', 'Socket has not joined a room')
    }

    const game = this._games.get(member.room)
    const previousHost = game.host
    const player = game.removePlayer(member.playerId)
    this._membersBySocket.delete(socketId)

    const roomDeleted = game.players.length === 0
    if (roomDeleted) {
      this._games.delete(member.room)
    }

    return {
      game,
      player,
      room: member.room,
      hostChanged: previousHost !== game.host,
      roomDeleted,
    }
  }

  disconnect(socketId) {
    if (!this._membersBySocket.has(socketId)) {
      return null
    }
    return this.leave(socketId)
  }
}
