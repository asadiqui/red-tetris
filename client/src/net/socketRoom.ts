import type { Ack, BonusMode, ErrorCode } from '@red-tetris/shared'
import { spectrum } from '../engine/board'
import type { PieceSource } from '../game/pieceSource'
import { playReports, type PlayReport } from '../game/playReports'
import type { ConnectRoom, RoomConnection } from '../game/roomCommands'
import {
  clearAccepted,
  connectionChanged,
  connectionLost,
  errorReported,
  gameOver,
  hostChanged,
  joinFailed,
  joinRequested,
  joinSucceeded,
  modeChanged,
  penaltyReceived,
  playerEliminated,
  playerJoined,
  playerLeft,
  scoreUpdated,
  roundStarted,
  spectrumPublished,
  spectrumUpdated,
} from '../store/actions'
import { createCommandSender, type CommandSender, type RoomSocket } from './commands'
import { CommandFailedError, ConnectionClosedError } from './errors'

export type OpenSocket = () => RoomSocket

type Live = {
  readonly socket: RoomSocket
  readonly sender: CommandSender
  readonly unsubscribe: () => void
}

const EXPECTED_RACE_ERRORS: ReadonlySet<ErrorCode> = new Set([
  'GAME_NOT_RUNNING',
  'ROUND_MISMATCH',
  'PLAYER_NOT_ACTIVE',
])

const onSendRejected = (error: unknown) => {
  if (!(error instanceof ConnectionClosedError)) console.error('Command failed', error)
}

export const createSocketRoom =
  (openSocket: OpenSocket): ConnectRoom =>
  (store, route): RoomConnection => {
    let live: Live | null = null
    let nextEventNumber = 1

    const isCurrent = (socket: RoomSocket) => live?.socket === socket

    const close = () => {
      if (live === null) return
      const { socket, sender, unsubscribe } = live
      live = null
      unsubscribe()
      sender.close()
      socket.disconnect()
    }

    const reportUnexpectedFailure = (ack: Ack<unknown>) => {
      if (!ack.ok && !EXPECTED_RACE_ERRORS.has(ack.error.code)) {
        store.dispatch(errorReported(ack.error))
      }
    }

    const recordOwnScore = (ack: Ack<{ readonly totalScore?: unknown }>, roundId: string) => {
      const { playerId } = store.getState().session
      if (!ack.ok || typeof ack.data.totalScore !== 'number' || playerId === null) return
      store.dispatch(scoreUpdated({ roundId, playerId, totalScore: ack.data.totalScore }))
    }

    const sendReport = (sender: CommandSender, report: PlayReport, roundId: string) => {
      switch (report.kind) {
        case 'spectrum': {
          store.dispatch(spectrumPublished())
          const { board, spectrumSequence } = store.getState().play
          sender
            .send('spectrum:update', {
              roundId,
              sequence: spectrumSequence,
              heights: spectrum(board),
            })
            .then(reportUnexpectedFailure, onSendRejected)
          return
        }
        case 'linesCleared':
          sender
            .send('game:linesCleared', {
              roundId,
              eventId: `clear-${nextEventNumber++}`,
              count: report.count,
            })
            .then((ack) => {
              reportUnexpectedFailure(ack)
              if (ack.ok) store.dispatch(clearAccepted({ roundId, count: report.count }))
              recordOwnScore(ack, roundId)
            }, onSendRejected)
          return
        case 'softDrop':
          sender
            .send('game:softDrop', {
              roundId,
              eventId: `soft-${nextEventNumber++}`,
            })
            .then((ack) => {
              reportUnexpectedFailure(ack)
              recordOwnScore(ack, roundId)
            }, onSendRejected)
          return
        case 'topOut':
          sender
            .send('player:topOut', { roundId, eventId: `topout-${nextEventNumber++}` })
            .then(reportUnexpectedFailure, onSendRejected)
          return
      }
    }

    // Compares the board before and after every dispatch and tells the server what changed
    const watchPlay = (sender: CommandSender) => {
      let previous = store.getState().play
      return store.subscribe(() => {
        const current = store.getState().play
        const before = previous
        previous = current
        const reports = playReports(before, current)
        if (current.roundId === null) return
        for (const report of reports) sendReport(sender, report, current.roundId)
      })
    }

    const listen = (socket: RoomSocket) => {
      const dispatchIfCurrent = (action: Parameters<typeof store.dispatch>[0]) => {
        if (isCurrent(socket)) store.dispatch(action)
      }
      const onConnectionLost = () => {
        if (!isCurrent(socket)) return
        close()
        store.dispatch(connectionLost())
      }
      socket.on('connect', () => dispatchIfCurrent(connectionChanged('connected')))
      socket.on('disconnect', onConnectionLost)
      socket.on('connect_error', onConnectionLost)
      socket.on('room:playerJoined', (payload) => dispatchIfCurrent(playerJoined(payload)))
      socket.on('room:playerLeft', (payload) => dispatchIfCurrent(playerLeft(payload)))
      socket.on('room:hostChanged', (payload) => dispatchIfCurrent(hostChanged(payload)))
      socket.on('room:modeChanged', (payload) => dispatchIfCurrent(modeChanged(payload)))
      socket.on('game:started', (payload) => dispatchIfCurrent(roundStarted(payload)))
      socket.on('game:restarted', (payload) => dispatchIfCurrent(roundStarted(payload)))
      socket.on('game:over', (payload) => dispatchIfCurrent(gameOver(payload)))
      socket.on('spectrum:updated', (payload) => dispatchIfCurrent(spectrumUpdated(payload)))
      socket.on('penalty:received', (payload) => dispatchIfCurrent(penaltyReceived(payload)))
      socket.on('player:eliminated', (payload) => dispatchIfCurrent(playerEliminated(payload)))
      socket.on('score:updated', (payload) => dispatchIfCurrent(scoreUpdated(payload)))
    }

    const join = () => {
      close()
      const socket = openSocket()
      const sender = createCommandSender(socket)
      live = { socket, sender, unsubscribe: watchPlay(sender) }
      listen(socket)
      store.dispatch(connectionChanged('connecting'))
      store.dispatch(joinRequested({ room: route.room, playerName: route.playerName }))
      sender.send('room:join', { room: route.room, playerName: route.playerName }).then((ack) => {
        if (!isCurrent(socket)) return
        store.dispatch(ack.ok ? joinSucceeded(ack.data) : joinFailed(ack.error))
      }, onSendRejected)
    }

    // The round itself starts from the game:started / game:restarted notification
    const sendHostCommand = (name: 'game:start' | 'game:restart') => {
      if (live === null) return
      live.sender.send(name, {}).then((ack) => {
        if (!ack.ok) store.dispatch(errorReported(ack.error))
      }, onSendRejected)
    }

    // Like a round start, the change itself comes from the notification: room:modeChanged
    const setMode = (mode: BonusMode) => {
      if (live === null) return
      live.sender.send('room:setMode', { mode }).then((ack) => {
        if (!ack.ok) store.dispatch(errorReported(ack.error))
      }, onSendRejected)
    }

    const pieceSource: PieceSource = async (request) => {
      if (live === null) throw new ConnectionClosedError()
      const ack = await live.sender.send('piece:request', request)
      if (ack.ok) return ack.data
      // Show it: the loop stops asking after a refusal, so the game would look frozen.
      reportUnexpectedFailure(ack)
      throw new CommandFailedError(ack.error)
    }

    return {
      commands: {
        start: () => sendHostCommand('game:start'),
        restart: () => sendHostCommand('game:restart'),
        setMode,
      },
      pieceSource,
      join,
      dispose: close,
    }
  }
