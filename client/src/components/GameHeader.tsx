import { useCallback, useState } from 'react'
import { useSelector } from 'react-redux'
import type { ConnectionStatus } from '../store/actions'
import type { RootState } from '../store/store'
import { SMALL_HEADER_BUTTON } from '../theme/ui'
import { CopyButton } from './CopyButton'
import { HowToPlay } from './HowToPlay'
import { LeaderboardPanel } from './LeaderboardPanel'
import { LeaveButton } from './LeaveButton'
import { MuteButton } from './MuteButton'
import { PauseButton } from './PauseButton'
import { SettingsPanel } from './SettingsPanel'

type GameHeaderProps = {
  readonly room: string | null
}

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

function RoomStatus({ room }: { readonly room: string }) {
  const connection = useSelector((state: RootState) => state.session.connection)

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-neutral-800 bg-black/60 px-3 py-1.5 font-sans text-sm sm:gap-3">
      <span className="flex min-w-0 text-neutral-400">
        Room:&nbsp;
        <span title={room} className="max-w-24 truncate font-semibold text-neutral-100 sm:max-w-48">
          {room}
        </span>
      </span>
      <CopyButton
        text={room}
        label={`Copy room name ${room}`}
        className="shrink-0 whitespace-nowrap rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:border-crt-accent hover:text-crt-accent"
      />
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

export function GameHeader({ room }: GameHeaderProps) {
  const phase = useSelector((state: RootState) => state.session.phase)
  const mode = useSelector((state: RootState) => state.session.mode)
  const toppedOut = useSelector((state: RootState) => state.play.toppedOut)
  const [helpOpen, setHelpOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [leaderboardOpen, setLeaderboardOpen] = useState(false)
  const closeLeaderboard = useCallback(() => setLeaderboardOpen(false), [])

  const inRound = room !== null && phase === 'running'

  // Dialogs are closed during a round, so game keys never land behind one.
  if (helpOpen && inRound) setHelpOpen(false)
  if (settingsOpen && inRound) setSettingsOpen(false)
  if (leaderboardOpen && inRound) setLeaderboardOpen(false)

  return (
    <header className="relative z-50 w-full">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-3 px-4 py-3">
        <h1 className="sr-only">Red Tetris</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          {room !== null && <RoomStatus room={room} />}
          {!inRound && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setLeaderboardOpen(true)}
              className={`${SMALL_HEADER_BUTTON} shrink-0`}
            >
              Leaderboard
            </button>
          )}
          {!inRound && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setSettingsOpen(true)}
              className={`${SMALL_HEADER_BUTTON} shrink-0`}
            >
              Settings
            </button>
          )}
          {!inRound && (
            <button
              type="button"
              aria-label="How to play"
              onClick={() => setHelpOpen(true)}
              className={`${SMALL_HEADER_BUTTON} w-9 shrink-0 px-0 font-bold`}
            >
              <span aria-hidden="true">?</span>
            </button>
          )}
          {inRound && <PauseButton />}
          <MuteButton />
          {room !== null && <LeaveButton forfeits={inRound && !toppedOut} />}
        </div>
      </div>
      {helpOpen && <HowToPlay onClose={() => setHelpOpen(false)} />}
      {leaderboardOpen && (
        <LeaderboardPanel
          onClose={closeLeaderboard}
          initialMode={room === null ? 'classic' : mode}
        />
      )}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
    </header>
  )
}
