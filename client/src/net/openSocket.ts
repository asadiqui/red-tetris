import type { ClientToServerEvents, ServerToClientEvents } from '@red-tetris/shared'
import { io, type Socket } from 'socket.io-client'
import type { RoomSocket } from './commands'

// Connects to the page's own origin; the Vite dev server forwards /socket.io to the
// game server. No automatic reconnection: the protocol has no rejoin, and a new
// connection would not belong to the room.
export const openGameSocket = (): RoomSocket => {
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({ reconnection: false })
  return socket
}
