import type { BonusMode } from '@red-tetris/shared'
import type { Route } from '../routing/validateRoute'
import { gameOver, joinRequested, joinSucceeded, modeChanged, roundStarted } from '../store/actions'
import { nextLocalRoundId } from './localRound'
import type { PieceSource } from './pieceSource'
import type { ConnectRoom, RoomConnection, RoomStore } from './roomCommands'

export const OFFLINE_PLAYER_ID = 'valarmo'

export const createOfflineRoom =
  (pieceSource: PieceSource): ConnectRoom =>
  (store: RoomStore, route: Route): RoomConnection => {
    const self = { playerId: OFFLINE_PLAYER_ID, playerName: route.playerName }
    let unsubscribe: (() => void) | null = null

    const startRound = () => {
      const roundId = nextLocalRoundId(store.getState().session.roundId)
      store.dispatch(roundStarted({ roundId, players: [self] }))
    }

    const setMode = (mode: BonusMode) => {
      store.dispatch(modeChanged({ mode }))
    }

    const endRoundOnTopOut = () => {
      const { session, play } = store.getState()
      const roundId = play.roundId
      if (session.phase !== 'running' || !play.toppedOut || roundId === null) return
      if (roundId !== session.roundId) return
      store.dispatch(gameOver({ roundId, reason: 'solo_top_out', winner: null }))
    }

    const dispose = () => {
      unsubscribe?.()
      unsubscribe = null
    }

    const join = () => {
      dispose()
      unsubscribe = store.subscribe(endRoundOnTopOut)
      store.dispatch(joinRequested({ room: route.room, playerName: route.playerName }))
      store.dispatch(
        joinSucceeded({
          room: route.room,
          player: { ...self, host: true, active: true },
          phase: 'waiting',
          roundId: null,
          players: [{ ...self, host: true, active: true, spectrum: null }],
        }),
      )
    }

    return {
      commands: { start: startRound, restart: startRound, setMode },
      pieceSource,
      join,
      dispose,
    }
  }
