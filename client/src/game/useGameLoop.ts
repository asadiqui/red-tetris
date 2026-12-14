import { useEffect } from 'react'
import { useSelector, useStore } from 'react-redux'
import { selectIsPlaying } from '../store/selectors'
import type { RootState } from '../store/store'
import { TICK_INTERVAL_MS } from './constants'
import { createGameController } from './controller'
import type { PieceSource } from './pieceSource'

const logError = (error: unknown) => {
  console.error('Piece request failed', error)
}

export const useGameLoop = (source: PieceSource, onError: (error: unknown) => void = logError) => {
  const store = useStore<RootState>()
  const playing = useSelector(selectIsPlaying)
  const roundId = useSelector((state: RootState) => state.play.roundId)

  useEffect(() => {
    if (!playing) return
    const controller = createGameController(store, source, onError)
    const onKeyDown = (event: KeyboardEvent) => {
      if (controller.handleKey(event.key, event.repeat)) event.preventDefault()
    }
    controller.start()
    const timer = setInterval(controller.step, TICK_INTERVAL_MS)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', onKeyDown)
      controller.stop()
    }
  }, [playing, roundId, store, source, onError])
}
