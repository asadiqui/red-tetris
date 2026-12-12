import { createServer } from 'node:http'
import { Server } from 'socket.io'

export function createGameServer() {
  const httpServer = createServer((request, response) => {
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ ok: true }))
      return
    }
    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('Not found')
  })
  const io = new Server(httpServer, { serveClient: false })
  return { httpServer, io }
}

export function startGameServer(port = Number(process.env.PORT ?? 3004), onListening = () => {}) {
  const gameServer = createGameServer()
  gameServer.httpServer.once('listening', onListening)
  gameServer.httpServer.listen(port, '0.0.0.0')
  return gameServer
}
