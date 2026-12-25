import type { BonusMode } from '@red-tetris/shared'
import { act, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { playerEliminated, playerLeft, scoreUpdated } from '../store/actions'
import type { SessionPlayer } from '../store/session'
import { member, renderWithStore } from '../test/renderWithStore'
import { RoundStatus } from './RoundStatus'

const me = (score: number, active = true) => member('me', 'Cara', { score, active })
const alice = (score: number, active = false) => member('alice', 'Alice', { score, active })
const bob = (score: number, active = false) => member('bob', 'Bob', { score, active })

type Options = {
  readonly mode?: BonusMode
  readonly toppedOut?: boolean
  readonly solo?: boolean
}

const show = (players: readonly SessionPlayer[], options: Options = {}) =>
  renderWithStore(<RoundStatus />, {
    session: {
      phase: 'running',
      roundId: 'r1',
      playerId: 'me',
      mode: options.mode ?? 'score_rush',
      players,
    },
    play: { roundId: 'r1', toppedOut: options.toppedOut ?? false, solo: options.solo ?? false },
  })

const OUT = 'You are out. Your score still counts.'
const OUT_WAITING = 'You are out. Waiting for the round to end.'

describe('RoundStatus', () => {
  it.each<[string, SessionPlayer[], Options, string | null]>([
    ['everyone is playing', [me(0), alice(900, true)], {}, null],
    ['two are left, you included', [me(0), alice(900, true), bob(4000)], {}, null],
    [
      'you are last and behind',
      [me(3500), alice(4300), bob(2100)],
      {},
      'Last one playing! Alice leads with 4,300. You need 800 more to win.',
    ],
    [
      'you are last and two share the lead',
      [me(3500), alice(4300), bob(4300)],
      {},
      'Last one playing! The best score is 4,300. You need 800 more to win.',
    ],
    ['you are last and level', [me(4300), alice(4300)], {}, null],
    ['you are last and ahead', [me(5000), alice(4300)], {}, null],
    ['you are last with nobody else in the room', [me(0)], {}, null],
    [
      'you are out, two still play',
      [me(10, false), alice(0, true), bob(0, true)],
      { toppedOut: true },
      OUT,
    ],
    [
      'you are out, one is behind the best',
      [me(4300, false), alice(3500, true), bob(2100)],
      { toppedOut: true },
      `${OUT} Alice needs 800 more to win.`,
    ],
    [
      'you are out before the server says so',
      [me(4300), alice(3500, true)],
      { toppedOut: true },
      `${OUT} Alice needs 800 more to win.`,
    ],
    ['the last player tops out while behind', [me(10), alice(3500)], { toppedOut: true }, OUT],
    ['a solo round is over for you', [me(10)], { toppedOut: true, solo: true }, OUT_WAITING],
    ['a solo round goes on', [me(10)], { solo: true }, null],
    ['Classic: you are last and behind', [me(0), alice(900)], { mode: 'classic' }, null],
    [
      'Classic: you are out',
      [me(0, false), alice(900, true)],
      { mode: 'classic', toppedOut: true },
      OUT_WAITING,
    ],
    [
      'Fast: you are out',
      [me(0, false), alice(900, true)],
      { mode: 'increased_gravity', toppedOut: true },
      OUT_WAITING,
    ],
  ])('%s', (_label, players, options, expected) => {
    show(players, options)
    if (expected === null) expect(screen.queryByRole('status')).toBeNull()
    else expect(screen.getByRole('status').textContent).toBe(expected)
  })

  it('follows the round: a top-out, a clear, then the leader leaving', () => {
    const { store } = show([me(1000), alice(4300, true), bob(2100)])
    const status = () => screen.queryByRole('status')?.textContent ?? null
    expect(status()).toBeNull()
    act(() => {
      store.dispatch(
        playerEliminated({
          roundId: 'r1',
          playerId: 'alice',
          playerName: 'Alice',
          reason: 'top_out',
        }),
      )
    })
    expect(status()).toContain('You need 3,300 more')
    act(() => {
      store.dispatch(scoreUpdated({ roundId: 'r1', playerId: 'me', totalScore: 1300 }))
    })
    expect(status()).toContain('You need 3,000 more')
    act(() => {
      store.dispatch(playerLeft({ playerId: 'alice', playerName: 'Alice', reason: 'leave' }))
    })
    expect(status()).toContain('Bob leads with 2,100. You need 800 more')
  })

  it('keeps room for the message in Score Rush, so the board does not move', () => {
    show([me(0), alice(0, true)])
    expect(screen.getByTestId('round-status')).toBeEmptyDOMElement()
  })
})
