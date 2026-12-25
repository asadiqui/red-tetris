import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LEAVE_CONFIRM_MS, LeaveButton } from './LeaveButton'

// Starts in a room page; the landing route shows a marker so tests can see the navigation.
const renderInRoom = (forfeits: boolean) =>
  render(
    <MemoryRouter initialEntries={['/red/alice']}>
      <Routes>
        <Route path="/" element={<p>landing page</p>} />
        <Route path="/:room/:name" element={<LeaveButton forfeits={forfeits} />} />
      </Routes>
    </MemoryRouter>,
  )

const leave = () => screen.getByRole('button', { name: /leave/i })

afterEach(() => vi.useRealTimers())

describe('LeaveButton', () => {
  it('goes to the landing page in one click when nothing is forfeited', () => {
    renderInRoom(false)
    fireEvent.click(leave())
    expect(screen.getByText('landing page')).toBeInTheDocument()
  })

  it('asks for a second click during a round, then leaves', () => {
    renderInRoom(true)
    fireEvent.click(leave())
    expect(leave()).toHaveTextContent('Leave and forfeit?')
    expect(screen.queryByText('landing page')).not.toBeInTheDocument()

    fireEvent.click(leave())
    expect(screen.getByText('landing page')).toBeInTheDocument()
  })

  it('drops focus on the first click so Space for hard drop cannot confirm it', () => {
    renderInRoom(true)
    leave().focus()
    expect(leave()).toHaveFocus()
    fireEvent.click(leave())
    expect(leave()).not.toHaveFocus()
  })

  it('disarms after the confirmation window', () => {
    vi.useFakeTimers()
    renderInRoom(true)
    fireEvent.click(leave())

    act(() => vi.advanceTimersByTime(LEAVE_CONFIRM_MS - 1))
    expect(leave()).toHaveTextContent('Leave and forfeit?')
    act(() => vi.advanceTimersByTime(1))
    expect(leave()).toHaveAccessibleName('Leave')

    // A single click after the window only arms it again.
    fireEvent.click(leave())
    expect(screen.queryByText('landing page')).not.toBeInTheDocument()
  })

  it('disarms when the round ends while armed', () => {
    const { rerender } = renderInRoom(true)
    fireEvent.click(leave())
    expect(leave()).toHaveTextContent('Leave and forfeit?')

    rerender(
      <MemoryRouter initialEntries={['/red/alice']}>
        <Routes>
          <Route path="/" element={<p>landing page</p>} />
          <Route path="/:room/:name" element={<LeaveButton forfeits={false} />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(leave()).toHaveAccessibleName('Leave')
  })
})
