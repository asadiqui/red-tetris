import { act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { modeChanged } from '../store/actions'
import { renderWithStore } from '../test/renderWithStore'
import { ModeDisplay } from './ModeSelector'

const tiles = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-mode]')].map(
    ({ dataset }) => `${dataset.mode} ${dataset.chosen}`,
  )

describe('ModeDisplay', () => {
  it('shows the same tiles as the host, following the chosen mode', () => {
    const { container, store } = renderWithStore(<ModeDisplay legend="Mode" />)
    expect(tiles(container)).toEqual(['classic true', 'increased_gravity false'])
    act(() => {
      store.dispatch(modeChanged({ mode: 'increased_gravity' }))
    })
    expect(tiles(container)).toEqual(['classic false', 'increased_gravity true'])
  })

  it('still shows a chosen mode that hosts are not offered yet', () => {
    const { container } = renderWithStore(<ModeDisplay legend="Mode" />, {
      session: { mode: 'score_rush' },
    })
    expect(tiles(container)).toEqual([
      'classic false',
      'increased_gravity false',
      'score_rush true',
    ])
  })
})
