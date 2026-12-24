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
