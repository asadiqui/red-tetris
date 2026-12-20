import { useSelector } from 'react-redux'
import { CommandError } from '../components/CommandError'
import type { RoomCommands } from '../game/roomCommands'
import { selectIsHost } from '../store/selectors'
import type { RootState } from '../store/store'

type LobbyScreenProps = {
  readonly commands: RoomCommands
}

export function LobbyScreen({ commands }: LobbyScreenProps) {
  const room = useSelector((state: RootState) => state.session.room)
  const players = useSelector((state: RootState) => state.session.players)
  const playerId = useSelector((state: RootState) => state.session.playerId)
  const isHost = useSelector(selectIsHost)

  return (
    <section className="flex flex-col items-center gap-4">
      <h2 className="text-crt-accent">Room {room}</h2>
      <ul aria-label="Players" className="flex flex-col items-center gap-1">
        {players.map((player) => (
          <li key={player.playerId}>
            {player.playerName}
            {player.playerId === playerId && ' (you)'}
            {player.host && ' (host)'}
          </li>
        ))}
      </ul>
      <CommandError />
      {isHost ? (
        <button
          type="button"
          onClick={commands.start}
          className="border border-crt-line px-3 py-1 text-crt-accent"
        >
          Start
        </button>
      ) : (
        <p role="status">Waiting for the host to start the round.</p>
      )}
    </section>
  )
}
