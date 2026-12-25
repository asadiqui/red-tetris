import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { NAV_BUTTON } from '../theme/ui'

export type HeaderPanel = 'leaderboard' | 'help' | 'settings'

type HeaderMenuProps = {
  readonly openPanel: HeaderPanel | null
  readonly onOpen: (panel: HeaderPanel) => void
}

const ITEMS: readonly { readonly panel: HeaderPanel; readonly label: string }[] = [
  { panel: 'leaderboard', label: 'Leaderboard' },
  { panel: 'help', label: 'How to play' },
  { panel: 'settings', label: 'Settings' },
]

export function HeaderMenu({ openPanel, onOpen }: HeaderMenuProps) {
  const [expanded, setExpanded] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!expanded) return
    const onPointerDown = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) setExpanded(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [expanded])

  const collapse = () => {
    if (!expanded) return
    toggle.current?.focus()
    setExpanded(false)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') collapse()
  }

  const onBlur = (event: FocusEvent) => {
    const next = event.relatedTarget
    if (next !== null && !event.currentTarget.contains(next)) setExpanded(false)
  }

  const choose = (panel: HeaderPanel) => {
    collapse()
    onOpen(panel)
  }

  return (
    <nav
      ref={nav}
      aria-label="Game menu"
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      className="relative shrink-0"
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={expanded}
        aria-controls="header-menu"
        onClick={() => setExpanded(!expanded)}
        className={`${NAV_BUTTON} md:hidden`}
      >
        Menu
      </button>
      <ul
        id="header-menu"
        className={`${expanded ? 'flex' : 'hidden'} absolute top-full right-0 mt-1 min-w-44 flex-col rounded-lg border border-neutral-800 bg-neutral-950 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.7)] md:static md:mt-0 md:flex md:min-w-0 md:flex-row md:gap-1 md:border-0 md:bg-transparent md:p-0 md:shadow-none`}
      >
        {ITEMS.map(({ panel, label }) => (
          <li key={panel}>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={openPanel === panel}
              onClick={() => choose(panel)}
              className={`${NAV_BUTTON} w-full justify-start md:justify-center`}
            >
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
