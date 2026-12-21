import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Cube, CubeStack } from './Cube'

describe('Cube', () => {
  it('has six faces and sits at its cell', () => {
    const { container } = render(<Cube cell={[2, 1]} />)
    const cube = container.querySelector('.bg3d-cube') as HTMLElement
    expect(cube.querySelectorAll('.bg3d-face')).toHaveLength(6)
    expect(cube.style.getPropertyValue('--x')).toBe('2')
    expect(cube.style.getPropertyValue('--y')).toBe('1')
  })
})

describe('CubeStack', () => {
  const cells = [
    [2, 0],
    [0, 2],
    [1, 2],
  ] as const

  it('is decorative and hidden from assistive technology', () => {
    render(<CubeStack cells={cells} color="red" size={20} className="" />)
    expect(screen.getByTestId('cube-stack')).toHaveAttribute('aria-hidden', 'true')
  })

  it('draws one cube per cell', () => {
    render(<CubeStack cells={cells} color="red" size={20} className="" />)
    expect(screen.getByTestId('cube-stack').querySelectorAll('.bg3d-cube')).toHaveLength(3)
  })

  it('takes the size of its cells, so positioning places the whole stack', () => {
    render(<CubeStack cells={cells} color="red" size={20} className="" />)
    const stack = screen.getByTestId('cube-stack')
    expect(stack).toHaveStyle({ width: '60px', height: '60px' })
    expect(stack.style.getPropertyValue('--s')).toBe('20px')
    expect(stack.style.getPropertyValue('--c')).toBe('red')
  })

  it('uses no SVG or canvas', () => {
    const { container } = render(<CubeStack cells={cells} color="red" size={20} className="" />)
    expect(container.querySelector('svg, canvas, table')).toBeNull()
  })
})
