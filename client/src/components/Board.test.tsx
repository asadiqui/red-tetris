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

  it('shows no trail and no bump before a hard drop', () => {
    render(<Board board={emptyBoard()} />)
    expect(screen.queryByTestId('drop-trail')).toBeNull()
    expect(screen.getByTestId('cyber-frame').className).not.toContain('board-bump')
  })

  it('draws one trail per column, over the cells the piece passed through', () => {
    const trail = [
      { x: 4, y: 0, rows: 18 },
      { x: 5, y: 1, rows: 10 },
    ]
    const { container } = render(<Board board={emptyBoard()} hardDrop={{ count: 1, trail }} />)
    const [first, second] = screen.getAllByTestId('drop-trail')
    expect(first).toHaveStyle({ left: '40%', top: '0%', width: '10%', height: '90%' })
    expect(second).toHaveStyle({ left: '50%', top: '5%', width: '10%', height: '50%' })
    expect(container.querySelectorAll('[data-cell]')).toHaveLength(BOARD_WIDTH * BOARD_HEIGHT)
  })

  it('restarts the trail and the bump on each hard drop', () => {
    const trail = [{ x: 4, y: 0, rows: 18 }]
    const { rerender } = render(<Board board={emptyBoard()} hardDrop={{ count: 1, trail }} />)
    const firstTrail = screen.getByTestId('drop-trail')
    const firstBump = screen.getByTestId('cyber-frame').className
    rerender(<Board board={emptyBoard()} hardDrop={{ count: 2, trail }} />)
    expect(screen.getByTestId('drop-trail')).not.toBe(firstTrail)
    expect(screen.getByTestId('cyber-frame').className).not.toBe(firstBump)
  })

  it('bumps without a trail when the piece was already resting', () => {
    render(<Board board={emptyBoard()} hardDrop={{ count: 1, trail: [] }} />)
    expect(screen.queryByTestId('drop-trail')).toBeNull()
    expect(screen.getByTestId('cyber-frame').className).toContain('board-bump')
  })

  it('shows no line clear before one happens', () => {
    render(<Board board={emptyBoard()} />)
    expect(screen.queryByTestId('line-clear')).toBeNull()
  })

  it('draws one bar over each cleared row, without adding cells', () => {
    const lineClear = { count: 1, rows: [16, 18] }
    const { container } = render(<Board board={emptyBoard()} lineClear={lineClear} />)
    const [first, second, ...others] = screen.getAllByTestId('line-clear')
    expect(first).toHaveStyle({ top: '80%', height: '5%' })
    expect(second).toHaveStyle({ top: '90%', height: '5%' })
    expect(others).toEqual([])
    expect(container.querySelectorAll('[data-cell]')).toHaveLength(BOARD_WIDTH * BOARD_HEIGHT)
  })

  it('restarts the animation on the next clear, and not on other renders', () => {
    const lineClear = { count: 1, rows: [19] }
    const { rerender } = render(<Board board={emptyBoard()} lineClear={lineClear} />)
    const bar = screen.getByTestId('line-clear')
    rerender(<Board board={emptyBoard()} lineClear={lineClear} />)
    expect(screen.getByTestId('line-clear')).toBe(bar)
    rerender(<Board board={emptyBoard()} lineClear={{ count: 2, rows: [19] }} />)
    expect(screen.getByTestId('line-clear')).not.toBe(bar)
  })
})
