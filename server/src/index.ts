import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Server } from 'socket.io'
import { createHttpHandler } from './http.js'
import { DEFAULT_SERVER_LIMITS, registerRoomHandlers, type PieceTypePicker, type RuntimeClientEvents, type RuntimeServerEvents, type ServerLimits } from './rooms.js'
import { InMemoryScoreStore, JsonScoreStore, type ScoreStore } from './bonus/score-store.js'

const serverDirectory = dirname(fileURLToPath(import.meta.url))
export const DEFAULT_CLIENT_BUILD_DIRECTORY = resolve(serverDirectory, '../../client/dist')
export const DEFAULT_SCORE_FILE_PATH = resolve(serverDirectory, '../data/scores.json')

export function createGameServer(
  createPlayerId: () => string = randomUUID,
  createRoundId: () => string = randomUUID,
  pickPieceType?: PieceTypePicker,
  clientBuildDirectory = DEFAULT_CLIENT_BUILD_DIRECTORY,
  scoreStore: ScoreStore = new InMemoryScoreStore(),
  limits: Partial<ServerLimits> = {},
) {
  const httpServer = createServer(createHttpHandler(clientBuildDirectory, scoreStore))
  const io = new Server<RuntimeClientEvents, RuntimeServerEvents>(httpServer, { serveClient: false })
  registerRoomHandlers(io, scoreStore, createPlayerId, createRoundId, pickPieceType, {
    ...DEFAULT_SERVER_LIMITS,
    ...limits,
  })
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
  const scoreStore = new JsonScoreStore(process.env.RED_TETRIS_SCORE_FILE ?? DEFAULT_SCORE_FILE_PATH)
  const gameServer = createGameServer(undefined, undefined, undefined, DEFAULT_CLIENT_BUILD_DIRECTORY, scoreStore)
  gameServer.httpServer.once('listening', onListening)
  gameServer.httpServer.once('error', onError)
  gameServer.httpServer.listen(port, '0.0.0.0')
  return gameServer
}
