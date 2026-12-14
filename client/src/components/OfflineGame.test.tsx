import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { describe, expect, it } from 'vitest'
import { createLocalPieceSource } from '../game/pieceSource'
import { initialPlayState } from '../store/play'
import { initialSessionState } from '../store/session'
import { makeStore, type RootState } from '../store/store'
import { alwaysPick } from '../test/pieces'
import { OfflineGame } from './OfflineGame'

const renderGame = (preloaded?: RootState) => {
  const store = makeStore(preloaded)
  const source = createLocalPieceSource(alwaysPick('T'))
  render(
    <Provider store={store}>
      <OfflineGame pieceSource={source} />
    </Provider>,
  )
  return store
}

const filledCells = () => document.querySelectorAll('[data-cell]:not([data-cell="empty"])')

describe('OfflineGame', () => {
  it('starts a local round on mount and shows the falling piece', async () => {
    const store = renderGame()
    await act(async () => {})
    expect(store.getState().play.roundId).toBe('local-1')
    expect(filledCells()).toHaveLength(4)
    expect(screen.queryByText('Game over')).toBeNull()
  })

  it('does not restart a round that is already running', async () => {
    const store = renderGame({
      session: initialSessionState,
      play: { ...initialPlayState, roundId: 'local-7' },
    })
    await act(async () => {})
    expect(store.getState().play.roundId).toBe('local-7')
  })

  it('shows game over after top-out and starts a new round on Play again', async () => {
    const store = renderGame({
      session: initialSessionState,
      play: { ...initialPlayState, roundId: 'local-3', toppedOut: true },
    })
    expect(screen.getByRole('status')).toHaveTextContent('Game over')
    await userEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(store.getState().play).toMatchObject({ roundId: 'local-4', toppedOut: false })
    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull()
  })
})
