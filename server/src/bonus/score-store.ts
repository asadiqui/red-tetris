import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { BonusMode } from '@red-tetris/shared'

export interface CompletedRoundScore {
  roundId: string
  playerId: string
  playerName: string
  score: number
  completedAt: string
  mode: BonusMode
}

interface ScoreFile {
  version: 1
  entries: CompletedRoundScore[]
}

/** The room cap is five, so ten completed rounds retain at most fifty results. */
export const MAX_RETAINED_SCORE_ROUNDS = 10

export interface ScoreStore {
  recordCompletedRound(entries: readonly CompletedRoundScore[]): Promise<void>
  readAll(): Promise<CompletedRoundScore[]>
  flush(): Promise<void>
}

const keyFor = ({ roundId, playerId }: Pick<CompletedRoundScore, 'roundId' | 'playerId'>) => `${roundId}\u0000${playerId}`

function validateEntry(value: unknown): value is CompletedRoundScore {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const entry = value as Record<string, unknown>
  return typeof entry.roundId === 'string' && entry.roundId.length > 0
    && typeof entry.playerId === 'string' && entry.playerId.length > 0
    && typeof entry.playerName === 'string' && entry.playerName.length > 0
    && Number.isSafeInteger(entry.score) && (entry.score as number) >= 0
    && typeof entry.completedAt === 'string' && !Number.isNaN(Date.parse(entry.completedAt))
    && (entry.mode === 'classic' || entry.mode === 'increased_gravity')
}

function validateEntries(entries: readonly CompletedRoundScore[]): void {
  if (!Array.isArray(entries) || entries.some((entry) => !validateEntry(entry))) {
    throw new Error('Completed round score data is invalid')
  }
}

function compareRoundRecency(a: CompletedRoundScore, b: CompletedRoundScore): number {
  const timeDifference = Date.parse(b.completedAt) - Date.parse(a.completedAt)
  if (timeDifference !== 0) return timeDifference
  if (a.roundId < b.roundId) return -1
  if (a.roundId > b.roundId) return 1
  return 0
}

function retainRecentRounds(entries: Map<string, CompletedRoundScore>): void {
  const latestByRound = new Map<string, CompletedRoundScore>()
  for (const entry of entries.values()) {
    const latest = latestByRound.get(entry.roundId)
    if (!latest || compareRoundRecency(entry, latest) < 0) latestByRound.set(entry.roundId, entry)
  }
  const retainedRoundIds = new Set(
    [...latestByRound.values()]
      .sort(compareRoundRecency)
      .slice(0, MAX_RETAINED_SCORE_ROUNDS)
      .map((entry) => entry.roundId),
  )
  for (const [key, entry] of entries) {
    if (!retainedRoundIds.has(entry.roundId)) entries.delete(key)
  }
}

/** In-memory store used by the embeddable/test server factory. */
export class InMemoryScoreStore implements ScoreStore {
  #entries = new Map<string, CompletedRoundScore>()

  async recordCompletedRound(entries: readonly CompletedRoundScore[]): Promise<void> {
    validateEntries(entries)
    for (const entry of entries) {
      const key = keyFor(entry)
      if (!this.#entries.has(key)) this.#entries.set(key, { ...entry })
    }
    retainRecentRounds(this.#entries)
  }

  async readAll(): Promise<CompletedRoundScore[]> {
    return [...this.#entries.values()].map((entry) => ({ ...entry }))
  }

  async flush(): Promise<void> {}
}

/** Single-process JSON persistence for ten complete rounds. Writes are serialized and atomic. */
export class JsonScoreStore implements ScoreStore {
  readonly filePath: string
  #entries = new Map<string, CompletedRoundScore>()
  #loaded = false
  #writeQueue: Promise<void> = Promise.resolve()

  constructor(filePath: string) {
    if (typeof filePath !== 'string' || filePath.trim().length === 0) {
      throw new Error('Score file path must be a non-empty string')
    }
    this.filePath = filePath
  }

  /** Records at most one result per (roundId, playerId), including zero scores, then prunes old rounds. */
  recordCompletedRound(entries: readonly CompletedRoundScore[]): Promise<void> {
    const operation = this.#writeQueue.then(() => this.#record(entries))
    this.#writeQueue = operation.catch(() => undefined)
    return operation
  }

  /** Loads the file if needed and returns a defensive copy of persisted/in-memory records. */
  async readAll(): Promise<CompletedRoundScore[]> {
    await this.flush()
    await this.#load()
    return [...this.#entries.values()].map((entry) => ({ ...entry }))
  }

  /** Waits for every completed-round record operation already queued by this process. */
  async flush(): Promise<void> {
    await this.#writeQueue
  }

  async #record(entries: readonly CompletedRoundScore[]): Promise<void> {
    validateEntries(entries)
    try {
      await this.#load()
    } catch (error) {
      // Keep the current process's completed results available even if existing storage is unreadable.
      for (const entry of entries) this.#entries.set(keyFor(entry), { ...entry })
      retainRecentRounds(this.#entries)
      throw error
    }

    for (const entry of entries) {
      const key = keyFor(entry)
      if (!this.#entries.has(key)) this.#entries.set(key, { ...entry })
    }
    retainRecentRounds(this.#entries)
    await this.#writeFile()
  }

  async #load(): Promise<void> {
    if (this.#loaded) return
    let source: string
    try {
      source = await readFile(this.filePath, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.#loaded = true
        return
      }
      throw error
    }

    const parsed: unknown = JSON.parse(source)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Score file has an invalid shape')
    }
    const data = parsed as Record<string, unknown>
    if (data.version !== 1 || !Array.isArray(data.entries) || !data.entries.every(validateEntry)) {
      throw new Error('Score file has an unsupported or invalid format')
    }
    for (const entry of data.entries) {
      const key = keyFor(entry)
      if (!this.#entries.has(key)) this.#entries.set(key, { ...entry })
    }
    retainRecentRounds(this.#entries)
    this.#loaded = true
    if (this.#entries.size < data.entries.length) {
      try {
        await this.#writeFile()
      } catch (error) {
        this.#loaded = false
        throw error
      }
    }
  }

  async #writeFile(): Promise<void> {
    const directory = dirname(this.filePath)
    await mkdir(directory, { recursive: true })
    const temporaryPath = join(directory, `.${basename(this.filePath)}.${process.pid}.${randomUUID()}.tmp`)
    const body: ScoreFile = { version: 1, entries: [...this.#entries.values()] }
    try {
      await writeFile(temporaryPath, `${JSON.stringify(body, null, 2)}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
      await rename(temporaryPath, this.filePath)
    } finally {
      await unlink(temporaryPath).catch(() => undefined)
    }
  }
}
