import type { PieceDescriptor } from '@red-tetris/shared'
import { clearLines, collides, lockPiece } from './board'
import { rotateClockwise } from './shapes'
import type { ActivePiece, BoardGrid } from './types'

export type LockResult = {
  readonly board: BoardGrid
  readonly cleared: number
}

export type TickResult =
  | {
      readonly locked: false
      readonly piece: ActivePiece
      readonly grounded: boolean
    }
  | ({ readonly locked: true } & LockResult)

export const spawnPiece = (descriptor: PieceDescriptor): ActivePiece => ({
  type: descriptor.type,
  rotation: descriptor.rotation,
  x: descriptor.origin.x,
  y: descriptor.origin.y,
})

export const canSpawn = (board: BoardGrid, piece: ActivePiece): boolean => !collides(board, piece)

export const tryMove = (
  board: BoardGrid,
  piece: ActivePiece,
  dx: number,
  dy: number,
): ActivePiece | null => {
  const moved = { ...piece, x: piece.x + dx, y: piece.y + dy }
  return collides(board, moved) ? null : moved
}

export const tryRotate = (board: BoardGrid, piece: ActivePiece): ActivePiece | null => {
  const turned = { ...piece, rotation: rotateClockwise(piece.rotation) }
  return collides(board, turned) ? null : turned
}

export const isResting = (board: BoardGrid, piece: ActivePiece): boolean =>
  tryMove(board, piece, 0, 1) === null

export const groundedAfterMove = (
  board: BoardGrid,
  piece: ActivePiece,
  wasGrounded: boolean,
): boolean => wasGrounded && isResting(board, piece)

const lockAndClear = (board: BoardGrid, piece: ActivePiece): LockResult =>
  clearLines(lockPiece(board, piece))

export const tick = (board: BoardGrid, piece: ActivePiece, grounded: boolean): TickResult => {
  const fallen = tryMove(board, piece, 0, 1)
  if (fallen !== null) return { locked: false, piece: fallen, grounded: false }
  if (grounded) return { locked: true, ...lockAndClear(board, piece) }
  return { locked: false, piece, grounded: true }
}

export const hardDrop = (board: BoardGrid, piece: ActivePiece): LockResult => {
  let lowest = piece
  for (
    let next = tryMove(board, lowest, 0, 1);
    next !== null;
    next = tryMove(board, lowest, 0, 1)
  ) {
    lowest = next
  }
  return lockAndClear(board, lowest)
}
