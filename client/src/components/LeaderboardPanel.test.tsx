import type { LeaderboardEntry } from '@red-tetris/shared'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LeaderboardPanel } from './LeaderboardPanel'

type Load = (signal: AbortSignal) => Promise<readonly LeaderboardEntry[]>

const entry = (playerName: string, score: number, change: Partial<LeaderboardEntry> = {}) => ({
  playerName,
  score,
  completedAt: '2026-12-22T12:00:00.000Z',
  mode: 'classic' as const,
  ...change,
})

// Each call waits until the test answers it.
const controlledLoad = () => {
  const calls: {
    signal: AbortSignal
    resolve: (entries: readonly LeaderboardEntry[]) => void
    reject: (error: Error) => void
  }[] = []
  const load = vi.fn<Load>(
    (signal) =>
      new Promise((resolve, reject) => {
        calls.push({ signal, resolve, reject })
      }),
  )
  return { load, calls }
}

const renderPanel = () => {
  const onClose = vi.fn()
  const { load, calls } = controlledLoad()
  const view = render(<LeaderboardPanel onClose={onClose} load={load} />)
  const answer = (entries: readonly LeaderboardEntry[]) =>
    act(async () => calls.at(-1)!.resolve(entries))
  const fail = () => act(async () => calls.at(-1)!.reject(new Error('HTTP 500')))
  return { onClose, load, calls, answer, fail, ...view }
}

const rows = () => screen.queryAllByTestId('leaderboard-entry')
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const setReducedMotion = (matches: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches })),
  )

let logged: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('LeaderboardPanel scores', () => {
  it('is a labelled modal dialog that loads as soon as it opens', () => {
    const { load } = renderPanel()
    expect(screen.getByRole('dialog', { name: 'Leaderboard' })).toHaveAttribute(
      'aria-modal',
      'true',
    )
    expect(load).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('Loading scores')
  })

  it('lists rank, name, score and date in the order the server sent', async () => {
    const { answer } = renderPanel()
    await answer([entry('Alice', 2400), entry('Bob', 1800), entry('Alice', 1800)])
    expect(rows().map((row) => row.textContent)).toEqual([
      '1AliceDec 22, 20262,400',
      '2BobDec 22, 20261,800',
      '3AliceDec 22, 20261,800',
    ])
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('gives only the top three ranks their own color', async () => {
    const { answer } = renderPanel()
    await answer([500, 400, 300, 200, 100].map((score) => entry('P', score)))
    const colors = rows().map((row, index) => within(row).getByText(String(index + 1)).className)
    expect(new Set(colors.slice(0, 4)).size).toBe(4)
    expect(colors[4]).toBe(colors[3])
  })

  it('tags increased gravity rounds only', async () => {
    const { answer } = renderPanel()
    await answer([entry('Alice', 2, { mode: 'increased_gravity' }), entry('Bob', 1)])
    expect(rows()[0]).toHaveTextContent('Fast')
    expect(rows()[1]).not.toHaveTextContent('Fast')
  })

  it('keeps a long name in a tooltip', async () => {
    const { answer } = renderPanel()
    await answer([entry('n'.repeat(64), 1)])
    expect(screen.getByText('n'.repeat(64))).toHaveAttribute('title', 'n'.repeat(64))
  })

  it('says so when there are no scores', async () => {
    const { answer } = renderPanel()
    await answer([])
    expect(screen.getByRole('status')).toHaveTextContent('No scores yet')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})

describe('LeaderboardPanel show more', () => {
  const scores = (count: number) =>
    Array.from({ length: count }, (_, index) => entry(`Player ${index + 1}`, 5000 - index))
  const showMore = () => screen.queryByRole('button', { name: 'Show more' })

  it.each([
    [1, 1, false],
    [10, 10, false],
    [11, 10, true],
    [50, 10, true],
  ])('with %i scores, starts with %i rows (Show more: %s)', async (count, visible, more) => {
    const { answer } = renderPanel()
    await answer(scores(count))
    expect(rows()).toHaveLength(visible)
    expect(showMore() !== null).toBe(more)
  })

  it('reveals ten more per click up to 50, without another request', async () => {
    const { answer, load } = renderPanel()
    await answer(scores(50))
    for (const visible of [20, 30, 40, 50]) {
      expect(showMore()).toBeInTheDocument()
      click('Show more')
      expect(rows()).toHaveLength(visible)
    }
    expect(showMore()).not.toBeInTheDocument()
    expect(rows()[49]).toHaveTextContent('50Player 50')
    expect(load).toHaveBeenCalledOnce()
  })

  it('shows a last page that is not full, and moves focus from the button to the list', async () => {
    const { answer } = renderPanel()
    await answer(scores(23))
    click('Show more')
    showMore()!.focus()
    click('Show more')
    expect(rows()).toHaveLength(23)
    expect(showMore()).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Best scores' })).toHaveFocus()
  })

  it('keeps the expanded list after a refresh', async () => {
    const { answer } = renderPanel()
    await answer(scores(30))
    click('Show more')
    click('Refresh')
    await answer(scores(30))
    expect(rows()).toHaveLength(20)
  })
})

describe('LeaderboardPanel refresh and errors', () => {
  it('replaces the scores on Refresh', async () => {
    const { answer, load } = renderPanel()
    await answer([entry('Alice', 100)])
    click('Refresh')
    expect(load).toHaveBeenCalledTimes(2)
    expect(rows()).toHaveLength(1)
    await answer([entry('Bob', 300), entry('Alice', 100)])
    expect(rows()[0]).toHaveTextContent('Bob')
  })

  it('ignores Refresh while a request is running, and keeps the button focusable', () => {
    const { load } = renderPanel()
    const refresh = screen.getByRole('button', { name: 'Refresh' })
    expect(refresh).toHaveAttribute('aria-disabled', 'true')
    expect(refresh).toBeEnabled()
    fireEvent.click(refresh)
    expect(load).toHaveBeenCalledOnce()
  })

  it('reports a failed first load, then recovers with Try again', async () => {
    const { answer, fail } = renderPanel()
    await fail()
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the leaderboard.')
    expect(logged).toHaveBeenCalledOnce()
    expect(screen.queryByText(/No scores yet/)).not.toBeInTheDocument()

    click('Try again')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await answer([entry('Alice', 100)])
    expect(rows()).toHaveLength(1)
  })

  it('keeps the old scores when a refresh fails', async () => {
    const { answer, fail } = renderPanel()
    await answer([entry('Alice', 100)])
    click('Refresh')
    await fail()
    expect(rows()[0]).toHaveTextContent('Alice')
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('cancels the request when removed and stays silent about it', async () => {
    const { calls, fail, unmount } = renderPanel()
    unmount()
    expect(calls[0].signal.aborted).toBe(true)
    await fail()
    expect(logged).not.toHaveBeenCalled()
  })
})

describe('LeaderboardPanel closing', () => {
  const CLOSERS: [string, () => void][] = [
    ['the close button', () => click('Close')],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
    ['a click outside', () => fireEvent.click(screen.getByRole('dialog').parentElement!)],
  ]

  it.each(CLOSERS)('slides out on %s before it is removed', (_label, close) => {
    vi.useFakeTimers()
    const { onClose } = renderPanel()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-closing', 'false')
    close()
    close()
    expect(screen.getByRole('dialog')).toHaveAttribute('data-closing', 'true')
    expect(onClose).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it.each(CLOSERS)('closes at once on %s with reduced motion', (_label, close) => {
    setReducedMotion(true)
    const { onClose } = renderPanel()
    close()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('still slides when the browser reports no motion preference', () => {
    setReducedMotion(false)
    const { onClose } = renderPanel()
    click('Close')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('stays open on a click inside', () => {
    renderPanel()
    fireEvent.click(screen.getByRole('heading', { name: 'Leaderboard' }))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-closing', 'false')
  })
})
