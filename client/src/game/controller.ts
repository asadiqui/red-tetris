import type { UnknownAction } from '@reduxjs/toolkit'
import { pauseToggled, piecesReceived, spawnNext, ticked } from '../store/actions'
import { isRoundActive } from '../store/selectors'
import type { RootState } from '../store/store'
import { PIECE_BATCH_SIZE, REFILL_THRESHOLD } from './constants'
import { bindingForKey } from './keys'
import type { PieceSource } from './pieceSource'

export type GameStore = {
  readonly dispatch: (action: UnknownAction) => unknown
  readonly getState: () => RootState
}

export type GameController = {
  readonly start: () => void
  readonly step: () => void
  readonly handleKey: (key: string, repeat: boolean) => boolean
  readonly stop: () => void
}

export const createGameController = (
  store: GameStore,
  source: PieceSource,
  onError: (error: unknown) => void,
): GameController => {
  let stopped = false
  let requesting = false
  // piece:request is a read by index: a refused request would be refused again,
  // so after one failure this controller (one per round) stops asking.
  let requestFailed = false

  const play = () => store.getState().play
  const active = () => !stopped && isRoundActive(play())

  const spawnIfIdle = () => {
    if (play().piece === null) store.dispatch(spawnNext())
  }

  const requestPieces = () => {
    const state = play()
    if (!active() || requesting || requestFailed || state.roundId === null) return
    if (state.buffer.length >= REFILL_THRESHOLD) return
    requesting = true
    source({
      roundId: state.roundId,
      fromIndex: state.nextRequestIndex,
      count: PIECE_BATCH_SIZE,
    }).then(
      (data) => {
        requesting = false
        if (stopped) return
        store.dispatch(piecesReceived(data))
        spawnIfIdle()
      },
      (error: unknown) => {
        requesting = false
        requestFailed = true
        if (!stopped) onError(error)
      },
    )
  }

  const start = () => {
    if (!active()) return
    spawnIfIdle()
    requestPieces()
  }

  const step = () => {
    if (!active() || play().paused) return
    if (play().piece === null) {
      store.dispatch(spawnNext())
    } else {
      store.dispatch(ticked())
      spawnIfIdle()
    }
    requestPieces()
  }

  const handleKey = (key: string, repeat: boolean): boolean => {
    const binding = bindingForKey(key)
    if (binding === null || !active()) return false
    if (play().paused && binding.action !== pauseToggled) return false
    if (repeat && !binding.repeats) return true
    store.dispatch(binding.action())
    spawnIfIdle()
    requestPieces()
    return true
  }

  const stop = () => {
    stopped = true
  }

  return { start, step, handleKey, stop }
}
