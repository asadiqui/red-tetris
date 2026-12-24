import { useSelector } from 'react-redux'
import { CommandError } from '../components/CommandError'
import { CopyButton } from '../components/CopyButton'
import { ModeSelector } from '../components/ModeSelector'
import { MODE_TEXT } from '../components/modeText'
import type { RoomCommands } from '../game/roomCommands'
import { selectIsHost } from '../store/selectors'
import type { RootState } from '../store/store'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from '../theme/ui'

type LobbyScreenProps = {
  readonly commands: RoomCommands
}

const CARD_COLORS = [
  'bg-piece-i',
  'bg-piece-l',
  'bg-piece-o',
  'bg-piece-s',
  'bg-piece-t',
  'bg-piece-j',
  'bg-piece-z',
]

const YOUR_CARD =
  'border-crt-accent bg-linear-to-r from-crt-accent/20 to-black/50 shadow-[0_0_14px_rgba(255,77,61,0.35)]'
const OTHER_CARD = 'border-neutral-800 bg-black/50'

export function LobbyScreen({ commands }: LobbyScreenProps) {
  const room = useSelector((state: RootState) => state.session.room)
  const players = useSelector((state: RootState) => state.session.players)
  const playerId = useSelector((state: RootState) => state.session.playerId)
  const isHost = useSelector(selectIsHost)
  const mode = useSelector((state: RootState) => state.session.mode)

  return (
    <section className={`${PANEL} flex w-full max-w-2xl flex-col gap-6 p-5 sm:p-6`}>
      <h2 className={PANEL_TITLE}>Waiting room</h2>

      {room !== null && (
        <div className="flex flex-col items-center gap-2 rounded-md border border-neutral-800 bg-black/40 p-4 text-center">
          <p className="font-sans text-xs font-bold uppercase tracking-wide text-neutral-400">
            Share this code with friends
          </p>
          <p
            data-testid="share-code"
            className="max-w-full break-all font-display text-4xl font-black italic tracking-[0.2em] text-neutral-100 sm:text-5xl"
          >
            {room}
          </p>
          <CopyButton text={room} label={`Copy room code ${room}`} className={SECONDARY_BUTTON} />
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="font-sans text-sm font-bold text-neutral-200">
          Players <span className="text-neutral-500">({players.length})</span>
        </h3>
        <ul aria-label="Players" className="grid gap-2 sm:grid-cols-2">
          {players.map((player, index) => {
            const isYou = player.playerId === playerId
            return (
              <li
                key={player.playerId}
                aria-current={isYou ? 'true' : undefined}
                className={`flex min-w-0 items-center gap-3 rounded-md border px-3 py-2 font-sans ${isYou ? YOUR_CARD : OTHER_CARD}`}
              >
                <span
                  aria-hidden="true"
                  className={`h-6 w-6 shrink-0 rounded-xs ${CARD_COLORS[index % CARD_COLORS.length]}`}
                />
                <span
                  title={player.playerName}
                  className="min-w-0 flex-1 truncate text-neutral-100"
                >
                  {player.playerName}
                </span>
                {isYou && (
                  <span className="rounded bg-crt-accent px-1.5 py-0.5 text-xs font-bold text-black">
                    You
                  </span>
                )}
                {player.host && (
                  <span className="rounded bg-crt-accent/20 px-1.5 py-0.5 text-xs font-bold text-crt-accent">
                    Host
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      {isHost ? (
        <ModeSelector legend="Mode" onChoose={commands.setMode} />
      ) : (
        <p aria-live="polite" data-testid="mode" className="font-sans text-sm text-neutral-400">
          Mode: <strong className="text-neutral-100">{MODE_TEXT[mode].name}</strong>.{' '}
          {MODE_TEXT[mode].description}
        </p>
      )}

      <CommandError />
      {isHost ? (
        <button
          type="button"
          onClick={commands.start}
          className={`${PRIMARY_BUTTON} py-3 text-base`}
        >
          Start
        </button>
      ) : (
        <p role="status" className="text-center font-sans text-sm text-neutral-400">
          Waiting for the host to start the round.
        </p>
      )}
    </section>
  )
}
