import type { Cell } from '../engine/types'

export type CellStyle = {
  readonly glyph: string
  readonly className: string
}

// Full class names are written out so Tailwind can see them at build time.
export const CELL_STYLE: Readonly<Record<Cell, CellStyle>> = {
  empty: { glyph: '', className: 'bg-crt-empty' },
  I: { glyph: '##', className: 'bg-piece-i text-crt-bg' },
  J: { glyph: '%%', className: 'bg-piece-j text-piece-t' },
  L: { glyph: '&&', className: 'bg-piece-l text-crt-bg' },
  O: { glyph: '[]', className: 'bg-piece-o text-crt-bg' },
  S: { glyph: '//', className: 'bg-piece-s text-crt-bg' },
  T: { glyph: '++', className: 'bg-piece-t text-crt-bg' },
  Z: { glyph: '::', className: 'bg-piece-z text-piece-t' },
  penalty: { glyph: '░░', className: 'bg-crt-garbage text-crt-garbage-mark' },
}
