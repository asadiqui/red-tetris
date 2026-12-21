import { useSelector } from 'react-redux'
import { CommandError } from '../components/CommandError'
import { Board } from '../components/Board'
import { CyberFrame } from '../components/CyberFrame'
import { NextPiece } from '../components/NextPiece'
import { Opponents } from '../components/Opponents'
import type { PieceSource } from '../game/pieceSource'
import { useGameLoop } from '../game/useGameLoop'
import { selectNextPieceType, selectOpponents, selectVisibleBoard } from '../store/selectors'
import type { RootState } from '../store/store'
import { PANEL } from '../theme/ui'

type PlayingScreenProps = {
  readonly pieceSource: PieceSource
}

export function PlayingScreen({ pieceSource }: PlayingScreenProps) {
  const board = useSelector(selectVisibleBoard)
  const nextPiece = useSelector(selectNextPieceType)
  const opponents = useSelector(selectOpponents)
  const toppedOut = useSelector((state: RootState) => state.play.toppedOut)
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
      <div className="flex w-full flex-wrap items-start justify-center gap-4">
        <Board board={board} />
        <div className="flex w-52 flex-col gap-4">
          <CyberFrame size="small" innerClassName="p-4">
            <NextPiece type={nextPiece} />
          </CyberFrame>
          <CyberFrame size="small" innerClassName="p-4">
            <Opponents opponents={opponents} roundRunning />
          </CyberFrame>
        </div>
      </div>
    </section>
  )
}
