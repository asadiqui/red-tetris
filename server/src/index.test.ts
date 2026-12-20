import { afterEach, describe, expect, it } from 'vitest'
import { createServer } from 'node:http'
import { parsePort, startGameServer } from './index.js'

describe('bootstrap HTTP server', () => {
  const active: ReturnType<typeof startGameServer>[] = []
  const blockers: ReturnType<typeof createServer>[] = []
  afterEach(async () => {
    await Promise.all(active.splice(0).map(({ io, httpServer }) => new Promise<void>((resolve) => {
      io.close(() => resolve())
      if (!httpServer.listening) resolve()
    })))
    await Promise.all(blockers.splice(0).map((server) => new Promise<void>((resolve) => {
      if (!server.listening) return resolve()
      server.close(() => resolve())
    })))
  })

  it('uses and validates the configured port', () => {
    expect(parsePort(undefined)).toBe(3004)
    expect(parsePort('0')).toBe(0)
    expect(parsePort('65535')).toBe(65535)
    for (const invalid of ['', 'abc', '-1', '65536', '1.5']) {
      expect(() => parsePort(invalid)).toThrow('PORT must be an integer from 0 through 65535')
    }
    expect(() => startGameServer(Number.NaN, () => {}, () => {})).toThrow('PORT must be an integer from 0 through 65535')
  })

  it('serves health and lets the SPA handle unknown non-asset paths', async () => {
    let onListening!: () => void
    const listening = new Promise<void>((resolve) => { onListening = resolve })
    const server = startGameServer(0, onListening, () => {})
    active.push(server)
    await listening
    const address = server.httpServer.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP listener')
    const base = `http://127.0.0.1:${address.port}`
    const health = await fetch(`${base}/health`)
    expect(health.status).toBe(200)
    expect(await health.json()).toEqual({ ok: true })
    const fallback = await fetch(`${base}/missing`)
    expect([200, 503]).toContain(fallback.status)
    if (fallback.status === 200) {
      expect(fallback.headers.get('content-type')).toContain('text/html')
    }
  })

  it('reports a readable callback error when the port is already occupied', async () => {
    const blocker = createServer()
    blockers.push(blocker)
    await new Promise<void>((resolve, reject) => {
      blocker.once('error', reject)
      blocker.listen(0, '0.0.0.0', resolve)
    })
    const address = blocker.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP listener')

    let receiveError!: (error: Error) => void
    const failed = new Promise<Error>((resolve) => { receiveError = resolve })
    const gameServer = startGameServer(address.port, () => {}, receiveError)
    active.push(gameServer)
    const error = await failed
    expect((error as NodeJS.ErrnoException).code).toBe('EADDRINUSE')
  })
})
