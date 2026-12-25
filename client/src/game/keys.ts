import type { UnknownAction } from '@reduxjs/toolkit'
import {
  hardDropped,
  movedLeft,
  movedRight,
  pauseToggled,
  rotated,
  softDropRequested,
} from '../store/actions'

export type KeyBinding = {
  readonly action: () => UnknownAction
  readonly repeats: boolean
}

const KEY_BINDINGS: ReadonlyMap<string, KeyBinding> = new Map([
  ['ArrowLeft', { action: movedLeft, repeats: true }],
  ['ArrowRight', { action: movedRight, repeats: true }],
  ['ArrowDown', { action: softDropRequested, repeats: true }],
  ['ArrowUp', { action: rotated, repeats: false }],
  [' ', { action: hardDropped, repeats: false }],
  ['p', { action: pauseToggled, repeats: false }],
  ['P', { action: pauseToggled, repeats: false }],
])

export const bindingForKey = (key: string): KeyBinding | null => KEY_BINDINGS.get(key) ?? null
