import type { BonusMode, LeaderboardEntry } from '@red-tetris/shared'
import { useEffect, useId, useRef, useState } from 'react'
import { fetchLeaderboard } from '../net/leaderboard'
import { PANEL_TITLE, SECONDARY_BUTTON, SMALL_HEADER_BUTTON } from '../theme/ui'
import { formatScore } from './formatScore'
import { ModeTabs } from './ModeTabs'
import { MODE_TEXT } from './modeText'
import { useModalKeys } from './useModalKeys'

type LeaderboardPanelProps = {
  readonly onClose: () => void
  readonly initialMode?: BonusMode
  readonly load?: (mode: BonusMode, signal: AbortSignal) => Promise<readonly LeaderboardEntry[]>
}

type Scores = {
  readonly entries: readonly LeaderboardEntry[] | null
  readonly status: 'loading' | 'ready' | 'failed'
  readonly shown: number
}

const SLIDE_MS = 250
const PAGE_SIZE = 10

const UNLOADED: Scores = { entries: null, status: 'loading', shown: PAGE_SIZE }

const TOP_RANK_COLORS = ['text-[#ffd700]', 'text-[#d4d4d8]', 'text-[#e08e45]'] as const

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { dateStyle: 'medium' })

function Entry({ entry, rank }: { readonly entry: LeaderboardEntry; readonly rank: number }) {
  return (
    <li
      data-testid="leaderboard-entry"
      className="flex items-center gap-3 rounded-md border border-neutral-800 bg-black/40 px-3 py-2"
    >
      <span
        className={`w-6 shrink-0 font-mono text-base font-bold ${TOP_RANK_COLORS[rank - 1] ?? 'text-neutral-500'}`}
      >
        {rank}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          title={entry.playerName}
          className="truncate font-sans text-sm font-semibold text-neutral-100"
        >
          {entry.playerName}
        </span>
        <time dateTime={entry.completedAt} className="font-sans text-xs text-neutral-400">
          {formatDate(entry.completedAt)}
        </time>
      </span>
      <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-neutral-100">
        {formatScore(entry.score)}
      </span>
    </li>
  )
}

export function LeaderboardPanel({
  onClose,
  initialMode = 'classic',
  load = fetchLeaderboard,
}: LeaderboardPanelProps) {
  const [mode, setMode] = useState(initialMode)
  const [scoresByMode, setScoresByMode] = useState<Readonly<Record<BonusMode, Scores>>>({
    classic: UNLOADED,
    increased_gravity: UNLOADED,
    score_rush: UNLOADED,
  })
  const [closing, setClosing] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const { entries, status, shown } = scoresByMode[mode]
  const loading = status === 'loading'
  const failed = status === 'failed'
  const total = entries?.length ?? 0

  const updateScores = (target: BonusMode, change: Partial<Scores>) =>
    setScoresByMode((current) => ({ ...current, [target]: { ...current[target], ...change } }))

  const close = () => {
    if (prefersReducedMotion()) onClose()
    else setClosing(true)
  }
  const { dialog, onKeyDown } = useModalKeys(close)

  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(onClose, SLIDE_MS)
    return () => clearTimeout(timer)
  }, [closing, onClose])

  useEffect(() => {
    if (!loading) return
    const request = new AbortController()
    load(mode, request.signal).then(
      (loaded) => {
        if (!request.signal.aborted) updateScores(mode, { entries: loaded, status: 'ready' })
      },
      (error: unknown) => {
        if (request.signal.aborted) return
        console.error('Could not load the leaderboard.', error)
        updateScores(mode, { status: 'failed' })
      },
    )
    return () => request.abort()
  }, [mode, loading, load])

  const refresh = () => {
    if (!loading) updateScores(mode, { status: 'loading' })
  }

  const showMore = () => {
    if (shown + PAGE_SIZE >= total) list.current?.focus({ preventScroll: true })
    updateScores(mode, { shown: shown + PAGE_SIZE })
  }

  return (
    <div
      data-closing={closing}
      style={{ animationDuration: `${SLIDE_MS}ms` }}
      className="side-panel-backdrop fixed inset-0 z-50 flex justify-end overflow-hidden bg-black/50"
      onClick={close}
      onKeyDown={onKeyDown}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="leaderboard-title"
        tabIndex={-1}
        data-closing={closing}
        style={{ animationDuration: `${SLIDE_MS}ms` }}
        className="side-panel flex h-full w-full flex-col gap-4 border-l border-crt-line/70 bg-neutral-950/95 p-5 shadow-[0_0_24px_rgba(255,77,61,0.25)] outline-none sm:w-96"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="leaderboard-title" className={PANEL_TITLE}>
              Leaderboard
            </h2>
            <p className="font-sans text-sm text-neutral-400">Best scores on this server</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className={`${SMALL_HEADER_BUTTON} w-9 shrink-0 px-0`}
          >
            <span aria-hidden="true">{'\u2715'}</span>
          </button>
        </div>

        <ModeTabs selected={mode} panelId={panelId} onSelect={setMode} />

        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={`${panelId}-${mode}`}
          className="flex min-h-0 flex-1 flex-col gap-4"
        >
          {failed && (
            <p role="alert" className="font-sans text-sm text-crt-accent">
              Could not load the leaderboard.
            </p>
          )}
          <p
            role="status"
            className="flex items-center gap-2 font-sans text-sm text-neutral-400 empty:hidden"
          >
            {loading && (
              <>
                <span
                  data-testid="loading-spinner"
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-full border-2 border-neutral-700 border-t-crt-accent motion-safe:animate-spin"
                />
                Loading scores{'\u2026'}
              </>
            )}
            {status === 'ready' &&
              total === 0 &&
              `No ${MODE_TEXT[mode].name} scores yet. Finish a ${MODE_TEXT[mode].name} round to set the first one.`}
          </p>

          {entries !== null && total > 0 && (
            <div
              key={mode}
              ref={list}
              role="group"
              aria-label="Best scores"
              tabIndex={0}
              className="flex min-h-0 flex-col gap-2 overflow-y-auto rounded-md focus-visible:outline-2 focus-visible:outline-crt-accent"
            >
              <ol className="flex flex-col gap-2">
                {entries.slice(0, shown).map((entry, index) => (
                  <Entry key={index} entry={entry} rank={index + 1} />
                ))}
              </ol>
              {total > shown && (
                <button
                  type="button"
                  onClick={showMore}
                  className={`${SMALL_HEADER_BUTTON} w-full shrink-0`}
                >
                  Show more
                </button>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          aria-disabled={loading}
          onClick={refresh}
          className={`${SECONDARY_BUTTON} shrink-0 aria-disabled:cursor-default aria-disabled:opacity-40`}
        >
          {failed ? 'Try again' : 'Refresh'}
        </button>
      </div>
    </div>
  )
}
