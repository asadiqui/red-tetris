import { domainError } from './domain/errors'
import { RoomRegistry } from './room-registry'

const REQUEST_ID_CHARACTERS = /^[\u0000-\u001f\u007f-\u009f]$/
const MAX_REQUEST_ID_LENGTH = 64

const playerSummary = player => ({
  playerId: player.playerId,
  playerName: player.playerName,
  host: player.host,
  active: player.active,
})

const requirePayloadFields = (payload, fields) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw domainError('BAD_REQUEST', 'Payload must be an object')
  }
  const keys = Object.keys(payload).sort()
  const expected = fields.slice().sort()
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
    throw domainError('BAD_REQUEST', `Payload must contain exactly: ${expected.join(', ')}`)
  }
}

const validateRequestId = value => {
  if (typeof value !== 'string' || Array.from(value).length < 1 || Array.from(value).length > MAX_REQUEST_ID_LENGTH) {
    throw domainError('BAD_REQUEST', 'requestId must contain 1 to 64 characters')
  }
  if (Array.from(value).some(character => REQUEST_ID_CHARACTERS.test(character))) {
    throw domainError('BAD_REQUEST', 'requestId must not contain control characters')
  }
}

const fingerprint = (eventName, payload) => {
  const sortedPayload = Object.keys(payload).sort().reduce((result, key) => {
    result[key] = payload[key]
    return result
  }, {})
  return `${eventName}:${JSON.stringify(sortedPayload)}`
}

const errorResponse = error => ({
  ok: false,
  error: {
    code: error.code || 'BAD_REQUEST',
    message: error.message,
  },
})

const runAcknowledged = (cache, eventName, payload, acknowledgement, operation) => {
  if (typeof acknowledgement !== 'function') {
    return
  }

  let requestId
  try {
    requestId = payload && payload.requestId
    validateRequestId(requestId)
  }
  catch (error) {
    acknowledgement(errorResponse(error))
    return
  }

  const requestFingerprint = fingerprint(eventName, payload)
  const cached = cache.get(requestId)
  if (cached) {
    if (cached.fingerprint === requestFingerprint) {
      acknowledgement(cached.response)
    }
    else {
      acknowledgement(errorResponse(domainError('REQUEST_ID_REUSED', 'requestId was already used for another command')))
    }
    return
  }

  let response
  try {
    response = { ok: true, data: operation() }
  }
  catch (error) {
    response = errorResponse(error)
  }

  cache.set(requestId, { fingerprint: requestFingerprint, response })
  acknowledgement(response)
}

export const attachRoomEvents = (io, roomRegistry = new RoomRegistry()) => {
  io.on('connection', socket => {
    const requestCache = new Map()

    socket.on('room:join', (payload, acknowledgement) => {
      runAcknowledged(requestCache, 'room:join', payload, acknowledgement, () => {
        requirePayloadFields(payload, ['requestId', 'room', 'playerName'])
        const { game, player, hostChanged } = roomRegistry.join({
          room: payload.room,
          playerId: socket.id,
          playerName: payload.playerName,
          socketId: socket.id,
        })

        io.to(game.room).emit('room:playerJoined', { player: playerSummary(player) })
        socket.join(game.room)

        if (hostChanged) {
          io.to(game.room).emit('room:hostChanged', {
            playerId: game.host.playerId,
            playerName: game.host.playerName,
          })
        }

        return {
          room: game.room,
          player: playerSummary(player),
          phase: game.phase,
          roundId: game.roundId,
          players: game.players.map(member => ({ ...playerSummary(member), spectrum: member.spectrum })),
        }
      })
    })

    socket.on('room:leave', (payload, acknowledgement) => {
      runAcknowledged(requestCache, 'room:leave', payload, acknowledgement, () => {
        requirePayloadFields(payload, ['requestId'])
        const result = roomRegistry.leave(socket.id)
        socket.leave(result.room)

        io.to(result.room).emit('room:playerLeft', {
          playerId: result.player.playerId,
          playerName: result.player.playerName,
          reason: 'leave',
        })
        if (result.hostChanged && result.game.host) {
          io.to(result.room).emit('room:hostChanged', {
            playerId: result.game.host.playerId,
            playerName: result.game.host.playerName,
          })
        }

        return { room: result.room }
      })
    })

    socket.on('disconnect', () => {
      const result = roomRegistry.disconnect(socket.id)
      if (!result) {
        return
      }

      io.to(result.room).emit('room:playerLeft', {
        playerId: result.player.playerId,
        playerName: result.player.playerName,
        reason: 'disconnect',
      })
      if (result.hostChanged && result.game.host) {
        io.to(result.room).emit('room:hostChanged', {
          playerId: result.game.host.playerId,
          playerName: result.game.host.playerName,
        })
      }
    })
  })
}
