import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { bindingForKey } from '../game/keys'
import { CONTROLS, MUTE_KEY } from './controls'
import { HowToPlay } from './HowToPlay'

describe('HowToPlay', () => {
  it('is a labelled modal dialog', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'How to play' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
  })

  it('lists only keys the game or the sound shortcut binds', () => {
    const gameKeys = CONTROLS.filter((control) => control.key !== MUTE_KEY)
    expect(gameKeys).toHaveLength(CONTROLS.length - 1)
    for (const control of gameKeys) expect(bindingForKey(control.key), control.key).not.toBeNull()
  })

  it('shows every control and the main rules', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    for (const control of CONTROLS) {
      expect(screen.getByText(control.action)).toBeInTheDocument()
    }
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('n \u2212 1 solid rows')
    expect(dialog).toHaveTextContent('last player still standing wins')
    expect(dialog).toHaveTextContent('case-sensitive')
  })

  it('highlights the points a player must not miss', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    const highlights = [...screen.getByRole('dialog').querySelectorAll('strong')].map(
      (element) => element.textContent,
    )
    expect(highlights).toEqual([
      'same pieces in the same order',
      'n \u2212 1 solid rows',
      'last player still standing wins',
      '40, 100, 300 or 1,200 points',
      'highest score wins',
      'ends when you top out, with no winner',
      'already started',
      'share the room code',
      'case-sensitive',
      'host starts the round',
    ])
  })

  it('explains Score Rush with other players: winner, levels and leaving', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(
      'In Score Rush with other players, the highest score wins, even after you top out',
    )
    expect(dialog).toHaveTextContent('Every 10 lines raise your level')
    expect(dialog).toHaveTextContent('Leaving gives up your score')
  })

  it('says a solo round has no winner, in every mode', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    const rules = screen.getAllByRole('listitem').map((item) => item.textContent)
    expect(rules).toContain('In every mode, a solo round ends when you top out, with no winner.')
    expect(rules.filter((rule) => rule?.includes('Score Rush'))).toEqual([
      expect.stringContaining('In Score Rush with other players, the highest score wins'),
    ])
  })

  it('says penalty rows cannot be cleared', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    expect(screen.getByRole('dialog')).toHaveTextContent('Solid rows can never be cleared.')
  })

  it('moves focus to Close when it opens', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
  })

  it.each([
    ['the Close button', () => fireEvent.click(screen.getByRole('button', { name: 'Close' }))],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
    ['a click on the backdrop', () => fireEvent.click(screen.getByRole('dialog').parentElement!)],
  ])('closes with %s', (_label, close) => {
    const onClose = vi.fn()
    render(<HowToPlay onClose={onClose} />)
    close()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('stays open on a click inside the panel', () => {
    const onClose = vi.fn()
    render(<HowToPlay onClose={onClose} />)
    fireEvent.click(screen.getByRole('heading', { name: 'Rules' }))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('keeps Tab inside the dialog', () => {
    render(<HowToPlay onClose={vi.fn()} />)
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    screen.getByRole('button', { name: 'Close' }).dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(true)
  })

  it('returns focus to the button that opened it', () => {
    function Opener() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open help
          </button>
          {open && <HowToPlay onClose={() => setOpen(false)} />}
        </>
      )
    }
    render(<Opener />)
    const opener = screen.getByRole('button', { name: 'Open help' })
    opener.focus()
    fireEvent.click(opener)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(opener).toHaveFocus()
  })
})
