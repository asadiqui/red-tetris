import { startGameServer } from './index.js'

const port = Number(process.env.PORT ?? 3004)
startGameServer(port, () => {
  process.stdout.write(`Red Tetris server listening on ${port}\n`)
})
