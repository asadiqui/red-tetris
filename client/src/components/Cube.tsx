import type { CSSProperties } from 'react'
import type { Cell } from './floatingPieces'

const FACES = ['front', 'back', 'left', 'right', 'top', 'bottom'] as const

export function Cube({ cell }: { readonly cell: Cell }) {
  const style = { '--x': cell[0], '--y': cell[1] } as CSSProperties
  return (
    <div className="bg3d-cube" style={style}>
      {FACES.map((face) => (
        <div key={face} className={`bg3d-face bg3d-face-${face}`} />
      ))}
    </div>
  )
}

type CubeStackProps = {
  readonly cells: readonly Cell[]
  readonly color: string
  readonly size: number
  readonly className: string
}

export function CubeStack({ cells, color, size, className }: CubeStackProps) {
  const columns = Math.max(...cells.map((cell) => cell[0])) + 1
  const rows = Math.max(...cells.map((cell) => cell[1])) + 1
  const style = {
    '--c': color,
    '--s': `${size}px`,
    width: columns * size,
    height: rows * size,
  } as CSSProperties
  return (
    <div
      aria-hidden="true"
      data-testid="cube-stack"
      className={`cube-stack ${className}`}
      style={style}
    >
      <div className="cube-stack-tilt">
        {cells.map((cell) => (
          <Cube key={`${cell[0]}-${cell[1]}`} cell={cell} />
        ))}
      </div>
    </div>
  )
}
