import type { Route } from '../routing/validateRoute'
import type { GameStore } from './controller'

export type RoomCommands = {
  readonly start: () => void
  readonly restart: () => void
}

export type RoomConnection = {
  readonly commands: RoomCommands
  readonly join: () => void
  readonly dispose: () => void
}

export type RoomStore = GameStore & {
  readonly subscribe: (listener: () => void) => () => void
}

export type ConnectRoom = (store: RoomStore, route: Route) => RoomConnection
