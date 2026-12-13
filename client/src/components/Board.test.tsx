import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BOARD_HEIGHT, BOARD_WIDTH } from '../engine/constants'
import type { BoardGrid, Cell } from '../engine/types'
import { Board } from './Board'

const emptyBoard = (): Cell[][] =>
  Array.from({ length: BOARD_HEIGHT }, () =>
    Array.from({ length: BOARD_WIDTH }, (): Cell => 'empty'),
  )

describe('Board', () => {
  it('renders one element per cell', () => {
    const { container } = render(<Board board={emptyBoard()} />)
    expect(container.querySelectorAll('[data-cell]')).toHaveLength(BOARD_WIDTH * BOARD_HEIGHT)
  })

  it('uses no table, canvas or svg', () => {
    const { container } = render(<Board board={emptyBoard()} />)
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })

  it('shows a glyph for pieces and penalty cells, and none for empty cells', () => {
    const board = emptyBoard()
    board[19][0] = 'T'
    board[19][1] = 'penalty'
    const { container } = render(<Board board={board as BoardGrid} />)
    const cells = container.querySelectorAll('[data-cell]')
    expect(cells[BOARD_WIDTH * 19]).toHaveTextContent('++')
    expect(cells[BOARD_WIDTH * 19 + 1]).toHaveTextContent('░░')
    expect(cells[0]).toBeEmptyDOMElement()
    expect(screen.getByTestId('board')).toHaveAttribute('aria-label', 'Game board')
  })
})
