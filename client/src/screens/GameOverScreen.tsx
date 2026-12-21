import type { GameOverReason, PlayerSummary } from '@red-tetris/shared'
import { useSelector } from 'react-redux'
import { CommandError } from '../components/CommandError'
import { Board } from '../components/Board'
import { CyberFrame } from '../components/CyberFrame'
import { Opponents } from '../components/Opponents'
import { Overlay } from '../components/Overlay'
import type { RoomCommands } from '../game/roomCommands'
import { selectIsHost, selectOpponents, selectVisibleBoard } from '../store/selectors'
import type { RootState } from '../store/store'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON } from '../theme/ui'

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
      {reason !== null && (
        <div className="flex w-full flex-wrap items-start justify-center gap-4">
          <Board board={board} />
          <CyberFrame size="small" className="w-52" innerClassName="p-4">
            <Opponents opponents={opponents} roundRunning={false} />
          </CyberFrame>
        </div>
      )}
      <Overlay>
        <div
          className={`${PANEL} flex w-full max-w-md flex-col items-center gap-4 p-6 text-center font-sans text-neutral-300`}
        >
          <div role="status" className="flex flex-col items-center gap-1">
            <h2 className={PANEL_TITLE}>Game over</h2>
            {reason === null ? (
              <p>The last round in this room ended before you joined.</p>
            ) : (
              <>
                <p className="text-2xl font-bold text-neutral-100">
                  {winnerText(winner, playerId)}
                </p>
                <p>{REASON_TEXT[reason]}</p>
              </>
            )}
          </div>
          <CommandError />
          {isHost ? (
            <button
              type="button"
              onClick={commands.restart}
              className={`${PRIMARY_BUTTON} w-full py-3 text-base`}
            >
              Restart
            </button>
          ) : (
            <p className="text-sm text-neutral-400">Waiting for the host to restart.</p>
          )}
        </div>
      </Overlay>
    </section>
  )
}
