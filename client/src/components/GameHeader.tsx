import { useCallback, useState } from 'react'
import { useSelector } from 'react-redux'
import type { ConnectionStatus } from '../store/actions'
import type { RootState } from '../store/store'
import { CopyButton } from './CopyButton'
import { HeaderMenu, type HeaderPanel } from './HeaderMenu'
import { HowToPlay } from './HowToPlay'
import { LeaderboardPanel } from './LeaderboardPanel'
import { LeaveButton } from './LeaveButton'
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

type RoomStatusProps = {
  readonly room: string
  readonly canCopy: boolean
}

function RoomStatus({ room, canCopy }: RoomStatusProps) {
  const connection = useSelector((state: RootState) => state.session.connection)
  const label = CONNECTION_LABELS[connection]

  return (
    <div className="flex min-w-0 items-center gap-2 font-sans text-sm">
      <span className="flex min-w-0 text-neutral-400">
        <span className="hidden md:inline">Room&nbsp;</span>
        <span title={room} className="max-w-32 truncate font-semibold text-neutral-100 md:max-w-48">
          {room}
        </span>
      </span>
      {canCopy && (
        <CopyButton
          text={room}
          label={`Copy room name ${room}`}
          className="hidden shrink-0 whitespace-nowrap rounded border border-neutral-700 px-2 py-0.5 text-xs text-neutral-300 hover:border-crt-accent hover:text-crt-accent md:block"
        />
      )}
      <span
        data-testid="connection"
        title={label}
        className={`flex shrink-0 items-center gap-1.5 ${CONNECTION_TEXT[connection]}`}
      >
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 rounded-full ${CONNECTION_DOT[connection]}`}
        />
        <span className={connection === 'connected' ? 'sr-only' : ''}>{label}</span>
      </span>
    </div>
  )
}

export function GameHeader({ room }: GameHeaderProps) {
  const phase = useSelector((state: RootState) => state.session.phase)
  const mode = useSelector((state: RootState) => state.session.mode)
  const toppedOut = useSelector((state: RootState) => state.play.toppedOut)
  const [openPanel, setOpenPanel] = useState<HeaderPanel | null>(null)
  const closePanel = useCallback(() => setOpenPanel(null), [])

  const inRound = room !== null && phase === 'running'

  // Dialogs are closed during a round, so game keys never land behind one.
  if (openPanel !== null && inRound) setOpenPanel(null)

  return (
    <header className="relative z-50 w-full">
      <div className="mx-auto flex min-h-14 max-w-5xl items-center justify-between gap-2 px-4 py-1.5">
        <h1 className="sr-only">Red Tetris</h1>
        <div className="flex min-w-0 items-center gap-2 md:gap-3">
          {room !== null && (
            <>
              <LeaveButton forfeits={inRound && !toppedOut} />
              <span aria-hidden="true" className="h-5 w-px shrink-0 bg-neutral-700" />
              <RoomStatus room={room} canCopy={!inRound && phase !== 'waiting'} />
            </>
          )}
        </div>
        {inRound ? <PauseButton /> : <HeaderMenu openPanel={openPanel} onOpen={setOpenPanel} />}
      </div>
      {openPanel === 'help' && <HowToPlay onClose={closePanel} />}
      {openPanel === 'leaderboard' && (
        <LeaderboardPanel onClose={closePanel} initialMode={room === null ? 'classic' : mode} />
      )}
      {openPanel === 'settings' && <SettingsPanel onClose={closePanel} />}
    </header>
  )
}
