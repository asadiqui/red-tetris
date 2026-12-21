import type { ClientError } from '../store/actions'
import { MessageScreen } from './MessageScreen'

type ErrorScreenProps = {
  readonly error: ClientError | null
}

export function ErrorScreen({ error }: ErrorScreenProps) {
  return (
    <MessageScreen title="Could not join">
      <p role="alert">{error?.message ?? 'The server refused to join this room.'}</p>
    </MessageScreen>
  )
}
