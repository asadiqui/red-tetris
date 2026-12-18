import type { Route } from '../routing/validateRoute'
import { MessageScreen } from './MessageScreen'

type GameInProgressScreenProps = {
  readonly route: Route
}

export function GameInProgressScreen({ route }: GameInProgressScreenProps) {
  return (
    <MessageScreen title="Game in progress">
      <p role="status">
        Room {route.room} is in the middle of a round. Reload this page after the round ends to
        join.
      </p>
    </MessageScreen>
  )
}
