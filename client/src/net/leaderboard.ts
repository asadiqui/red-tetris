import type { LeaderboardEntry } from '@red-tetris/shared'

export const LEADERBOARD_URL = '/leaderboard.json?limit=50'
export const LEADERBOARD_TIMEOUT_MS = 10_000

const isEntry = (value: unknown): value is LeaderboardEntry => {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.playerName === 'string' &&
    typeof entry.score === 'number' &&
    Number.isFinite(entry.score) &&
    typeof entry.completedAt === 'string' &&
    !Number.isNaN(Date.parse(entry.completedAt)) &&
    (entry.mode === 'classic' || entry.mode === 'increased_gravity')
  )
}

const readEntries = (body: unknown): readonly LeaderboardEntry[] => {
  const entries =
    typeof body === 'object' && body !== null && 'entries' in body ? body.entries : undefined
  if (!Array.isArray(entries) || !entries.every(isEntry)) {
    throw new Error('The leaderboard reply does not match the protocol.')
  }
  return entries
}

export async function fetchLeaderboard(
  signal: AbortSignal,
  url: string = LEADERBOARD_URL,
): Promise<readonly LeaderboardEntry[]> {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(LEADERBOARD_TIMEOUT_MS)]),
  })
  if (!response.ok) throw new Error(`The leaderboard request failed with HTTP ${response.status}.`)
  return readEntries(await response.json())
}
