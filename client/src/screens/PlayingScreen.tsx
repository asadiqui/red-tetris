import { useSelector } from 'react-redux'
import { Arena } from '../components/Arena'
import { CommandError } from '../components/CommandError'
import { Board } from '../components/Board'
import { FastTag } from '../components/FastTag'
import { NextPiece } from '../components/NextPiece'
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
import { PANEL, PANEL_TITLE } from '../theme/ui'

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
  const toppedOut = useSelector((state: RootState) => state.play.toppedOut)
  const paused = useSelector((state: RootState) => state.play.paused)
  const mode = useSelector((state: RootState) => state.session.mode)
  useGameLoop(pieceSource)

  return (
    <section className="flex w-full flex-col items-center gap-4">
      <CommandError />
      <p className="font-sans text-xs text-neutral-500 sm:hidden">
        You need a keyboard to play: arrows to move and rotate, Space to drop.
      </p>
      {toppedOut && (
        <p role="status" className={`${PANEL} px-4 py-2 font-sans text-sm text-crt-accent`}>
          You are out. Waiting for the round to end.
        </p>
      )}
      <Arena
        board={
          <div className="relative">
            <Board board={paused ? EMPTY_BOARD : board} hardDrop={hardDrop} />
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
            {mode === 'increased_gravity' && <FastTag />}
          </div>
        }
        opponents={opponents}
        roundRunning
      />
    </section>
  )
}
