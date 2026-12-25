import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  compareLeaderboardScores,
  InMemoryScoreStore,
  JsonScoreStore,
  MAX_RETAINED_SCORE_RECORDS,
  type CompletedRoundScore,
} from './score-store.js'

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
      roundId: 'round-1',
      playerId: 'player-1',
      playerName: 'Same',
      score: 400,
      completedAt,
      mode: 'classic',
    }
    const anotherAlice: CompletedRoundScore = {
      roundId: 'round-1',
      playerId: 'player-2',
      playerName: 'Same',
      score: 0,
      completedAt,
      mode: 'classic',
    }

    await Promise.all([
      store.recordCompletedRound([alice]),
      store.recordCompletedRound([anotherAlice, { ...alice, score: 900 }]),
    ])

    const reloaded = new JsonScoreStore(store.filePath)
    expect(await reloaded.readAll()).toEqual([alice, anotherAlice])
    expect(JSON.parse(await readFile(store.filePath, 'utf8'))).toEqual({
      version: 2,
      entries: [alice, anotherAlice],
    })
  })

  it('accepts an empty completed round without writing invalid records', async () => {
    const store = await storeAt()
    await store.recordCompletedRound([])
    expect(await store.readAll()).toEqual([])
  })

  it('keeps the 50 highest results and does not let a lower score evict them', async () => {
    const store = await storeAt()
    const entries = Array.from(
      { length: MAX_RETAINED_SCORE_RECORDS + 1 },
      (_, index): CompletedRoundScore => ({
        roundId: `round-${index}`,
        playerId: `player-${index}`,
        playerName: `Player ${index}`,
        score: index,
        completedAt: new Date(Date.UTC(2026, 11, index + 1, 12)).toISOString(),
        mode: 'classic',
      }),
    )

    await store.recordCompletedRound(entries)

    const retained = await store.readAll()
    expect(retained).toHaveLength(MAX_RETAINED_SCORE_RECORDS)
    expect(retained.map((entry) => entry.score).sort((a, b) => a - b)).toEqual(
      Array.from({ length: MAX_RETAINED_SCORE_RECORDS }, (_, index) => index + 1),
    )
    expect(JSON.parse(await readFile(store.filePath, 'utf8')).entries).toHaveLength(
      MAX_RETAINED_SCORE_RECORDS,
    )

    await store.recordCompletedRound([
      {
        roundId: 'low-round',
        playerId: 'low-player',
        playerName: 'Low',
        score: 0,
        completedAt: '2026-12-31T12:00:00.000Z',
        mode: 'classic',
      },
    ])
    expect((await store.readAll()).map((entry) => entry.score).sort((a, b) => a - b)).toEqual(
      Array.from({ length: MAX_RETAINED_SCORE_RECORDS }, (_, index) => index + 1),
    )
  })

  it('uses leaderboard tie-breakers at the 50-record boundary', async () => {
    const store = await storeAt()
    const entries = Array.from(
      { length: MAX_RETAINED_SCORE_RECORDS + 1 },
      (_, index): CompletedRoundScore => ({
        roundId: 'same-round',
        playerId: `player-${String(index).padStart(2, '0')}`,
        playerName: `Player ${index}`,
        score: 500,
        completedAt: '2026-12-22T12:00:00.000Z',
        mode: 'classic',
      }),
    )

    await store.recordCompletedRound(entries)

    expect((await store.readAll()).map((entry) => entry.playerId).sort()).toEqual(
      entries.slice(0, MAX_RETAINED_SCORE_RECORDS).map((entry) => entry.playerId),
    )
  })

  it('sorts by score descending, then completion time, round id, and player id ascending', () => {
    const entry = (overrides: Partial<CompletedRoundScore>): CompletedRoundScore => ({
      roundId: 'round-b',
      playerId: 'player-b',
      playerName: 'Player',
      score: 100,
      completedAt: '2026-12-22T12:00:00.000Z',
      mode: 'classic',
      ...overrides,
    })
    const ordered = [
      entry({ score: 200 }),
      entry({ completedAt: '2026-12-22T11:00:00.000Z' }),
      entry({ roundId: 'round-a' }),
      entry({ playerId: 'player-a' }),
      entry({ completedAt: '2026-12-22T13:00:00.000Z' }),
    ].sort(compareLeaderboardScores)

    expect(
      ordered.map(({ score, completedAt, roundId, playerId }) => [
        score,
        completedAt,
        roundId,
        playerId,
      ]),
    ).toEqual([
      [200, '2026-12-22T12:00:00.000Z', 'round-b', 'player-b'],
      [100, '2026-12-22T11:00:00.000Z', 'round-b', 'player-b'],
      [100, '2026-12-22T12:00:00.000Z', 'round-a', 'player-b'],
      [100, '2026-12-22T12:00:00.000Z', 'round-b', 'player-a'],
      [100, '2026-12-22T13:00:00.000Z', 'round-b', 'player-b'],
    ])
  })

  it('applies the same top-50 bound to the in-memory server store', async () => {
    const store = new InMemoryScoreStore()
    for (let score = 0; score <= MAX_RETAINED_SCORE_RECORDS; score += 1) {
      await store.recordCompletedRound([
        {
          roundId: `memory-round-${score}`,
          playerId: 'player-1',
          playerName: 'Alice',
          score,
          completedAt: new Date(Date.UTC(2026, 11, score + 1, 12)).toISOString(),
          mode: 'classic',
        },
      ])
    }

    const retained = await store.readAll()
    expect(retained).toHaveLength(MAX_RETAINED_SCORE_RECORDS)
    expect(retained.map((entry) => entry.score).sort((a, b) => a - b)).toEqual(
      Array.from({ length: MAX_RETAINED_SCORE_RECORDS }, (_, index) => index + 1),
    )
  })

  it('trims an oversized score file to the top fifty when loading it', async () => {
    const store = await storeAt()
    const entries = Array.from(
      { length: MAX_RETAINED_SCORE_RECORDS + 1 },
      (_, index): CompletedRoundScore => ({
        roundId: `legacy-round-${index}`,
        playerId: `player-${index}`,
        playerName: `Player ${index}`,
        score: index,
        completedAt: new Date(Date.UTC(2026, 10, index + 1, 12)).toISOString(),
        mode: 'classic',
      }),
    )
    await writeFile(store.filePath, JSON.stringify({ version: 2, entries }), 'utf8')

    expect((await store.readAll()).map((entry) => entry.score).sort((a, b) => a - b)).toEqual(
      Array.from({ length: MAX_RETAINED_SCORE_RECORDS }, (_, index) => index + 1),
    )
    expect(JSON.parse(await readFile(store.filePath, 'utf8')).entries).toHaveLength(
      MAX_RETAINED_SCORE_RECORDS,
    )
  })

  it('rejects malformed persisted data and retains the completed result in process memory', async () => {
    const store = await storeAt()
    await writeFile(store.filePath, '{not json', 'utf8')
    const result: CompletedRoundScore = {
      roundId: 'round-2',
      playerId: 'player-3',
      playerName: 'Bob',
      score: 100,
      completedAt: '2026-12-22T15:00:00Z',
      mode: 'classic',
    }

    await expect(store.recordCompletedRound([result])).rejects.toThrow()
    // The damaged file remains untouched instead of being silently overwritten.
    expect(await readFile(store.filePath, 'utf8')).toBe('{not json')
    await writeFile(store.filePath, JSON.stringify({ version: 1, entries: [] }), 'utf8')
    expect(await store.readAll()).toEqual([result])
  })

  it('rejects malformed records before writing', async () => {
    const store = await storeAt()
    await expect(
      store.recordCompletedRound([
        {
          roundId: 'round-3',
          playerId: 'player-4',
          playerName: 'Alice',
          score: -1,
          completedAt: '2026-12-22T15:00:00Z',
          mode: 'classic',
        },
      ]),
    ).rejects.toThrow('Completed round score data is invalid')
    await expect(readFile(store.filePath, 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    })
  })

  it('archives a version 1 file and writes new results as version 2', async () => {
    const store = await storeAt()
    const legacy = {
      version: 1,
      entries: [{ old: 'scores are not comparable' }],
    }
    await writeFile(store.filePath, JSON.stringify(legacy), 'utf8')
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})

    expect(await store.readAll()).toEqual([])
    expect(JSON.parse(await readFile(join(directory!, 'scores.v1.json'), 'utf8'))).toEqual(legacy)
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
    await expect(readFile(store.filePath, 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    })

    const result: CompletedRoundScore = {
      roundId: 'new-round',
      playerId: 'new-player',
      playerName: 'Alice',
      score: 40,
      completedAt: '2026-12-25T12:00:00.000Z',
      mode: 'classic',
    }
    await store.recordCompletedRound([result])
    expect(JSON.parse(await readFile(store.filePath, 'utf8'))).toEqual({
      version: 2,
      entries: [result],
    })
  })

  it('uses another free archive name without overwriting an existing backup', async () => {
    const store = await storeAt()
    const legacy = { version: 1, entries: [] }
    await writeFile(store.filePath, JSON.stringify(legacy), 'utf8')
    await writeFile(join(directory!, 'scores.v1.json'), 'keep this backup', 'utf8')

    expect(await store.readAll()).toEqual([])
    expect(await readFile(join(directory!, 'scores.v1.json'), 'utf8')).toBe('keep this backup')
    expect(JSON.parse(await readFile(join(directory!, 'scores.v1.1.json'), 'utf8'))).toEqual(legacy)
  })

  it('loads version 2 data and rejects unsupported versions without overwriting them', async () => {
    const store = await storeAt()
    const entries: CompletedRoundScore[] = [
      {
        roundId: 'saved-round',
        playerId: 'saved-player',
        playerName: 'Bob',
        score: 800,
        completedAt: '2026-12-25T12:00:00.000Z',
        mode: 'score_rush',
      },
    ]
    await writeFile(store.filePath, JSON.stringify({ version: 2, entries }), 'utf8')
    expect(await store.readAll()).toEqual(entries)

    const unsupported = new JsonScoreStore(join(directory!, 'unsupported.json'))
    const source = JSON.stringify({ version: 3, entries })
    await writeFile(unsupported.filePath, source, 'utf8')
    await expect(unsupported.readAll()).rejects.toThrow('unsupported or invalid format')
    await expect(unsupported.recordCompletedRound([])).rejects.toThrow(
      'unsupported or invalid format',
    )
    expect(await readFile(unsupported.filePath, 'utf8')).toBe(source)
  })

  it('retains up to fifty results per mode', async () => {
    const store = await storeAt()
    const modes = ['classic', 'increased_gravity', 'score_rush'] as const
    const entries = modes.flatMap((mode) =>
      Array.from({ length: MAX_RETAINED_SCORE_RECORDS + 1 }, (_, index): CompletedRoundScore => ({
        roundId: `${mode}-round-${index}`,
        playerId: `${mode}-player-${index}`,
        playerName: `Player ${index}`,
        score: index,
        completedAt: new Date(Date.UTC(2026, 11, index + 1, 12)).toISOString(),
        mode,
      })),
    )

    await store.recordCompletedRound(entries)

    const retained = await store.readAll()
    expect(retained).toHaveLength(MAX_RETAINED_SCORE_RECORDS * modes.length)
    for (const mode of modes) {
      expect(
        retained
          .filter((entry) => entry.mode === mode)
          .map((entry) => entry.score)
          .sort((a, b) => a - b),
      ).toEqual(Array.from({ length: MAX_RETAINED_SCORE_RECORDS }, (_, index) => index + 1))
    }
  })
})
