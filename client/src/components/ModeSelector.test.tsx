import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { modeChanged } from '../store/actions'
import { renderWithStore } from '../test/renderWithStore'
import { ModeDisplay, ModeSelector } from './ModeSelector'

const tiles = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-mode]')].map(
    ({ dataset }) => `${dataset.mode} ${dataset.chosen}`,
  )

describe('ModeDisplay', () => {
  it('shows the same tiles as the host, following the chosen mode', () => {
    const { container, store } = renderWithStore(<ModeDisplay legend="Mode" />)
    expect(tiles(container)).toEqual([
      'classic true',
      'increased_gravity false',
      'score_rush false',
    ])
    act(() => {
      store.dispatch(modeChanged({ mode: 'score_rush' }))
    })
    expect(tiles(container)).toEqual([
      'classic false',
      'increased_gravity false',
      'score_rush true',
    ])
  })
})

describe('ModeSelector', () => {
  it.each([
    ['classic', /^Score Rush/, 'score_rush'],
    ['score_rush', /^Fast/, 'increased_gravity'],
    ['score_rush', /^Classic/, 'classic'],
  ] as const)('from %s, asks the server for the clicked mode', (mode, name, chosen) => {
    const onChoose = vi.fn()
    renderWithStore(<ModeSelector legend="Mode" onChoose={onChoose} />, { session: { mode } })
    const radio = screen.getByRole('radio', { name })
    expect(radio).not.toBeChecked()
    fireEvent.click(radio)
    expect(onChoose).toHaveBeenCalledExactlyOnceWith(chosen)
  })

  it('offers every mode, without descriptions when compact', () => {
    renderWithStore(<ModeSelector legend="Next round" onChoose={vi.fn()} compact />, {
      session: { mode: 'score_rush' },
    })
    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => radio.closest('label')?.textContent)).toEqual([
      'Classic',
      'Fast',
      'Score Rush',
    ])
    expect(screen.getByRole('radio', { name: 'Score Rush' })).toBeChecked()
  })
})
