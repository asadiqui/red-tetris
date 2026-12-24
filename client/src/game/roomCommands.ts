import type { BonusMode } from '@red-tetris/shared'
import type { Route } from '../routing/validateRoute'
import type { GameStore } from './controller'
import type { PieceSource } from './pieceSource'

export type RoomCommands = {
  readonly start: () => void
  readonly restart: () => void
  readonly setMode: (mode: BonusMode) => void
}

export type RoomConnection = {
  readonly commands: RoomCommands
  readonly pieceSource: PieceSource
  readonly join: () => void
  readonly dispose: () => void
}

export type RoomStore = GameStore & {
  readonly subscribe: (listener: () => void) => () => void
}

export type ConnectRoom = (store: RoomStore, route: Route) => RoomConnection
