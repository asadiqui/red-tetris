import type { BonusMode } from '@red-tetris/shared'
import { useRef, type KeyboardEvent } from 'react'
import { MODE_TEXT, MODES } from './modeText'

type ModeTabsProps = {
  readonly selected: BonusMode
  readonly panelId: string
  readonly onSelect: (mode: BonusMode) => void
}

const targetIndex = (key: string, current: number): number | null => {
  switch (key) {
    case 'ArrowRight':
      return (current + 1) % MODES.length
    case 'ArrowLeft':
      return (current - 1 + MODES.length) % MODES.length
    case 'Home':
      return 0
    case 'End':
      return MODES.length - 1
    default:
      return null
  }
}

export function ModeTabs({ selected, panelId, onSelect }: ModeTabsProps) {
  const tabList = useRef<HTMLDivElement>(null)

  const onKeyDown = (event: KeyboardEvent) => {
    const index = targetIndex(event.key, MODES.indexOf(selected))
    if (index === null) return
    event.preventDefault()
    onSelect(MODES[index])
    tabList.current?.querySelectorAll<HTMLElement>('[role="tab"]')[index].focus()
  }

  return (
    <div
      ref={tabList}
      role="tablist"
      aria-label="Game mode"
      onKeyDown={onKeyDown}
      className="flex shrink-0 gap-1 rounded-lg border border-neutral-800 bg-black/40 p-1"
    >
      {MODES.map((mode) => {
        const active = mode === selected
        return (
          <button
            key={mode}
            id={`${panelId}-${mode}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(mode)}
            className={`flex-1 rounded-md px-2 py-1.5 whitespace-nowrap font-sans text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-crt-accent ${active ? 'bg-crt-accent text-black' : 'text-neutral-300 hover:text-crt-accent'}`}
          >
            {MODE_TEXT[mode].name}
          </button>
        )
      })}
    </div>
  )
}
