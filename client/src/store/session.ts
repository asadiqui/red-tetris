import type {
  BonusGameOverReason,
  BonusMode,
  Player,
  PlayerSummary,
  RoomPhase,
  RoomPlayer,
  Spectrum,
} from '@red-tetris/shared'
import type { UnknownAction } from '@reduxjs/toolkit'
import {
  connectionChanged,
  connectionLost,
  errorReported,
  gameOver,
  hostChanged,
  joinFailed,
  joinRequested,
  joinSucceeded,
  modeChanged,
  playerEliminated,
  playerJoined,
  playerLeft,
  roundStarted,
  scoreUpdated,
  spectrumUpdated,
  type ClientError,
  type ConnectionStatus,
} from './actions'

export type SessionPhase = 'idle' | 'joining' | RoomPhase | 'locked' | 'error' | 'disconnected'

export type SessionPlayer = Player & { readonly spectrum: Spectrum; readonly score: number }

export type SessionState = {
  readonly connection: ConnectionStatus
  readonly phase: SessionPhase
  readonly room: string | null
  readonly playerId: string | null
  readonly roundId: string | null
  readonly mode: BonusMode
  readonly players: readonly SessionPlayer[]
  readonly winner: PlayerSummary | null
  readonly gameOverReason: BonusGameOverReason | null
  readonly lastError: ClientError | null
  readonly lastPlayerName: string | null
}

export const ZERO_SPECTRUM: Spectrum = Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as const)

export const initialSessionState: SessionState = {
  connection: 'disconnected',
  phase: 'idle',
  room: null,
  playerId: null,
  roundId: null,
  mode: 'classic',
  players: [],
  winner: null,
  gameOverReason: null,
  lastError: null,
  lastPlayerName: null,
}

const knownMode = (mode: BonusMode): BonusMode =>
  mode === 'increased_gravity' || mode === 'score_rush' ? mode : 'classic'

const toSessionPlayer = (player: Player | RoomPlayer): SessionPlayer => ({
  playerId: player.playerId,
  playerName: player.playerName,
  host: player.host,
  active: player.active,
  spectrum: ('spectrum' in player ? player.spectrum : null) ?? ZERO_SPECTRUM,
  score: 0,
})

const updatePlayer = (
  state: SessionState,
  playerId: string,
  change: Partial<SessionPlayer>,
): SessionState => ({
  ...state,
  players: state.players.map((member) =>
    member.playerId === playerId ? { ...member, ...change } : member,
  ),
})

export const sessionReducer = (
  state: SessionState = initialSessionState,
  action: UnknownAction,
): SessionState => {
  if (connectionChanged.match(action)) return { ...state, connection: action.payload }
  if (connectionLost.match(action)) {
    return { ...state, connection: 'disconnected', phase: 'disconnected' }
  }
  if (joinRequested.match(action)) {
    return {
      ...state,
      phase: 'joining',
      room: action.payload.room,
      lastError: null,
      lastPlayerName: action.payload.playerName,
    }
  }
  if (joinSucceeded.match(action)) {
    const data = action.payload
    return {
      ...state,
      phase: data.phase,
      room: data.room,
      playerId: data.player.playerId,
      roundId: data.roundId,
      mode: knownMode(data.mode ?? 'classic'),
      players: data.players.map(toSessionPlayer),
      // The join acknowledgement does not say how an earlier round ended.
      winner: null,
      gameOverReason: null,
      lastError: null,
    }
  }
  if (joinFailed.match(action)) {
    const phase = action.payload.code === 'ROOM_LOCKED' ? 'locked' : 'error'
    return { ...state, phase, lastError: action.payload }
  }
  if (playerJoined.match(action)) {
    const known = state.players.some((member) => member.playerId === action.payload.player.playerId)
    return known
      ? state
      : { ...state, players: [...state.players, toSessionPlayer(action.payload.player)] }
  }
  if (playerLeft.match(action)) {
    return {
      ...state,
      players: state.players.filter((member) => member.playerId !== action.payload.playerId),
    }
  }
  if (hostChanged.match(action)) {
    return {
      ...state,
      players: state.players.map((member) => ({
        ...member,
        host: member.playerId === action.payload.playerId,
      })),
    }
  }
  if (modeChanged.match(action)) {
    return { ...state, mode: knownMode(action.payload.mode), lastError: null }
  }
  if (roundStarted.match(action)) {
    const inRound = new Set(action.payload.players.map((member) => member.playerId))
    return {
      ...state,
      phase: 'running',
      roundId: action.payload.roundId,
      mode: knownMode(action.payload.mode ?? state.mode),
      winner: null,
      gameOverReason: null,
      lastError: null,
      players: state.players.map((member) => ({
        ...member,
        active: inRound.has(member.playerId),
        spectrum: ZERO_SPECTRUM,
        score: 0,
      })),
    }
  }

  if (spectrumUpdated.match(action)) {
    return action.payload.roundId === state.roundId
      ? updatePlayer(state, action.payload.playerId, { spectrum: action.payload.heights })
      : state
  }

  if (scoreUpdated.match(action)) {
    return action.payload.roundId === state.roundId
      ? updatePlayer(state, action.payload.playerId, { score: action.payload.totalScore })
      : state
  }
  if (playerEliminated.match(action)) {
    return action.payload.roundId === state.roundId
      ? updatePlayer(state, action.payload.playerId, { active: false })
      : state
  }
  if (gameOver.match(action)) {
    return action.payload.roundId === state.roundId
      ? {
          ...state,
          phase: 'over',
          winner: action.payload.winner,
          gameOverReason: action.payload.reason,
        }
      : state
  }
  if (errorReported.match(action)) return { ...state, lastError: action.payload }
  return state
}
