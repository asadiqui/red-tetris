import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { member } from '../test/renderWithStore'
import { Arena } from './Arena'

const players = (count: number) =>
  Array.from({ length: count }, (_, index) => member(`p${index + 1}`, `P${index + 1}`))

const namesOn = (side: 'left' | 'right') => {
  const region = screen.queryByRole('region', { name: `Opponents, ${side}` })
  return region === null
    ? []
    : within(region)
        .getAllByTestId('opponent')
        .map((card) => card.querySelector('[title]')?.textContent)
}

const renderArena = (count: number, withNext = true) =>
  render(
    <Arena
      board={<div data-testid="board" />}
      next={withNext ? <p>next piece</p> : undefined}
      opponents={players(count)}
      roundRunning
    />,
  )

describe('Arena', () => {
  it.each([
    [1, ['P1'], []],
    [2, ['P1'], ['P2']],
    [3, ['P1', 'P3'], ['P2']],
    [4, ['P1', 'P3'], ['P2', 'P4']],
  ])('places %i opponents around the board, the odd one on the left', (count, left, right) => {
    renderArena(count)
    expect({ left: namesOn('left'), right: namesOn('right') }).toEqual({ left, right })
  })

  it('says solo, with no opponent lists, when nobody else plays', () => {
    renderArena(0)
    expect(
      within(screen.getByRole('region', { name: 'Opponents' })).getByText('Playing solo'),
    ).toBeInTheDocument()
    expect(screen.queryAllByTestId('opponent')).toHaveLength(0)
  })

  it('shows the board and the next piece', () => {
    renderArena(2)
    expect(screen.getByTestId('board')).toBeInTheDocument()
    expect(screen.getByText('next piece')).toBeInTheDocument()
  })

  it('shows the score panel under the next piece', () => {
    render(
      <Arena
        board={<div />}
        next={<p>next piece</p>}
        score={<p>your score</p>}
        opponents={players(1)}
        roundRunning
      />,
    )
    const next = screen.getByText('next piece')
    const score = screen.getByText('your score')
    expect(next.compareDocumentPosition(score) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(next.closest('[data-testid="cyber-frame"]')).not.toBe(
      score.closest('[data-testid="cyber-frame"]'),
    )
  })

  it('shows no score panel without the next piece', () => {
    render(<Arena board={<div />} score={<p>your score</p>} opponents={[]} roundRunning />)
    expect(screen.queryByText('your score')).toBeNull()
  })

  it('leaves out the next-piece panel when it has none', () => {
    renderArena(2, false)
    expect(screen.queryByText('next piece')).toBeNull()
    expect(screen.getAllByTestId('cyber-frame')).toHaveLength(2)
  })

  it('keeps the board first in reading order', () => {
    renderArena(4)
    const arena = screen.getByTestId('arena')
    expect(arena.firstElementChild).toContainElement(screen.getByTestId('board'))
  })
})
