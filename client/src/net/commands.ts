import type {
  Ack,
  BonusClientToServerEvents as ClientToServerEvents,
  BonusServerToClientEvents as ServerToClientEvents,
  BonusCommandName as CommandName,
} from '@red-tetris/shared'
import type { Socket } from 'socket.io-client'
import { ConnectionClosedError } from './errors'

export type RoomSocket = Pick<
  Socket<ServerToClientEvents, ClientToServerEvents>,
  'emit' | 'on' | 'disconnect'
>

type CommandArgs<K extends CommandName> = Parameters<ClientToServerEvents[K]>

export type CommandPayload<K extends CommandName> = CommandArgs<K>[0]

export type CommandData<K extends CommandName> =
  Parameters<CommandArgs<K>[1]>[0] extends Ack<infer TData> ? TData : never

export type CommandBody<K extends CommandName> = K extends 'piece:request'
  ? CommandPayload<K>
  : Omit<CommandPayload<K>, 'requestId'>

export type CommandSender = {
  readonly send: <K extends CommandName>(
    name: K,
    body: CommandBody<K>,
  ) => Promise<Ack<CommandData<K>>>
  readonly close: () => void
}

type AckEmitter = {
  emit(event: string, payload: unknown, ack: (response: never) => void): unknown
}

export const createCommandSender = (socket: Pick<RoomSocket, 'emit'>): CommandSender => {
  let nextRequestNumber = 1
  let closed = false
  const waiting = new Set<(error: Error) => void>()

  const payloadFor = (name: CommandName, body: object): object =>
    name === 'piece:request' ? body : { ...body, requestId: `${name}-${nextRequestNumber++}` }

  const send = <K extends CommandName>(name: K, body: CommandBody<K>) => {
    if (closed) return Promise.reject(new ConnectionClosedError())
    return new Promise<Ack<CommandData<K>>>((resolve, reject) => {
      waiting.add(reject)
      const onAck = (response: Ack<CommandData<K>>) => {
        if (waiting.delete(reject)) resolve(response)
      }
      ;(socket as unknown as AckEmitter).emit(name, payloadFor(name, body), onAck)
    })
  }

  const close = () => {
    closed = true
    for (const reject of waiting) reject(new ConnectionClosedError())
    waiting.clear()
  }

  return { send, close }
}
