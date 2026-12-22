import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { InMemoryScoreStore, JsonScoreStore, MAX_RETAINED_SCORE_ROUNDS, type CompletedRoundScore } from './score-store.js'

describe('JSON completed-round score store', () => {
  let directory: string | undefined

  afterEach(async () => {
    if (directory) {
      const current = directory
      directory = undefined
      await rm(current, { recursive: true, force: true })
    }
  })

  async function storeAt(fileName = 'scores.json') {
    directory = await mkdtemp(join(tmpdir(), 'red-tetris-score-store-'))
    return new JsonScoreStore(join(directory, fileName))
  }

  it('serializes writes, keeps same-name players distinct, and reloads across store instances', async () => {
    const store = await storeAt()
    const completedAt = '2026-12-22T15:00:00.000Z'
    const alice: CompletedRoundScore = {
      roundId: 'round-1', playerId: 'player-1', playerName: 'Same', score: 400, completedAt, mode: 'classic',
    }
    const anotherAlice: CompletedRoundScore = {
      roundId: 'round-1', playerId: 'player-2', playerName: 'Same', score: 0, completedAt, mode: 'classic',
    }

    await Promise.all([
      store.recordCompletedRound([alice]),
      store.recordCompletedRound([anotherAlice, { ...alice, score: 900 }]),
    ])

    const reloaded = new JsonScoreStore(store.filePath)
    expect(await reloaded.readAll()).toEqual([alice, anotherAlice])
    expect(JSON.parse(await readFile(store.filePath, 'utf8'))).toEqual({ version: 1, entries: [alice, anotherAlice] })
  })

  it('accepts an empty completed round without writing invalid records', async () => {
    const store = await storeAt()
    await store.recordCompletedRound([])
    expect(await store.readAll()).toEqual([])
  })

  it('keeps every player from the ten most recently completed rounds', async () => {
    const store = await storeAt()
    const entries = Array.from({ length: MAX_RETAINED_SCORE_ROUNDS + 1 }, (_, roundIndex) =>
      Array.from({ length: 5 }, (_, playerIndex): CompletedRoundScore => ({
        roundId: `round-${String(roundIndex + 1).padStart(2, '0')}`,
        playerId: `player-${playerIndex + 1}`,
        playerName: `Player ${playerIndex + 1}`,
        score: playerIndex === 0 ? 100 * (roundIndex + 1) : 0,
        completedAt: `2026-12-${String(roundIndex + 1).padStart(2, '0')}T12:00:00.000Z`,
        mode: 'classic',
      })),
    ).flat()

    await store.recordCompletedRound(entries)

    const retained = await store.readAll()
    expect(new Set(retained.map((entry) => entry.roundId))).toEqual(
      new Set(Array.from({ length: MAX_RETAINED_SCORE_ROUNDS }, (_, index) => `round-${String(index + 2).padStart(2, '0')}`)),
    )
    expect(retained).toHaveLength(MAX_RETAINED_SCORE_ROUNDS * 5)
    expect(retained.filter((entry) => entry.roundId === 'round-11')).toHaveLength(5)
    expect(JSON.parse(await readFile(store.filePath, 'utf8')).entries).toHaveLength(MAX_RETAINED_SCORE_ROUNDS * 5)
  })

  it('applies the same round-retention bound to the in-memory server store', async () => {
    const store = new InMemoryScoreStore()
    for (let roundIndex = 0; roundIndex <= MAX_RETAINED_SCORE_ROUNDS; roundIndex += 1) {
      await store.recordCompletedRound([{
        roundId: `memory-round-${roundIndex}`,
        playerId: 'player-1',
        playerName: 'Alice',
        score: roundIndex,
        completedAt: `2026-12-${String(roundIndex + 1).padStart(2, '0')}T12:00:00.000Z`,
        mode: 'classic',
      }])
    }

    const retained = await store.readAll()
    expect(retained).toHaveLength(MAX_RETAINED_SCORE_ROUNDS)
    expect(retained.map((entry) => entry.roundId)).not.toContain('memory-round-0')
  })

  it('trims an older oversized score file when loading it', async () => {
    const store = await storeAt()
    const entries = Array.from({ length: MAX_RETAINED_SCORE_ROUNDS + 1 }, (_, roundIndex) =>
      Array.from({ length: 5 }, (_, playerIndex): CompletedRoundScore => ({
        roundId: `legacy-round-${roundIndex}`,
        playerId: `player-${playerIndex}`,
        playerName: `Player ${playerIndex}`,
        score: playerIndex,
        completedAt: `2026-11-${String(roundIndex + 1).padStart(2, '0')}T12:00:00.000Z`,
        mode: 'classic',
      })),
    ).flat()
    await writeFile(store.filePath, JSON.stringify({ version: 1, entries }), 'utf8')

    expect(await store.readAll()).toHaveLength(MAX_RETAINED_SCORE_ROUNDS * 5)
    expect(JSON.parse(await readFile(store.filePath, 'utf8')).entries).toHaveLength(MAX_RETAINED_SCORE_ROUNDS * 5)
  })

  it('rejects malformed persisted data and retains the completed result in process memory', async () => {
    const store = await storeAt()
    await writeFile(store.filePath, '{not json', 'utf8')
    const result: CompletedRoundScore = {
      roundId: 'round-2', playerId: 'player-3', playerName: 'Bob', score: 100, completedAt: '2026-12-22T15:00:00Z', mode: 'classic',
    }

    await expect(store.recordCompletedRound([result])).rejects.toThrow()
    // The damaged file remains untouched instead of being silently overwritten.
    expect(await readFile(store.filePath, 'utf8')).toBe('{not json')
    await writeFile(store.filePath, JSON.stringify({ version: 1, entries: [] }), 'utf8')
    expect(await store.readAll()).toEqual([result])
  })

  it('rejects malformed records before writing', async () => {
    const store = await storeAt()
    await expect(store.recordCompletedRound([{
      roundId: 'round-3', playerId: 'player-4', playerName: 'Alice', score: -1,
      completedAt: '2026-12-22T15:00:00Z', mode: 'classic',
    }])).rejects.toThrow('Completed round score data is invalid')
    await expect(readFile(store.filePath, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
