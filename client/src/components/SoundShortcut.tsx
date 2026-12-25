import { useEffect, useState } from 'react'
import { useStore } from 'react-redux'
import { muteToggled } from '../store/actions'
import type { RootState } from '../store/store'
import { PANEL } from '../theme/ui'
import { MUTE_KEY } from './controls'

export const SOUND_MESSAGE_MS = 1500

const TEXT_FIELDS =
  'input:not([type="radio"]):not([type="range"]):not([type="checkbox"]), textarea, [contenteditable]'

const isTyping = (target: EventTarget | null) =>
  target instanceof Element && target.closest(TEXT_FIELDS) !== null

const isShortcut = (event: KeyboardEvent) =>
  event.key.toLowerCase() === MUTE_KEY &&
  !event.repeat &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.altKey &&
  !isTyping(event.target)

type Message = {
  readonly text: string
}

export function SoundShortcut() {
  const store = useStore<RootState>()
  const [message, setMessage] = useState<Message | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isShortcut(event)) return
      store.dispatch(muteToggled())
      setMessage({ text: store.getState().settings.muted ? 'Sound off' : 'Sound on' })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store])

  useEffect(() => {
    if (message === null) return
    const timer = setTimeout(() => setMessage(null), SOUND_MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <div
      aria-live="polite"
      data-testid="sound-message"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center"
    >
      {message !== null && (
        <p className={`${PANEL} px-4 py-2 font-sans text-sm font-semibold text-neutral-100`}>
          {message.text}
        </p>
      )}
    </div>
  )
}
