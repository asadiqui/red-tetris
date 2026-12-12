import { afterEach, describe, expect, it } from 'vitest'
import { startGameServer } from './index.js'

describe('bootstrap HTTP server', () => {
  const active: ReturnType<typeof createGameServer>[] = []
  afterEach(async () => {
    await Promise.all(active.splice(0).map(({ io, httpServer }) => new Promise<void>((resolve) => {
      io.close(() => resolve())
      if (!httpServer.listening) resolve()
    })))
  })

  it('serves health and returns 404 for unknown paths', async () => {
    let onListening!: () => void
    const listening = new Promise<void>((resolve) => { onListening = resolve })
    const server = startGameServer(0, onListening)
    active.push(server)
    await listening
    const address = server.httpServer.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP listener')
    const base = `http://127.0.0.1:${address.port}`
    const health = await fetch(`${base}/health`)
    expect(health.status).toBe(200)
    expect(await health.json()).toEqual({ ok: true })
    expect((await fetch(`${base}/missing`)).status).toBe(404)
  })
})
