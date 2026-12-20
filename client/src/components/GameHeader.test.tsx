import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ConnectionStatus } from '../store/actions'
import { renderWithStore } from '../test/renderWithStore'
import { GameHeader } from './GameHeader'

// fireEvent, not userEvent: userEvent installs its own clipboard stub, which would hide these fakes.
const setClipboard = (clipboard: Partial<Clipboard> | undefined) =>
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true })

const renderHeader = (room: string | null, connection: ConnectionStatus = 'connected') =>
  renderWithStore(<GameHeader room={room} />, { session: { connection } })

const copyButton = () => screen.getByRole('button', { name: /^Copy room name/ })
const announcement = (container: HTMLElement) => container.querySelector('[aria-live="polite"]')

// Lets the clipboard promise settle inside act so React applies the state change.
const clickCopy = async () => {
  await act(async () => {
    fireEvent.click(copyButton())
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  setClipboard(undefined)
})

describe('GameHeader', () => {
  it('shows the game title as the page heading', () => {
    renderHeader(null)
    expect(screen.getByRole('heading', { level: 1, name: 'Red Tetris' })).toBeInTheDocument()
  })

  it('hides the room and connection status on pages without a room', () => {
    renderHeader(null)
    expect(screen.queryByText(/Room:/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('connection')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument()
  })

  it('shows the room name exactly as given', () => {
    renderHeader('Red Room/42')
    expect(screen.getByText('Red Room/42')).toBeInTheDocument()
  })

  it('keeps the full room name in a tooltip when a long name is cut short', () => {
    const longRoom = 'r'.repeat(64)
    renderHeader(longRoom)
    expect(screen.getByText(longRoom)).toHaveAttribute('title', longRoom)
  })

  it.each([
    ['connected', 'Live'],
    ['connecting', 'Connecting'],
    ['disconnected', 'Offline'],
  ] as const)('labels a %s connection as %s', (connection, label) => {
    renderHeader('red', connection)
    expect(screen.getByTestId('connection')).toHaveTextContent(label)
  })

  it('shows a disabled settings button that explains why', () => {
    renderHeader(null)
    const settings = screen.getByRole('button', { name: 'Settings (coming soon)' })
    expect(settings).toBeDisabled()
    expect(settings.parentElement).toHaveAttribute('title', 'Settings coming soon')
  })

  it('copies the room name and confirms, then returns to the idle label', async () => {
    vi.useFakeTimers()
    const writeText = vi.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })
    const { container } = renderHeader('red')
    expect(copyButton()).toHaveAccessibleName('Copy room name red')

    await clickCopy()

    expect(writeText).toHaveBeenCalledWith('red')
    expect(copyButton()).toHaveTextContent('Copied')
    expect(announcement(container)).toHaveTextContent('Copied')

    act(() => vi.advanceTimersByTime(1499))
    expect(copyButton()).toHaveTextContent('Copied')
    act(() => vi.advanceTimersByTime(1))
    expect(copyButton()).toHaveTextContent('Copy')
    expect(copyButton()).not.toHaveTextContent('Copied')
    expect(announcement(container)).toBeEmptyDOMElement()
  })

  it('reports a failure when the browser has no clipboard API', async () => {
    setClipboard(undefined)
    const { container } = renderHeader('red')

    await clickCopy()

    expect(copyButton()).toHaveTextContent('Copy failed')
    expect(announcement(container)).toHaveTextContent('Copy failed')
  })

  it('reports and logs a failure when the browser refuses the copy', async () => {
    const refusal = new Error('Permission denied')
    setClipboard({ writeText: vi.fn().mockRejectedValue(refusal) })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderHeader('red')

    await clickCopy()

    expect(copyButton()).toHaveTextContent('Copy failed')
    expect(log).toHaveBeenCalledWith('Copying the room name failed', refusal)
  })

  it('does not update after unmounting while the copy feedback is showing', async () => {
    vi.useFakeTimers()
    setClipboard({ writeText: vi.fn().mockResolvedValue(undefined) })
    const log = vi.spyOn(console, 'error')
    const { unmount } = renderHeader('red')

    await clickCopy()
    unmount()
    act(() => vi.advanceTimersByTime(2000))

    expect(vi.getTimerCount()).toBe(0)
    expect(log).not.toHaveBeenCalled()
  })
})
