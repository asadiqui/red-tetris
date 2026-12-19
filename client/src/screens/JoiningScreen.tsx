import type { Route } from '../routing/validateRoute'
import { MessageScreen } from './MessageScreen'

type JoiningScreenProps = {
  readonly route: Route
}

export function JoiningScreen({ route }: JoiningScreenProps) {
  return (
    <MessageScreen title="Joining">
      <p role="status">
        Joining room {route.room} as {route.playerName}…
      </p>
    </MessageScreen>
  )
}
