import type { Cell } from '../engine/types'

export type CellStyle = {
  readonly glyph: string
  readonly className: string
}

export const CELL_STYLE: Readonly<Record<Cell, CellStyle>> = {
  empty: { glyph: '', className: 'bg-crt-empty' },
  I: { glyph: '##', className: 'cell-block bg-piece-i text-crt-bg' },
  J: { glyph: '%%', className: 'cell-block bg-piece-j text-piece-t' },
  L: { glyph: '&&', className: 'cell-block bg-piece-l text-crt-bg' },
  O: { glyph: '[]', className: 'cell-block bg-piece-o text-crt-bg' },
  S: { glyph: '//', className: 'cell-block bg-piece-s text-crt-bg' },
  T: { glyph: '++', className: 'cell-block bg-piece-t text-crt-bg' },
  Z: { glyph: '::', className: 'cell-block bg-piece-z text-piece-t' },
  penalty: {
    glyph: '░░',
    className: 'cell-block cell-block-dim bg-crt-garbage text-crt-garbage-mark',
  },
}
