import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import type { ConnectionStatus } from '../store/actions'
import type { RootState } from '../store/store'

type GameHeaderProps = {
  readonly room: string | null
}

type CopyState = 'idle' | 'copied' | 'failed'

const COPY_FEEDBACK_MS = 1500

const CONNECTION_LABELS: Record<ConnectionStatus, string> = {
  connected: 'Live',
  connecting: 'Connecting',
  disconnected: 'Offline',
}

const CONNECTION_DOT: Record<ConnectionStatus, string> = {
  connected: 'bg-green-500 shadow-[0_0_8px_#22c55e]',
  connecting: 'bg-amber-400 animate-pulse',
  disconnected: 'bg-neutral-500',
}

const CONNECTION_TEXT: Record<ConnectionStatus, string> = {
  connected: 'text-green-500',
  connecting: 'text-amber-400',
  disconnected: 'text-neutral-400',
}

const LOGO_CELLS = [
  'col-start-2 row-start-1',
  'col-start-1 row-start-2',
  'col-start-2 row-start-2',
  'col-start-3 row-start-2',
]

function Logo() {
  return (
    <div aria-hidden="true" className="grid grid-cols-3 grid-rows-2 gap-0.5">
      {LOGO_CELLS.map((position) => (
        <div
          key={position}
          className={`${position} h-3.5 w-3.5 rounded-xs bg-crt-accent shadow-[0_0_8px_var(--color-crt-accent)] sm:h-4 sm:w-4`}
        />
      ))}
    </div>
  )
}

function CopyRoomButton({ room }: { readonly room: string }) {
  const [copyState, setCopyState] = useState<CopyState>('idle')

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = setTimeout(() => setCopyState('idle'), COPY_FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [copyState])

  const copy = async () => {
    if (!navigator.clipboard) {
      setCopyState('failed')
      return
    }
    try {
      await navigator.clipboard.writeText(room)
      setCopyState('copied')
    } catch (error) {
      console.error('Copying the room name failed', error)
      setCopyState('failed')
    }
  }

  const feedback = copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : ''

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy room name ${room}`}
        className="shrink-0 rounded border border-neutral-700 px-2 whitespace-nowrap py-0.5 text-xs text-neutral-300 hover:border-crt-accent hover:text-crt-accent"
      >
        <span aria-hidden="true">
          {'\u29C9'} {feedback || 'Copy'}
        </span>
      </button>
      <span aria-live="polite" className="sr-only">
        {feedback}
      </span>
    </>
  )
}

function RoomStatus({ room }: { readonly room: string }) {
  const connection = useSelector((state: RootState) => state.session.connection)

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-neutral-800 sm:gap-3 bg-black/60 px-3 py-1.5 font-sans text-sm">
      <span className="flex min-w-0 text-neutral-400">
        Room:&nbsp;
        <span title={room} className="max-w-24 truncate font-semibold text-neutral-100 sm:max-w-48">
          {room}
        </span>
      </span>
      <CopyRoomButton room={room} />
      <span aria-hidden="true" className="h-4 w-px bg-neutral-700" />
      <span
        data-testid="connection"
        className={`flex items-center gap-1.5 ${CONNECTION_TEXT[connection]}`}
      >
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 rounded-full ${CONNECTION_DOT[connection]}`}
        />
        {CONNECTION_LABELS[connection]}
      </span>
    </div>
  )
}

function SettingsButton() {
  return (
    <span title="Settings coming soon" className="inline-flex shrink-0">
      <button
        type="button"
        disabled
        aria-label="Settings (coming soon)"
        className="flex h-9 w-9 cursor-not-allowed items-center justify-center rounded-lg border border-neutral-800 bg-black/60 text-lg text-neutral-600"
      >
        <span aria-hidden="true">{'\u2699\uFE0E'}</span>
      </button>
    </span>
  )
}

export function GameHeader({ room }: GameHeaderProps) {
  return (
    <header className="w-full border-b-2 border-crt-accent bg-linear-to-b from-neutral-950/90 to-black/90 shadow-[0_2px_18px_rgba(255,77,61,0.55)]">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3 bg-neutral-900/80 py-1.5 pr-8 pl-3 [clip-path:polygon(0_0,100%_0,calc(100%-18px)_100%,0_100%)]">
          <Logo />
          <h1 className="font-sans text-2xl font-black italic uppercase tracking-tight sm:text-3xl">
            <span className="bg-linear-to-b from-crt-text to-piece-j bg-clip-text text-transparent">
              Red
            </span>{' '}
            <span className="bg-linear-to-b from-white to-neutral-400 bg-clip-text text-transparent">
              Tetris
            </span>
          </h1>
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {room !== null && <RoomStatus room={room} />}
          <SettingsButton />
        </div>
      </div>
    </header>
  )
}
