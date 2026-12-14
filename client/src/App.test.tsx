import { render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { describe, expect, it } from 'vitest'
import { BOARD_HEIGHT, BOARD_WIDTH } from './engine/constants'
import { createLocalPieceSource } from './game/pieceSource'
import { makeStore } from './store/store'
import App from './App'

const renderApp = () =>
  render(
    <Provider store={makeStore()}>
      <App pieceSource={createLocalPieceSource()} />
    </Provider>,
  )

describe('App', () => {
  it('renders the title', () => {
    renderApp()
    expect(screen.getByRole('heading', { name: 'Red tetris' })).toBeInTheDocument()
  })

  it('renders a full board', () => {
    const { container } = renderApp()
    expect(container.querySelectorAll('[data-cell]')).toHaveLength(BOARD_WIDTH * BOARD_HEIGHT)
  })
})
