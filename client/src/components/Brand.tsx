type BrandSize = 'header' | 'hero'

const LOGO_CELLS = [
  'col-start-2 row-start-1',
  'col-start-1 row-start-2',
  'col-start-2 row-start-2',
  'col-start-3 row-start-2',
]

const CELL_SIZE: Record<BrandSize, string> = {
  header: 'h-3.5 w-3.5 sm:h-4 sm:w-4',
  hero: 'h-7 w-7 sm:h-10 sm:w-10',
}

export function Logo({ size }: { readonly size: BrandSize }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 grid-rows-2 gap-0.5">
      {LOGO_CELLS.map((position) => (
        <div
          key={position}
          className={`${position} ${CELL_SIZE[size]} rounded-xs bg-crt-accent shadow-[0_0_8px_var(--color-crt-accent)]`}
        />
      ))}
    </div>
  )
}

export function Wordmark() {
  return (
    <span
      className={`font-display font-black uppercase italic tracking-tight text-5xl sm:text-7xl`}
    >
      <span className="bg-linear-to-b from-crt-text to-piece-j bg-clip-text text-transparent">
        Red
      </span>{' '}
      <span className="bg-linear-to-b from-white to-neutral-400 bg-clip-text text-transparent">
        Tetris
      </span>
    </span>
  )
}
