import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { COPY_FEEDBACK_MS, CopyButton } from './CopyButton'

// fireEvent, not userEvent: userEvent installs its own clipboard stub, which would hide these fakes.
const setClipboard = (clipboard: Partial<Clipboard> | undefined) =>
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true })

const renderButton = () =>
  render(<CopyButton text="7F3Q" label="Copy room code 7F3Q" className="" />)

const button = () => screen.getByRole('button', { name: 'Copy room code 7F3Q' })
const announcement = (container: HTMLElement) => container.querySelector('[aria-live="polite"]')

// Lets the clipboard promise settle inside act so React applies the state change.
const clickCopy = async () => {
  await act(async () => {
    fireEvent.click(button())
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  setClipboard(undefined)
})

describe('CopyButton', () => {
  it('copies the text, confirms, and returns to the idle label after the feedback time', async () => {
    vi.useFakeTimers()
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })
    const { container } = renderButton()
    expect(button()).toHaveTextContent('Copy')

    await clickCopy()

    expect(writeText).toHaveBeenCalledWith('7F3Q')
    expect(button()).toHaveTextContent('Copied')
    expect(button()).toHaveAccessibleName('Copy room code 7F3Q')
    expect(announcement(container)).toHaveTextContent('Copied')

    act(() => vi.advanceTimersByTime(COPY_FEEDBACK_MS - 1))
    expect(button()).toHaveTextContent('Copied')
    act(() => vi.advanceTimersByTime(1))
    expect(button()).not.toHaveTextContent('Copied')
    expect(announcement(container)).toBeEmptyDOMElement()
  })

  it('reports a failure when the browser has no clipboard API', async () => {
    setClipboard(undefined)
    const { container } = renderButton()

    await clickCopy()

    expect(button()).toHaveTextContent('Copy failed')
    expect(announcement(container)).toHaveTextContent('Copy failed')
  })

  it('reports and logs a failure when the browser refuses the copy', async () => {
    const refusal = new Error('Permission denied')
    setClipboard({ writeText: vi.fn().mockRejectedValue(refusal) })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderButton()

    await clickCopy()

    expect(button()).toHaveTextContent('Copy failed')
    expect(log).toHaveBeenCalledWith('Copying failed', refusal)
  })

  it('clears its timer when unmounted while the feedback is showing', async () => {
    vi.useFakeTimers()
    setClipboard({ writeText: vi.fn().mockResolvedValue(undefined) })
    const log = vi.spyOn(console, 'error')
    const { unmount } = renderButton()

    await clickCopy()
    unmount()

    expect(vi.getTimerCount()).toBe(0)
    expect(log).not.toHaveBeenCalled()
  })
})
