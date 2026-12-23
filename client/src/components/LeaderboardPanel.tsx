import type { LeaderboardEntry } from '@red-tetris/shared'
import { useEffect, useRef, useState } from 'react'
import { fetchLeaderboard } from '../net/leaderboard'
import { PANEL_TITLE, SECONDARY_BUTTON, SMALL_HEADER_BUTTON } from '../theme/ui'
import { formatScore } from './formatScore'
import { useModalKeys } from './useModalKeys'

type LeaderboardPanelProps = {
  readonly onClose: () => void
  readonly load?: (signal: AbortSignal) => Promise<readonly LeaderboardEntry[]>
}

type Scores = {
  readonly entries: readonly LeaderboardEntry[] | null
  readonly status: 'loading' | 'ready' | 'failed'
}

const SLIDE_MS = 250
const PAGE_SIZE = 10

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
        <span className="flex min-w-0 items-center gap-2">
          <span
            title={entry.playerName}
            className="truncate font-sans text-sm font-semibold text-neutral-100"
          >
            {entry.playerName}
          </span>
          {entry.mode === 'increased_gravity' && (
            <span
              title="Increased gravity"
              className="shrink-0 rounded border border-crt-accent/60 px-1.5 font-sans text-[0.65rem] font-bold uppercase text-crt-accent"
            >
              Fast
            </span>
          )}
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

export function LeaderboardPanel({ onClose, load = fetchLeaderboard }: LeaderboardPanelProps) {
  const [scores, setScores] = useState<Scores>({ entries: null, status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [closing, setClosing] = useState(false)
  const [shown, setShown] = useState(PAGE_SIZE)
  const list = useRef<HTMLDivElement>(null)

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
    const request = new AbortController()
    load(request.signal).then(
      (entries) => {
        if (!request.signal.aborted) setScores({ entries, status: 'ready' })
      },
      (error: unknown) => {
        if (request.signal.aborted) return
        console.error('Could not load the leaderboard.', error)
        setScores((current) => ({ ...current, status: 'failed' }))
      },
    )
    return () => request.abort()
  }, [attempt, load])

  const loading = scores.status === 'loading'
  const failed = scores.status === 'failed'

  const refresh = () => {
    if (loading) return
    setScores((current) => ({ ...current, status: 'loading' }))
    setAttempt((current) => current + 1)
  }

  const total = scores.entries?.length ?? 0

  const showMore = () => {
    if (shown + PAGE_SIZE >= total) list.current?.focus({ preventScroll: true })
    setShown(shown + PAGE_SIZE)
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

        {failed && (
          <p role="alert" className="font-sans text-sm text-crt-accent">
            Could not load the leaderboard.
          </p>
        )}
        <p role="status" className="font-sans text-sm text-neutral-400 empty:hidden">
          {loading && 'Loading scores\u2026'}
          {scores.status === 'ready' &&
            scores.entries?.length === 0 &&
            'No scores yet. Finish a round to set the first one.'}
        </p>

        {scores.entries !== null && scores.entries.length > 0 && (
          <div
            ref={list}
            role="group"
            aria-label="Best scores"
            tabIndex={0}
            className="flex min-h-0 flex-col gap-2 overflow-y-auto rounded-md focus-visible:outline-2 focus-visible:outline-crt-accent"
          >
            <ol className="flex flex-col gap-2">
              {scores.entries.slice(0, shown).map((entry, index) => (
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

        <button
          type="button"
          aria-disabled={loading}
          onClick={refresh}
          className={`${SECONDARY_BUTTON} mt-auto shrink-0 aria-disabled:cursor-default aria-disabled:opacity-40`}
        >
          {failed ? 'Try again' : 'Refresh'}
        </button>
      </div>
    </div>
  )
}
