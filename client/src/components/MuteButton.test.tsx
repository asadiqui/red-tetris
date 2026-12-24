import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { renderWithStore } from '../test/renderWithStore'
import { GameHeader } from './GameHeader'
import { MuteButton } from './MuteButton'

describe('MuteButton', () => {
  it('mutes, then turns the sound back on', async () => {
    const { store } = renderWithStore(<MuteButton />)
    await userEvent.click(screen.getByRole('button', { name: 'Mute' }))
    expect(store.getState().settings.muted).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    expect(store.getState().settings.muted).toBe(false)
  })

  it.each([
    ['while playing, Space belongs to the hard drop', { roundId: 'r1' }, false],
    ['after a top-out, Space works again', { roundId: 'r1', toppedOut: true }, true],
    ['outside a round, Space works', { roundId: null }, true],
  ])('%s', async (_label, play, muted) => {
    const { store } = renderWithStore(<MuteButton />, { play })
    screen.getByRole('button').focus()
    await userEvent.keyboard(' ')
    expect(store.getState().settings.muted).toBe(muted)
  })

  it('drops focus after a mouse click, so Space cannot press it during a pause', async () => {
    const { store } = renderWithStore(<MuteButton />, {
      play: { roundId: 'r1', solo: true, paused: true },
    })
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).not.toHaveFocus()
    await userEvent.keyboard(' ')
    expect(store.getState().settings.muted).toBe(true)
  })

  it('keeps focus when pressed with the keyboard', async () => {
    renderWithStore(<MuteButton />)
    screen.getByRole('button').focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Unmute' })).toHaveFocus()
  })

  it('still answers Enter while playing', async () => {
    const { store } = renderWithStore(<MuteButton />, { play: { roundId: 'r1' } })
    screen.getByRole('button').focus()
    await userEvent.keyboard('{Enter}')
    expect(store.getState().settings.muted).toBe(true)
  })

  it.each([
    ['the landing page', null, 'idle'],
    ['a waiting room', 'red', 'waiting'],
    ['a running round', 'red', 'running'],
    ['a finished round', 'red', 'over'],
  ] as const)('is in the header on %s', (_label, room, phase) => {
    renderWithStore(
      <MemoryRouter>
        <GameHeader room={room} />
      </MemoryRouter>,
      { session: { phase } },
    )
    expect(screen.getByRole('button', { name: 'Mute' })).toBeInTheDocument()
  })
})
