import { useEffect, useRef } from 'react'
import { useSelector, useStore } from 'react-redux'
import { isRoundActive, selectIsPlaying } from '../store/selectors'
import type { RootState } from '../store/store'
import { createGameController, type GameController } from './controller'
import { tickIntervalFor } from './level'
import type { PieceSource } from './pieceSource'

const logError = (error: unknown) => {
  console.error('Piece request failed', error)
}

const isPrintShortcut = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p'

export const useGameLoop = (source: PieceSource, onError: (error: unknown) => void = logError) => {
  const store = useStore<RootState>()
  const active = useSelector((state: RootState) => isRoundActive(state.play))
  const playing = useSelector(selectIsPlaying)
  const roundId = useSelector((state: RootState) => state.play.roundId)
  const tickInterval = useSelector((state: RootState) =>
    tickIntervalFor(state.session.mode, state.play.acceptedLines),
  )
  const currentController = useRef<GameController | null>(null)
  const interrupted = useRef<{ roundId: string | null; msToNextTick: number } | null>(null)

  useEffect(() => {
    if (!active) return
    const controller = createGameController(store, source, onError)
    const onKeyDown = (event: KeyboardEvent) => {
      if (isPrintShortcut(event)) return
      if (controller.handleKey(event.key, event.repeat)) event.preventDefault()
    }
    currentController.current = controller
    controller.start()
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      controller.stop()
    }
  }, [active, roundId, store, source, onError])

  useEffect(() => {
    if (!playing) return
    const step = () => {
      nextTickAt = performance.now() + tickInterval
      currentController.current?.step()
    }
    const resumed = interrupted.current?.roundId === roundId ? interrupted.current : null
    const firstDelay = Math.min(resumed?.msToNextTick ?? tickInterval, tickInterval)
    let nextTickAt = performance.now() + firstDelay
    let interval: ReturnType<typeof setInterval> | undefined
    const firstTick = setTimeout(() => {
      interval = setInterval(step, tickInterval)
      step()
    }, firstDelay)
    return () => {
      clearTimeout(firstTick)
      clearInterval(interval)
      interrupted.current = {
        roundId,
        msToNextTick: Math.max(0, nextTickAt - performance.now()),
      }
    }
  }, [playing, roundId, tickInterval])
}
