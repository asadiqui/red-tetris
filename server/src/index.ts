import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@red-tetris/shared'
import { registerRoomHandlers, type PieceTypePicker } from './rooms.js'

export function createGameServer(
  createPlayerId: () => string = randomUUID,
  createRoundId: () => string = randomUUID,
  pickPieceType?: PieceTypePicker,
) {
  const httpServer = createServer((request, response) => {
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ ok: true }))
      return
    }
    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('Not found')
  })
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, { serveClient: false })
  registerRoomHandlers(io, createPlayerId, createRoundId, pickPieceType)
  return { httpServer, io }
}

export function parsePort(value: string | undefined) {
  if (value === undefined) return 3004
  if (!/^(0|[1-9]\d*)$/.test(value)) {
    throw new Error('PORT must be an integer from 0 through 65535')
  }
  const port = Number(value)
  if (port > 65535) throw new Error('PORT must be an integer from 0 through 65535')
  return port
}

export function startGameServer(
  port: number,
  onListening: () => void,
  onError: (error: Error) => void,
) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be an integer from 0 through 65535')
  }
  const gameServer = createGameServer()
  gameServer.httpServer.once('listening', onListening)
  gameServer.httpServer.once('error', onError)
  gameServer.httpServer.listen(port, '0.0.0.0')
  return gameServer
}
