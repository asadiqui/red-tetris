import logoUrl from '../assets/red-tetris-logo.png'

// Decorative: the landing hero that shows it is aria-hidden.
export function Logo() {
  return (
    <img
      src={logoUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
      data-testid="logo-image"
      className="block h-28 w-28 select-none sm:h-36 sm:w-36"
    />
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
