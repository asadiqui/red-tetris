import type { BonusGameOverReason, PlayerSummary } from '@red-tetris/shared'
import { useSelector } from 'react-redux'
import { Arena } from '../components/Arena'
import { CommandError } from '../components/CommandError'
import { Board } from '../components/Board'
import { ModeSelector } from '../components/ModeSelector'
import { MODE_TEXT } from '../components/modeText'
import { Overlay } from '../components/Overlay'
import { Scoreboard } from '../components/Scoreboard'
import type { RoomCommands } from '../game/roomCommands'
import {
  selectIsHost,
  selectOpponents,
  selectRankedScores,
  selectVisibleBoard,
} from '../store/selectors'
import type { RootState } from '../store/store'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON } from '../theme/ui'

type GameOverScreenProps = {
  readonly commands: RoomCommands
}

const REASON_TEXT: Readonly<Record<BonusGameOverReason, string>> = {
  last_player: 'Last player standing.',
  no_active_players: 'Every player topped out.',
  highest_score: 'Highest score.',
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
  const mode = useSelector((state: RootState) => state.session.mode)
  const board = useSelector(selectVisibleBoard)
  const opponents = useSelector(selectOpponents)
  const rankedScores = useSelector(selectRankedScores)

  return (
    <section className="flex w-full flex-col items-center gap-4">
      {reason !== null && (
        <Arena board={<Board board={board} />} opponents={opponents} roundRunning={false} />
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
          {reason !== null && (
            <Scoreboard players={rankedScores} playerId={playerId} winnerId={winner?.playerId} />
          )}
          {isHost ? (
            <ModeSelector legend="Next round" onChoose={commands.setMode} compact />
          ) : (
            <p aria-live="polite" data-testid="mode" className="text-sm text-neutral-400">
              Next round: <strong className="text-neutral-100">{MODE_TEXT[mode].name}</strong>
            </p>
          )}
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
