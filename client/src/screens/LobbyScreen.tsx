import { useSelector } from 'react-redux'
import { CommandError } from '../components/CommandError'
import { CopyButton } from '../components/CopyButton'
import { ModeDisplay, ModeSelector } from '../components/ModeSelector'
import { PlayerSlots } from '../components/PlayerSlots'
import type { RoomCommands } from '../game/roomCommands'
import { selectIsHost } from '../store/selectors'
import type { RootState } from '../store/store'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../theme/ui'

type LobbyScreenProps = {
  readonly commands: RoomCommands
}

const COPY_BUTTON = `${SECONDARY_BUTTON} min-w-36 shrink-0 whitespace-nowrap px-3`

const startLabel = (playerCount: number) =>
  playerCount <= 1 ? 'Play solo' : `Start with ${playerCount} players`

export function LobbyScreen({ commands }: LobbyScreenProps) {
  const room = useSelector((state: RootState) => state.session.room)
  const players = useSelector((state: RootState) => state.session.players)
  const playerId = useSelector((state: RootState) => state.session.playerId)
  const isHost = useSelector(selectIsHost)
  const hostName = players.find((player) => player.host)?.playerName ?? 'the host'

  return (
    <section className={`${PANEL} flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-6`}>
      <h2 className={PANEL_TITLE}>Waiting room</h2>

      {room !== null && (
        <div className="flex flex-col gap-3 border-b border-neutral-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-sans text-xs text-neutral-400">Room code</p>
            <p
              data-testid="share-code"
              className="break-all font-display text-4xl font-black italic tracking-[0.15em] text-neutral-100"
            >
              {room}
            </p>
          </div>
          <CopyButton
            text={room}
            label={`Copy code ${room}`}
            caption="Copy code"
            className={COPY_BUTTON}
          />
        </div>
      )}

      <PlayerSlots players={players} playerId={playerId} />

      {isHost ? (
        <ModeSelector legend="Mode" onChoose={commands.setMode} />
      ) : (
        <ModeDisplay legend="Mode" />
      )}

      <CommandError />
      {isHost ? (
        <button
          type="button"
          onClick={commands.start}
          className={`${PRIMARY_BUTTON} py-3 text-base`}
        >
          {startLabel(players.length)}
        </button>
      ) : (
        <p
          role="status"
          className="break-words py-3 text-center font-sans text-sm text-neutral-300 motion-safe:animate-pulse"
        >
          Waiting for {hostName} to start{'\u2026'}
        </p>
      )}
    </section>
  )
}
