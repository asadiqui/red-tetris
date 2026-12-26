import { useSelector } from 'react-redux'
import { Arena } from '../components/Arena'
import { CommandError } from '../components/CommandError'
import { Board } from '../components/Board'
import { LevelPanel } from '../components/LevelPanel'
import { ModeTag } from '../components/ModeTag'
import { NextPiece } from '../components/NextPiece'
import { RoundStatus } from '../components/RoundStatus'
import { ScorePanel } from '../components/ScorePanel'
import { createBoard } from '../engine/board'
import type { PieceSource } from '../game/pieceSource'
import { useGameLoop } from '../game/useGameLoop'
import {
  selectNextPieceType,
  selectOpponents,
  selectOwnScore,
  selectVisibleBoard,
} from '../store/selectors'
import type { RootState } from '../store/store'
import { PANEL_TITLE } from '../theme/ui'

const EMPTY_BOARD = createBoard()

type PlayingScreenProps = {
  readonly pieceSource: PieceSource
}

export function PlayingScreen({ pieceSource }: PlayingScreenProps) {
  const board = useSelector(selectVisibleBoard)
  const nextPiece = useSelector(selectNextPieceType)
  const opponents = useSelector(selectOpponents)
  const ownScore = useSelector(selectOwnScore)
  const hardDrop = useSelector((state: RootState) => state.play.lastHardDrop)
  const lineClear = useSelector((state: RootState) => state.play.lastLineClear)
  const lines = useSelector((state: RootState) => state.play.acceptedLines)
  const paused = useSelector((state: RootState) => state.play.paused)
  const mode = useSelector((state: RootState) => state.session.mode)
  useGameLoop(pieceSource)

  return (
    <section className="flex w-full flex-col items-center gap-4">
      <CommandError />
      <p className="font-sans text-xs text-neutral-500 sm:hidden">
        You need a keyboard to play: arrows to move and rotate, Space to drop.
      </p>
      <RoundStatus />
      <Arena
        board={
          <div className="relative">
            <Board board={paused ? EMPTY_BOARD : board} hardDrop={hardDrop} lineClear={lineClear} />
            {paused && (
              <div
                role="status"
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center font-sans"
              >
                <p className={PANEL_TITLE}>Paused</p>
                <p className="text-sm text-neutral-300">Press P or Resume to continue.</p>
              </div>
            )}
          </div>
        }
        next={<NextPiece type={nextPiece} />}
        score={
          <div className="flex flex-col items-center gap-3">
            <div className="w-full">
              <ScorePanel score={ownScore} />
            </div>
            {mode === 'score_rush' && <LevelPanel lines={lines} />}
            {mode !== 'classic' && <ModeTag mode={mode} />}
          </div>
        }
        opponents={opponents}
        roundRunning
      />
    </section>
  )
}
