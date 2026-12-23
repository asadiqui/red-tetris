import type { Cell } from '../engine/types'

export type CellStyle = {
  readonly glyph: string
  readonly className: string
}

export const CELL_STYLE: Readonly<Record<Cell, CellStyle>> = {
  empty: { glyph: '', className: 'bg-crt-empty' },
  I: { glyph: '##', className: 'cell-block bg-cell-i text-glyph-i' },
  J: { glyph: '%%', className: 'cell-block bg-cell-j text-glyph-j' },
  L: { glyph: '&&', className: 'cell-block bg-cell-l text-glyph-l' },
  O: { glyph: '[]', className: 'cell-block bg-cell-o text-glyph-o' },
  S: { glyph: '//', className: 'cell-block bg-cell-s text-glyph-s' },
  T: { glyph: '++', className: 'cell-block bg-cell-t text-glyph-t' },
  Z: { glyph: '::', className: 'cell-block bg-cell-z text-glyph-z' },
  penalty: {
    glyph: '░░',
    className: 'cell-block cell-block-dim bg-crt-garbage text-crt-garbage-mark',
  },
}
