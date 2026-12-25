import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchLeaderboard, LEADERBOARD_TIMEOUT_MS } from './leaderboard'

const entry = {
  playerName: 'Alice',
  score: 2400,
  completedAt: '2026-12-22T20:00:00.000Z',
  mode: 'classic',
}

const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))

const load = (fetcher: typeof fetch, signal = new AbortController().signal) => {
  vi.stubGlobal('fetch', fetcher)
  return fetchLeaderboard('classic', signal)
}

// Never answers; rejects with the reason once its signal aborts, like the real fetch.
const hangingFetch: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    const signal = init!.signal!
    signal.addEventListener('abort', () => reject(signal.reason as Error))
  })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fetchLeaderboard', () => {
  it('asks the server for its top 50 and keeps the server order', async () => {
    const entries = [entry, { ...entry, playerName: 'Bob', score: 9000 }]
    const fetcher = reply({ entries })
    await expect(load(fetcher)).resolves.toEqual(entries)
    expect(fetcher).toHaveBeenCalledWith(
      '/leaderboard.json?mode=classic&limit=50',
      expect.anything(),
    )
  })

  it.each(['classic', 'increased_gravity', 'score_rush'] as const)(
    'asks for %s, and keeps only its results when the server mixes the modes',
    async (mode) => {
      const fast = { ...entry, playerName: 'Bob', mode: 'increased_gravity' }
      const rush = { ...entry, playerName: 'Cara', mode: 'score_rush' }
      const mixed = [entry, fast, rush, entry]
      const fetcher = reply({ entries: mixed })
      vi.stubGlobal('fetch', fetcher)
      await expect(fetchLeaderboard(mode, new AbortController().signal)).resolves.toEqual(
        { classic: [entry, entry], increased_gravity: [fast], score_rush: [rush] }[mode],
      )
      expect(fetcher).toHaveBeenCalledWith(
        `/leaderboard.json?mode=${mode}&limit=50`,
        expect.anything(),
      )
    },
  )

  it('resolves to an empty list when nothing is stored', async () => {
    await expect(load(reply({ entries: [] }))).resolves.toEqual([])
  })

  it.each([400, 500])('rejects on HTTP %i', async (status) => {
    const body = { error: { code: 'INTERNAL_ERROR', message: 'Unable to read the leaderboard.' } }
    await expect(load(reply(body, status))).rejects.toThrow(`HTTP ${status}`)
  })

  it.each([
    ['null', null],
    ['no entries', {}],
    ['entries that are not a list', { entries: 'none' }],
    ['a null entry', { entries: [null] }],
    ['a missing name', { entries: [{ ...entry, playerName: undefined }] }],
    ['a score that is not a number', { entries: [{ ...entry, score: '2400' }] }],
    ['an invalid date', { entries: [{ ...entry, completedAt: 'yesterday' }] }],
    ['an unknown mode', { entries: [{ ...entry, mode: 'invisible' }] }],
    ['one bad entry after a good one', { entries: [entry, {}] }],
  ])('rejects a reply with %s', async (_label, body) => {
    await expect(load(reply(body))).rejects.toThrow('does not match the protocol')
  })

  it('rejects a reply that is not JSON', async () => {
    const html = vi.fn<typeof fetch>(async () => new Response('<!doctype html>'))
    await expect(load(html)).rejects.toThrow()
  })

  it('rejects when the network fails', async () => {
    const offline = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(load(offline)).rejects.toThrow('Failed to fetch')
  })

  it('cancels the request when the caller aborts', async () => {
    const request = new AbortController()
    const result = load(hangingFetch, request.signal)
    request.abort(new Error('panel closed'))
    await expect(result).rejects.toThrow('panel closed')
  })

  it('gives up when the server never answers', async () => {
    const timeout = new AbortController()
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal)
    const result = load(hangingFetch)
    expect(timeoutSpy).toHaveBeenCalledWith(LEADERBOARD_TIMEOUT_MS)
    timeout.abort(new Error('timed out'))
    await expect(result).rejects.toThrow('timed out')
  })
})
