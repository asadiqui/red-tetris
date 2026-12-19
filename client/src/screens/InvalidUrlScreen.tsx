import { MessageScreen } from './MessageScreen'

type InvalidUrlScreenProps = {
  readonly message: string
}

export function InvalidUrlScreen({ message }: InvalidUrlScreenProps) {
  return (
    <MessageScreen title="Invalid address">
      <p role="alert">{message}</p>
    </MessageScreen>
  )
}
