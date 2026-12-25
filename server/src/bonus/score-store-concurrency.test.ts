import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const readGate = vi.hoisted(() => ({
  target: '',
  calls: 0,
  wait: Promise.resolve(),
  release: () => {},
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  const originalReadFile = actual.readFile
  const gatedReadFile: typeof originalReadFile = async (...args) => {
    if (String(args[0]) === readGate.target) {
      readGate.calls += 1
      if (readGate.calls === 1) setTimeout(readGate.release, 10)
      await readGate.wait
    }
    return originalReadFile(...args)
  }
  return { ...actual, readFile: vi.fn(gatedReadFile) }
})

import { JsonScoreStore, type CompletedRoundScore } from './score-store.js'

describe('JSON score-store concurrent first load', () => {
  let directory: string | undefined

  afterEach(async () => {
    readGate.target = ''
    readGate.calls = 0
    readGate.wait = Promise.resolve()
    readGate.release = () => {}
    if (directory) {
      const current = directory
      directory = undefined
      await rm(current, { recursive: true, force: true })
    }
  })

  async function legacyStore() {
    directory = await mkdtemp(join(tmpdir(), 'red-tetris-score-store-'))
    const filePath = join(directory, 'scores.json')
    await writeFile(filePath, JSON.stringify({ version: 1, entries: [] }), 'utf8')
    readGate.target = filePath
    readGate.calls = 0
    readGate.wait = new Promise<void>((resolve) => {
      readGate.release = resolve
    })
    return new JsonScoreStore(filePath)
  }

  const result = (roundId: string): CompletedRoundScore => ({
    roundId,
    playerId: 'player-1',
    playerName: 'Alice',
    score: 40,
    completedAt: '2026-12-25T12:00:00.000Z',
    mode: 'classic',
  })

  it('serializes two concurrent first reads before archiving a version 1 file', async () => {
    const store = await legacyStore()

    await expect(Promise.all([store.readAll(), store.readAll()])).resolves.toEqual([[], []])
    await store.recordCompletedRound([result('read-round')])
    readGate.target = ''

    expect(readGate.calls).toBe(1)
    expect(JSON.parse(await readFile(store.filePath, 'utf8'))).toEqual({
      version: 2,
      entries: [result('read-round')],
    })
  })

  it('serializes a concurrent first read and completed-round write', async () => {
    const store = await legacyStore()

    await Promise.all([store.readAll(), store.recordCompletedRound([result('write-round')])])
    readGate.target = ''

    expect(readGate.calls).toBe(1)
    expect(JSON.parse(await readFile(store.filePath, 'utf8'))).toEqual({
      version: 2,
      entries: [result('write-round')],
    })
  })
})
