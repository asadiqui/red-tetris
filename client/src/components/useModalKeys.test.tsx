import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useModalKeys } from './useModalKeys'

function Modal({ onClose }: { readonly onClose: () => void }) {
  const { dialog, onKeyDown } = useModalKeys(onClose)
  return (
    <div onKeyDown={onKeyDown}>
      <div ref={dialog} role="dialog" aria-label="Test" tabIndex={-1}>
        <p>Some text</p>
        <button type="button">First</button>
        <button type="button" disabled>
          Disabled
        </button>
        <button type="button">Last</button>
      </div>
    </div>
  )
}

const button = (name: string) => screen.getByRole('button', { name })

describe('useModalKeys', () => {
  it('focuses the first control on open and wraps Tab in both directions', async () => {
    render(<Modal onClose={vi.fn()} />)
    expect(button('First')).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(button('Last')).toHaveFocus()
    await userEvent.tab()
    expect(button('First')).toHaveFocus()
    await userEvent.tab()
    expect(button('Last')).toHaveFocus()
  })

  it('does not scroll to the first control, which would cancel a slide-in', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    render(<Modal onClose={vi.fn()} />)
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
    focus.mockRestore()
  })

  it('still handles Escape and Shift+Tab after a click on plain text', async () => {
    const onClose = vi.fn()
    render(<Modal onClose={onClose} />)
    await userEvent.click(screen.getByText('Some text'))
    expect(screen.getByRole('dialog')).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(button('Last')).toHaveFocus()
    await userEvent.click(screen.getByText('Some text'))
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
  })
})
