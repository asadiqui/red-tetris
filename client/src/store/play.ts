import type { PieceDescriptor } from '@red-tetris/shared'
import type { UnknownAction } from '@reduxjs/toolkit'
import { addPenaltyRows, createBoard } from '../engine/board'
import {
  canSpawn,
  groundedAfterMove,
  hardDrop,
  spawnPiece,
  tick,
  tryMove,
  tryRotate,
  type TrailColumn,
} from '../engine/piece'
import type { ActivePiece, BoardGrid } from '../engine/types'
import {
  gameOver,
  hardDropped,
  joinSucceeded,
  movedLeft,
  movedRight,
  penaltyReceived,
  piecesReceived,
  rotated,
  roundStarted,
  spawnNext,
  spectrumPublished,
  ticked,
} from './actions'

export type HardDrop = {
  readonly count: number
  readonly trail: readonly TrailColumn[]
}

export type PlayState = {
  readonly roundId: string | null
  readonly board: BoardGrid
  readonly piece: ActivePiece | null
  readonly grounded: boolean
  readonly buffer: readonly PieceDescriptor[]
  readonly nextRequestIndex: number
  readonly pendingPenalty: number
  readonly spectrumSequence: number
  readonly lastCleared: number
  readonly lastHardDrop: HardDrop | null
  readonly toppedOut: boolean
  readonly roundOver: boolean
}

export const initialPlayState: PlayState = {
  roundId: null,
  board: createBoard(),
  piece: null,
  grounded: false,
  buffer: [],
  nextRequestIndex: 0,
  pendingPenalty: 0,
  spectrumSequence: 0,
  lastCleared: 0,
  lastHardDrop: null,
  toppedOut: false,
  roundOver: false,
}

const canControl = (state: PlayState): state is PlayState & { piece: ActivePiece } =>
  state.piece !== null && !state.toppedOut && !state.roundOver

const receivePieces = (state: PlayState, pieces: readonly PieceDescriptor[]): PlayState => {
  const fresh = pieces
    .filter((piece) => piece.roundId === state.roundId)
    .toSorted((a, b) => a.index - b.index)
    .reduce<PieceDescriptor[]>((accepted, piece) => {
      const expected = state.nextRequestIndex + accepted.length
      return piece.index === expected ? [...accepted, piece] : accepted
    }, [])
  if (fresh.length === 0) return state
  return {
    ...state,
    buffer: [...state.buffer, ...fresh],
    nextRequestIndex: state.nextRequestIndex + fresh.length,
  }
}

const spawn = (state: PlayState): PlayState => {
  if (state.piece !== null || state.toppedOut || state.roundOver || state.buffer.length === 0) {
    return state
  }
  const [next, ...rest] = state.buffer
  const { board, overflow } = addPenaltyRows(state.board, state.pendingPenalty)
  const piece = spawnPiece(next)
  const toppedOut = overflow || !canSpawn(board, piece)
  return {
    ...state,
    board,
    buffer: rest,
    pendingPenalty: 0,
    lastCleared: 0,
    piece: toppedOut ? null : piece,
    grounded: false,
    toppedOut,
  }
}

const applyMove = (state: PlayState, moved: ActivePiece | null): PlayState =>
  moved === null
    ? state
    : { ...state, piece: moved, grounded: groundedAfterMove(state.board, moved, state.grounded) }

const locked = (state: PlayState, board: BoardGrid, cleared: number): PlayState => ({
  ...state,
  board,
  piece: null,
  grounded: false,
  lastCleared: cleared,
})

export const playReducer = (
  state: PlayState = initialPlayState,
  action: UnknownAction,
): PlayState => {
  // A new room: nothing from an earlier room's board carries over.
  if (joinSucceeded.match(action)) return { ...initialPlayState, board: createBoard() }
  if (roundStarted.match(action)) {
    return { ...initialPlayState, roundId: action.payload.roundId, board: createBoard() }
  }
  if (gameOver.match(action)) {
    return action.payload.roundId === state.roundId ? { ...state, roundOver: true } : state
  }
  if (piecesReceived.match(action)) return receivePieces(state, action.payload.pieces)
  if (spawnNext.match(action)) return spawn(state)
  if (penaltyReceived.match(action)) {
    const ignored = action.payload.roundId !== state.roundId || state.toppedOut || state.roundOver
    return ignored
      ? state
      : { ...state, pendingPenalty: state.pendingPenalty + action.payload.count }
  }
  if (spectrumPublished.match(action)) {
    return { ...state, spectrumSequence: state.spectrumSequence + 1 }
  }

  if (!canControl(state)) return state
  if (movedLeft.match(action)) return applyMove(state, tryMove(state.board, state.piece, -1, 0))
  if (movedRight.match(action)) return applyMove(state, tryMove(state.board, state.piece, 1, 0))
  if (rotated.match(action)) return applyMove(state, tryRotate(state.board, state.piece))
  if (ticked.match(action)) {
    const result = tick(state.board, state.piece, state.grounded)
    return result.locked
      ? locked(state, result.board, result.cleared)
      : { ...state, piece: result.piece, grounded: result.grounded }
  }
  if (hardDropped.match(action)) {
    const result = hardDrop(state.board, state.piece)
    return {
      ...locked(state, result.board, result.cleared),
      lastHardDrop: { count: (state.lastHardDrop?.count ?? 0) + 1, trail: result.trail },
    }
  }
  return state
}
