import { NAV_BUTTON } from '../theme/ui'

const REPOSITORY_URL = 'https://github.com/belmqadem/red-tetris'

export function StarLink() {
  return (
    <a
      href={REPOSITORY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`${NAV_BUTTON} border border-neutral-800 bg-black/60 hover:border-crt-accent`}
    >
      <span aria-hidden="true" className="text-base leading-none text-amber-400">
        {'\u2605'}
      </span>
      <span>
        Give it a star on GitHub <span className="sr-only">(opens in a new tab)</span>
      </span>
    </a>
  )
}
