import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CyberFrame } from './CyberFrame'

describe('CyberFrame', () => {
  it('renders its children inside the frame', () => {
    render(
      <CyberFrame>
        <p>Inside</p>
      </CyberFrame>,
    )
    expect(screen.getByTestId('cyber-frame')).toContainElement(screen.getByText('Inside'))
  })

  it('uses smaller corner cuts when small', () => {
    render(<CyberFrame size="small">x</CyberFrame>)
    expect(screen.getByTestId('cyber-frame')).toHaveClass('cyber-frame-sm')
  })

  it('uses the large corner cuts by default', () => {
    render(<CyberFrame>x</CyberFrame>)
    expect(screen.getByTestId('cyber-frame')).not.toHaveClass('cyber-frame-sm')
  })

  it('uses no table, canvas or svg', () => {
    const { container } = render(<CyberFrame>x</CyberFrame>)
    expect(container.querySelector('table, canvas, svg')).toBeNull()
  })
})
