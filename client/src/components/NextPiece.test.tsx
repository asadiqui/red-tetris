import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PIECE_TYPES } from '../engine/types'
import { NextPiece } from './NextPiece'

const cellsOf = (container: HTMLElement) => [...container.querySelectorAll('[data-cell]')]
const filled = (container: HTMLElement) =>
  cellsOf(container).flatMap((cell, index) =>
    cell.getAttribute('data-cell') === 'empty' ? [] : [index],
  )

describe('NextPiece', () => {
  it('draws the piece in its spawn rotation inside a 4x4 frame', () => {
    const { container } = render(<NextPiece type="T" />)
    expect(cellsOf(container)).toHaveLength(16)
    // T at rotation 0: one cell on row 0, three on row 1.
    expect(filled(container)).toEqual([1, 4, 5, 6])
    expect(screen.getByRole('img', { name: 'Next piece: T' })).toBeInTheDocument()
  })

  it.each(PIECE_TYPES)('fills exactly four cells of type %s', (type) => {
    const { container } = render(<NextPiece type={type} />)
    expect(container.querySelectorAll(`[data-cell="${type}"]`)).toHaveLength(4)
  })

  it('shows an empty frame before any piece is buffered', () => {
    const { container } = render(<NextPiece type={null} />)
    expect(filled(container)).toEqual([])
    expect(screen.getByRole('img', { name: 'Next piece: not received yet' })).toBeInTheDocument()
  })

  it('uses no table, canvas or svg', () => {
    const { container } = render(<NextPiece type="I" />)
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })
})
