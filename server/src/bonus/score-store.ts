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

/** Single-process JSON persistence for completed round results. Writes are serialized and atomic. */
export class JsonScoreStore {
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

  /** Records at most one result per (roundId, playerId), including zero scores. */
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
    if (!Array.isArray(entries) || entries.some((entry) => !validateEntry(entry))) {
      throw new Error('Completed round score data is invalid')
    }
    try {
      await this.#load()
    } catch (error) {
      // Keep the current process's completed results available even if existing storage is unreadable.
      for (const entry of entries) this.#entries.set(keyFor(entry), { ...entry })
      throw error
    }

    for (const entry of entries) {
      const key = keyFor(entry)
      if (!this.#entries.has(key)) this.#entries.set(key, { ...entry })
    }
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
    this.#loaded = true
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
