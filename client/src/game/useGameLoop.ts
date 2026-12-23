import { useEffect } from 'react'
import { useSelector, useStore } from 'react-redux'
import { selectIsPlaying } from '../store/selectors'
import type { RootState } from '../store/store'
import { TICK_INTERVAL_BY_MODE } from './constants'
import { createGameController } from './controller'
import type { PieceSource } from './pieceSource'

const logError = (error: unknown) => {
  console.error('Piece request failed', error)
}

export const useGameLoop = (source: PieceSource, onError: (error: unknown) => void = logError) => {
  const store = useStore<RootState>()
  const playing = useSelector(selectIsPlaying)
  const roundId = useSelector((state: RootState) => state.play.roundId)

  const tickInterval = useSelector((state: RootState) => TICK_INTERVAL_BY_MODE[state.session.mode])

  useEffect(() => {
    if (!playing) return
    const controller = createGameController(store, source, onError)
    const onKeyDown = (event: KeyboardEvent) => {
      if (controller.handleKey(event.key, event.repeat)) event.preventDefault()
    }
    controller.start()
    const timer = setInterval(controller.step, tickInterval)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', onKeyDown)
      controller.stop()
    }
  }, [playing, roundId, tickInterval, store, source, onError])
}
