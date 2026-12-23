import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ScorePanel } from './ScorePanel'

describe('ScorePanel', () => {
  it('shows your score with grouped thousands', () => {
    render(<ScorePanel score={12500} />)
    expect(screen.getByRole('region', { name: 'Your score' })).toBeInTheDocument()
    expect(screen.getByTestId('own-score')).toHaveTextContent('12,500')
  })

  it('shows 0 before any clear and announces changes politely', () => {
    render(<ScorePanel score={0} />)
    expect(screen.getByTestId('own-score')).toHaveTextContent(/^0$/)
    expect(screen.getByTestId('own-score')).toHaveAttribute('aria-live', 'polite')
  })
})
