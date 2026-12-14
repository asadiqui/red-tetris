import { useEffect } from 'react'
import { useDispatch, useSelector, useStore } from 'react-redux'
import { nextLocalRoundId } from '../game/localRound'
import type { PieceSource } from '../game/pieceSource'
import { useGameLoop } from '../game/useGameLoop'
import { roundStarted } from '../store/actions'
import { selectVisibleBoard } from '../store/selectors'
import type { RootState } from '../store/store'
import { Board } from './Board'

type OfflineGameProps = {
  readonly pieceSource: PieceSource
}

// Solo play without a server
export function OfflineGame({ pieceSource }: OfflineGameProps) {
  const store = useStore<RootState>()
  const dispatch = useDispatch()
  const board = useSelector(selectVisibleBoard)
  const roundId = useSelector((state: RootState) => state.play.roundId)
  const toppedOut = useSelector((state: RootState) => state.play.toppedOut)
  useGameLoop(pieceSource)

  useEffect(() => {
    if (store.getState().play.roundId === null) {
      dispatch(roundStarted({ roundId: nextLocalRoundId(null), players: [] }))
    }
  }, [store, dispatch])

  const playAgain = () => {
    dispatch(roundStarted({ roundId: nextLocalRoundId(roundId), players: [] }))
  }

  return (
    <section className="flex flex-col items-center gap-4">
      <Board board={board} />
      {toppedOut && (
        <div className="flex flex-col items-center gap-2">
          <p role="status" className="text-crt-accent">
            Game over
          </p>
          <button
            type="button"
            onClick={playAgain}
            className="border border-crt-line px-3 py-1 text-crt-accent"
          >
            Play again
          </button>
        </div>
      )}
    </section>
  )
}
