import { parsePort, startGameServer } from './index.js'

try {
  const port = parsePort(process.env.PORT)
  startGameServer(port, () => {
    process.stdout.write(`Red Tetris server listening on ${port}\n`)
  }, (error) => {
    process.stderr.write(`Failed to start Red Tetris server: ${error.message}\n`)
    process.exitCode = 1
  })
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  process.stderr.write(`Failed to start Red Tetris server: ${message}\n`)
  process.exitCode = 1
}
