import { useEffect, useRef, type KeyboardEvent } from 'react'

const TAB_STOPS =
  'button:not(:disabled), a[href], input:not(:disabled):not([type="radio"]), input[type="radio"]:checked, [tabindex="0"]'

export function useModalKeys(onClose: () => void) {
  const dialog = useRef<HTMLDivElement>(null)

  const tabStops = () => [...(dialog.current?.querySelectorAll<HTMLElement>(TAB_STOPS) ?? [])]

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.current?.querySelector<HTMLElement>(TAB_STOPS)?.focus({ preventScroll: true })
    return () => opener?.focus()
  }, [])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const stops = tabStops()
    const first = stops.at(0)
    const last = stops.at(-1)
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === dialog.current)) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  return { dialog, onKeyDown }
}
