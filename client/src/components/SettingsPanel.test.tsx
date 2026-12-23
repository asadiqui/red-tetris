import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PIECE_TYPES } from '../engine/types'
import { PALETTES, type Palette } from '../store/settings'
import { renderWithStore } from '../test/renderWithStore'
import { SettingsPanel } from './SettingsPanel'

const renderPanel = (palette: Palette = 'red', onClose = vi.fn()) => ({
  onClose,
  ...renderWithStore(<SettingsPanel onClose={onClose} />, { settings: { palette } }),
})

const radio = (name: RegExp) => screen.getByRole('radio', { name })

describe('SettingsPanel', () => {
  it('is a labelled modal dialog', () => {
    renderPanel()
    expect(screen.getByRole('dialog', { name: 'Settings' })).toHaveAttribute('aria-modal', 'true')
  })

  it('offers the three palettes as one radio group, with the current one checked', () => {
    renderPanel('vivid')
    expect(screen.getByRole('group', { name: 'Piece colours' })).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(radio(/^Red/)).not.toBeChecked()
    expect(radio(/Colorblind safe/)).not.toBeChecked()
    expect(radio(/Vivid/)).toBeChecked()
  })

  it('describes each palette in its accessible name', () => {
    renderPanel()
    expect(radio(/Colorblind safe/)).toHaveAccessibleName(/Okabe-Ito/)
  })

  it('applies a palette as soon as it is chosen', async () => {
    const { store } = renderPanel()
    await userEvent.click(radio(/Colorblind safe/))
    expect(store.getState().settings.palette).toBe('colorblind')
    expect(radio(/Colorblind safe/)).toBeChecked()
    expect(radio(/^Red/)).not.toBeChecked()
  })

  it('lets arrow keys move between palettes', async () => {
    const { store } = renderPanel()
    expect(radio(/^Red/)).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(store.getState().settings.palette).toBe('colorblind')
  })

  it('previews all seven pieces in each palette, whatever the page uses', () => {
    renderPanel('colorblind')
    for (const palette of PALETTES) {
      const preview = screen.getByTestId(`preview-${palette}`)
      expect(preview).toHaveAttribute('data-palette', palette)
      expect(
        [...preview.querySelectorAll('[data-cell]')].map((cell) => cell.getAttribute('data-cell')),
      ).toEqual([...PIECE_TYPES])
    }
  })

  it('says the choice is saved in this browser', () => {
    renderPanel()
    expect(screen.getByRole('dialog')).toHaveTextContent('saved in this browser')
  })

  it('closes with the Close button, Escape or a click outside, not a click inside', async () => {
    const { onClose } = renderPanel()
    await userEvent.click(screen.getByRole('heading', { name: 'Settings' }))
    expect(onClose).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await userEvent.keyboard('{Escape}')
    fireEvent.click(screen.getByRole('dialog').parentElement!)
    expect(onClose).toHaveBeenCalledTimes(3)
  })

  it('keeps Tab inside the dialog in both directions', async () => {
    renderPanel('vivid')
    expect(radio(/Vivid/)).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    await userEvent.tab()
    expect(radio(/Vivid/)).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(radio(/Vivid/)).toHaveFocus()
  })

  it('gives focus back to the button that opened it', () => {
    const opener = document.createElement('button')
    document.body.append(opener)
    opener.focus()
    const { unmount } = renderPanel()
    expect(opener).not.toHaveFocus()
    unmount()
    expect(opener).toHaveFocus()
    opener.remove()
  })
})
