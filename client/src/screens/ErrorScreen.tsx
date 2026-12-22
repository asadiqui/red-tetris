import type { ClientError } from '../store/actions'
import { MAX_PLAYERS_PER_ROOM } from '@red-tetris/shared'
import { MessageScreen } from './MessageScreen'

type ErrorScreenProps = {
  readonly error: ClientError | null
}

export function ErrorScreen({ error }: ErrorScreenProps) {
  const message =
    error?.code === 'ROOM_FULL'
      ? `This room is full (maximum ${MAX_PLAYERS_PER_ROOM} players). Try again after someone leaves.`
      : (error?.message ?? 'The server refused to join this room.')

  return (
    <MessageScreen title="Could not join">
      <p role="alert">{message}</p>
    </MessageScreen>
  )
}
