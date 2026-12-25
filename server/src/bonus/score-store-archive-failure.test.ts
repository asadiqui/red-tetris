import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, rename: vi.fn(actual.rename) }
})

import { rename } from 'node:fs/promises'
import { JsonScoreStore, type CompletedRoundScore } from './score-store.js'

describe('JSON score-store archive failure', () => {
  let directory: string | undefined

  afterEach(async () => {
    vi.mocked(rename).mockReset()
    if (directory) {
      const current = directory
      directory = undefined
      await rm(current, { recursive: true, force: true })
    }
  })

  it('leaves the old file untouched and keeps new results in memory only', async () => {
    directory = await mkdtemp(join(tmpdir(), 'red-tetris-score-store-'))
    const filePath = join(directory, 'scores.json')
    const source = JSON.stringify({ version: 1, entries: [] })
    await writeFile(filePath, source, 'utf8')
    vi.mocked(rename).mockRejectedValueOnce(new Error('simulated archive failure'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = new JsonScoreStore(filePath)
    const result: CompletedRoundScore = {
      roundId: 'new-round',
      playerId: 'new-player',
      playerName: 'Alice',
      score: 40,
      completedAt: '2026-12-25T12:00:00.000Z',
      mode: 'classic',
    }

    await store.recordCompletedRound([result])

    expect(await store.readAll()).toEqual([result])
    expect(await readFile(filePath, 'utf8')).toBe(source)
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
  })
})
