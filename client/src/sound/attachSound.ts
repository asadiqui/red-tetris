import type { AppStore } from '../store/store'
import type { SoundPlayer } from './player'
import { soundsFor } from './soundEvents'

const UNLOCK_EVENTS = ['pointerdown', 'keydown'] as const

const isButtonOrLink = (target: EventTarget | null) =>
  target instanceof Element && target.closest('button, a[href]') !== null

export const attachSound = (store: AppStore, player: SoundPlayer): (() => void) => {
  let previous = store.getState()
  const unsubscribe = store.subscribe(() => {
    const before = previous
    previous = store.getState()
    for (const name of soundsFor(before, previous)) player.play(name, previous.settings.volume)
  })
  const onClick = (event: MouseEvent) => {
    const { muted, volume } = store.getState().settings
    if (!muted && isButtonOrLink(event.target)) player.play('click', volume)
  }
  window.addEventListener('click', onClick, true)
  for (const event of UNLOCK_EVENTS) window.addEventListener(event, player.unlock, true)
  return () => {
    unsubscribe()
    window.removeEventListener('click', onClick, true)
    for (const event of UNLOCK_EVENTS) window.removeEventListener(event, player.unlock, true)
  }
}
