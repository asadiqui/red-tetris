import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '@red-tetris/shared'
import { createHttpHandler } from './http.js'
import { registerRoomHandlers, type PieceTypePicker } from './rooms.js'

const serverDirectory = dirname(fileURLToPath(import.meta.url))
export const DEFAULT_CLIENT_BUILD_DIRECTORY = resolve(serverDirectory, '../../client/dist')

export function createGameServer(
  createPlayerId: () => string = randomUUID,
  createRoundId: () => string = randomUUID,
  pickPieceType?: PieceTypePicker,
  clientBuildDirectory = DEFAULT_CLIENT_BUILD_DIRECTORY,
) {
  const httpServer = createServer(createHttpHandler(clientBuildDirectory))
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
