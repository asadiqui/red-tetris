import { MessageScreen } from './MessageScreen'

export function DisconnectedScreen() {
  return (
    <MessageScreen title="Connection lost">
      <p role="alert">
        The connection to the game server was lost or could not be opened, so you have left the
        room. Reload this page to join again.
      </p>
    </MessageScreen>
  )
}
