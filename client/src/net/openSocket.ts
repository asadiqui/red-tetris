import type {
  BonusScoreClientToServerEvents as ClientToServerEvents,
  BonusScoreServerToClientEvents as ServerToClientEvents,
} from '@red-tetris/shared'
import { io, type Socket } from 'socket.io-client'
import type { RoomSocket } from './commands'

export const openGameSocket = (): RoomSocket => {
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({ reconnection: false })
  return socket
}
