import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithStore } from '../test/renderWithStore'
import { SOUND_MESSAGE_MS, SoundShortcut } from './SoundShortcut'

const setup = (settings = {}) =>
  renderWithStore(
    <>
      <SoundShortcut />
      <input aria-label="name" />
      <input type="radio" aria-label="radio" />
      <input type="range" aria-label="range" />
      <textarea aria-label="area" />
      <button type="button">button</button>
    </>,
    { settings },
  )

const message = () => screen.getByTestId('sound-message').textContent
const press = (init: KeyboardEventInit = {}, target: Element = document.body) =>
  fireEvent.keyDown(target, { key: 'm', ...init })

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('SoundShortcut', () => {
  it('turns the sound off and on, and says so', () => {
    const { store } = setup()
    expect(message()).toBe('')
    press()
    expect(store.getState().settings.muted).toBe(true)
    expect(message()).toBe('Sound off')
    press()
    expect(store.getState().settings.muted).toBe(false)
    expect(message()).toBe('Sound on')
  })

  it('works with Caps Lock', () => {
    const { store } = setup()
    press({ key: 'M' })
    expect(store.getState().settings.muted).toBe(true)
  })

  it('keeps the message for its full time after the last press', () => {
    setup()
    press()
    act(() => vi.advanceTimersByTime(SOUND_MESSAGE_MS - 1))
    press()
    act(() => vi.advanceTimersByTime(SOUND_MESSAGE_MS - 1))
    expect(message()).toBe('Sound on')
    act(() => vi.advanceTimersByTime(1))
    expect(message()).toBe('')
  })

  it.each([
    ['held down', { repeat: true }],
    ['with Ctrl', { ctrlKey: true }],
    ['with Cmd', { metaKey: true }],
    ['with Alt', { altKey: true }],
    ['another key', { key: 'n' }],
  ])('ignores M %s', (_label, init) => {
    const { store } = setup()
    press(init)
    expect(store.getState().settings.muted).toBe(false)
    expect(message()).toBe('')
  })

  it.each([
    ['textbox', 'name', false],
    ['textbox', 'area', false],
    ['radio', 'radio', true],
    ['slider', 'range', true],
    ['button', 'button', true],
  ])('with the focus in a %s (%s), toggles: %s', (role, name, toggles) => {
    const { store } = setup()
    press({}, screen.getByRole(role, { name }))
    expect(store.getState().settings.muted).toBe(toggles)
  })

  it('stops listening once removed', () => {
    const { store, unmount } = setup()
    unmount()
    press()
    expect(store.getState().settings.muted).toBe(false)
  })
})
