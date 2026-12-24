import type {
  Ack,
  BonusServerToClientEvents as ServerToClientEvents,
  BonusCommandName as CommandName,
} from '@red-tetris/shared'
import { vi } from 'vitest'
import type { CommandData, CommandPayload, RoomSocket } from '../net/commands'

export type SentCommand<K extends CommandName = CommandName> = {
  readonly event: K
  readonly payload: CommandPayload<K>
  readonly answer: (response: Ack<CommandData<K>>) => void
}

type Listener = (payload?: unknown) => void

// A stand-in for a Socket.IO client socket: records every command sent and lets a
// test answer it, or play the server by sending notifications.
export const createFakeSocket = () => {
  const listeners = new Map<string, Listener[]>()
  const sent: SentCommand[] = []

  const socket = {
    emit: (event: CommandName, payload: never, answer: (response: never) => void) => {
      sent.push({ event, payload, answer } as unknown as SentCommand)
      return socket
    },
    on: (event: string, listener: Listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), listener])
      return socket
    },
    disconnect: vi.fn(() => socket),
  }

  const fire = (event: string, payload?: unknown) => {
    for (const listener of listeners.get(event) ?? []) listener(payload)
  }

  return {
    socket: socket as unknown as RoomSocket,
    disconnect: socket.disconnect,
    sent,
    // Every command of one kind, oldest first.
    sentOf: <K extends CommandName>(event: K) =>
      sent.filter((command): command is SentCommand<K> => command.event === event),
    // The most recent command of one kind; throws if there is none.
    last: <K extends CommandName>(event: K): SentCommand<K> => {
      const matches = sent.filter((command): command is SentCommand<K> => command.event === event)
      const command = matches.at(-1)
      if (command === undefined) throw new Error(`No ${event} was sent`)
      return command
    },
    notify: <K extends keyof ServerToClientEvents>(
      event: K,
      payload: Parameters<ServerToClientEvents[K]>[0],
    ) => fire(event, payload),
    connect: () => fire('connect'),
    drop: () => fire('disconnect', 'transport close'),
    failToConnect: () => fire('connect_error', new Error('xhr poll error')),
  }
}

export type FakeSocket = ReturnType<typeof createFakeSocket>

// Lets pending promise callbacks (acknowledgement handlers) run.
export const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
