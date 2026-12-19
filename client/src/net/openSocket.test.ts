import { describe, expect, it, vi } from 'vitest'

const { io, socket } = vi.hoisted(() => {
  const socket = { emit: () => {}, on: () => {}, disconnect: () => {} }
  return { socket, io: vi.fn(() => socket) }
})

vi.mock('socket.io-client', () => ({ io }))

const { openGameSocket } = await import('./openSocket')

describe('openGameSocket', () => {
  it('connects to the page origin with automatic reconnection off', () => {
    expect(openGameSocket()).toBe(socket)
    expect(io).toHaveBeenCalledWith({ reconnection: false })
  })

  it('opens a new socket on every call', () => {
    io.mockClear()
    openGameSocket()
    openGameSocket()
    expect(io).toHaveBeenCalledTimes(2)
  })
})
