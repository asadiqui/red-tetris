import type { CSSProperties } from 'react'
import { FLOATING_PIECES, type Cell, type FloatingPiece } from './floatingPieces'

const FACES = ['front', 'back', 'left', 'right', 'top', 'bottom'] as const

function Cube({ cell }: { readonly cell: Cell }) {
  const style = { '--x': cell[0], '--y': cell[1] } as CSSProperties
  return (
    <div className="bg3d-cube" style={style}>
      {FACES.map((face) => (
        <div key={face} className={`bg3d-face bg3d-face-${face}`} />
      ))}
    </div>
  )
}

function Piece({ piece }: { readonly piece: FloatingPiece }) {
  const style = {
    '--c': piece.color,
    '--s': `${piece.size}px`,
    left: piece.left,
    animationDuration: `${piece.duration}s`,
    animationDelay: `${piece.delay}s`,
    '--rest': piece.rest,
  } as CSSProperties
  return (
    <div className="bg3d-rise" style={style} data-testid="floating-piece">
      <div className={`bg3d-spin bg3d-spin-${piece.spin}`}>
        {piece.cells.map((cell) => (
          <Cube key={`${cell[0]}-${cell[1]}`} cell={cell} />
        ))}
      </div>
    </div>
  )
}

export function AnimatedBackground() {
  return (
    <div aria-hidden="true" className="bg3d" data-testid="animated-background">
      <div className="bg3d-glow" />
      <div className="bg3d-floor">
        <div className="bg3d-floor-lines" />
      </div>
      {FLOATING_PIECES.map((piece, index) => (
        <Piece key={index} piece={piece} />
      ))}
    </div>
  )
}
