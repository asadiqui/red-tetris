import { createAction } from '@reduxjs/toolkit'
import type { Palette } from './settings'
import type {
  AckFailure,
  BonusGameOverPayload,
  BonusMode,
  GameRoundData,
  PenaltyReceivedPayload,
  PieceRequestData,
  PlayerEliminatedPayload,
  RoomHostChangedPayload,
  RoomJoinData,
  RoomJoinPayload,
  RoomModeData,
  RoomPlayerJoinedPayload,
  RoomPlayerLeftPayload,
  ScoreUpdatedPayload,
  SpectrumUpdatedPayload,
} from '@red-tetris/shared'

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected'
export type ClientError = AckFailure['error']

type WithMode<T> = T & { readonly mode?: BonusMode }

export const connectionChanged = createAction<ConnectionStatus>('session/connectionChanged')
export const connectionLost = createAction('session/connectionLost')
export const joinRequested =
  createAction<Omit<RoomJoinPayload, 'requestId'>>('session/joinRequested')
export const joinSucceeded = createAction<WithMode<RoomJoinData>>('session/joinSucceeded')
export const joinFailed = createAction<ClientError>('session/joinFailed')
export const playerJoined = createAction<RoomPlayerJoinedPayload>('session/playerJoined')
export const playerLeft = createAction<RoomPlayerLeftPayload>('session/playerLeft')
export const hostChanged = createAction<RoomHostChangedPayload>('session/hostChanged')
export const modeChanged = createAction<RoomModeData>('session/modeChanged')
export const spectrumUpdated = createAction<SpectrumUpdatedPayload>('session/spectrumUpdated')
export const playerEliminated = createAction<PlayerEliminatedPayload>('session/playerEliminated')
export type ScoreUpdate = Pick<ScoreUpdatedPayload, 'roundId' | 'playerId' | 'totalScore'>
export const scoreUpdated = createAction<ScoreUpdate>('session/scoreUpdated')
export const errorReported = createAction<ClientError>('session/errorReported')

export const roundStarted = createAction<WithMode<GameRoundData>>('round/started')
export const gameOver = createAction<BonusGameOverPayload>('round/over')

export const piecesReceived = createAction<PieceRequestData>('play/piecesReceived')
export const spawnNext = createAction('play/spawnNext')
export const movedLeft = createAction('play/movedLeft')
export const movedRight = createAction('play/movedRight')
export const rotated = createAction('play/rotated')
export const ticked = createAction('play/ticked')
export const softDropRequested = createAction('play/softDropRequested')
export const hardDropped = createAction('play/hardDropped')
export const clearAccepted = createAction<{ readonly roundId: string; readonly count: number }>(
  'play/clearAccepted',
)
export const pauseToggled = createAction('play/pauseToggled')
export const penaltyReceived = createAction<PenaltyReceivedPayload>('play/penaltyReceived')
export const spectrumPublished = createAction('play/spectrumPublished')

export const paletteChosen = createAction<Palette>('settings/paletteChosen')
export const volumeChosen = createAction<number>('settings/volumeChosen')
export const muteToggled = createAction('settings/muteToggled')
