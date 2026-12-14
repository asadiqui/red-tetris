import { describe, expect, it, vi } from 'vitest'
import { roundStarted } from '../store/actions'
import { makeStore } from '../store/store'
import { alwaysPick } from '../test/pieces'
import { createGameController } from './controller'
import { createLocalPieceSource } from './pieceSource'

const setup = () => {
  const store = makeStore()
  const source = vi.fn(createLocalPieceSource(alwaysPick('O')))
  const onError = vi.fn()
  const controller = createGameController(store, source, onError)
  return { store, source, onError, controller }
}

describe('createGameController', () => {
  it('does nothing before a round starts', () => {
    const { store, source, controller } = setup()
    const before = store.getState()
    controller.start()
    controller.step()
    expect(controller.handleKey('ArrowLeft', false)).toBe(false)
    expect(store.getState()).toBe(before)
    expect(source).not.toHaveBeenCalled()
  })

  it('does nothing once stopped, even with a round running', async () => {
    const { store, source, controller } = setup()
    store.dispatch(roundStarted({ roundId: 'r1', players: [] }))
    controller.stop()
    const before = store.getState()
    controller.start()
    controller.step()
    expect(controller.handleKey(' ', false)).toBe(false)
    await Promise.resolve()
    expect(store.getState()).toBe(before)
    expect(source).not.toHaveBeenCalled()
  })

  it('spawns on a step when no piece is falling and pieces are buffered', async () => {
    const { store, controller } = setup()
    store.dispatch(roundStarted({ roundId: 'r1', players: [] }))
    controller.start()
    await vi.waitFor(() => expect(store.getState().play.piece).not.toBeNull())
    controller.handleKey(' ', false)
    expect(store.getState().play.piece).toMatchObject({ y: 0 })
  })
})
