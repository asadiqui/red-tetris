import type { GameOverReason, PlayerSummary } from '@red-tetris/shared'
import { useSelector } from 'react-redux'
import { CommandError } from '../components/CommandError'
import { Board } from '../components/Board'
import { Opponents } from '../components/Opponents'
import type { RoomCommands } from '../game/roomCommands'
import { selectIsHost, selectOpponents, selectVisibleBoard } from '../store/selectors'
import type { RootState } from '../store/store'

type GameOverScreenProps = {
  readonly commands: RoomCommands
}

const REASON_TEXT: Readonly<Record<GameOverReason, string>> = {
  last_player: 'Last player standing.',
  no_active_players: 'Every player topped out.',
  solo_top_out: 'The solo round ended with a top-out.',
}

const winnerText = (winner: PlayerSummary | null, playerId: string | null): string => {
  if (winner === null) return 'No winner'
  return winner.playerId === playerId ? 'You win!' : `${winner.playerName} wins`
}

export function GameOverScreen({ commands }: GameOverScreenProps) {
  const winner = useSelector((state: RootState) => state.session.winner)
  const reason = useSelector((state: RootState) => state.session.gameOverReason)
  const playerId = useSelector((state: RootState) => state.session.playerId)
  const isHost = useSelector(selectIsHost)
  const board = useSelector(selectVisibleBoard)
  const opponents = useSelector(selectOpponents)

  return (
    <section className="flex w-full flex-col items-center gap-4">
      <div role="status" className="flex flex-col items-center gap-1">
        <h2 className="text-crt-accent">Game over</h2>
        {reason === null ? (
          <p>The last round in this room ended before you joined.</p>
        ) : (
          <>
            <p>{winnerText(winner, playerId)}</p>
            <p>{REASON_TEXT[reason]}</p>
          </>
        )}
      </div>
      <CommandError />
      {isHost ? (
        <button
          type="button"
          onClick={commands.restart}
          className="border border-crt-line px-3 py-1 text-crt-accent"
        >
          Restart
        </button>
      ) : (
        <p>Waiting for the host to restart.</p>
      )}
      {reason !== null && (
        <div className="flex w-full flex-wrap items-start justify-center gap-4">
          <Board board={board} />
          <Opponents opponents={opponents} roundRunning={false} />
        </div>
      )}
    </section>
  )
}
