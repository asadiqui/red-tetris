import { Link } from 'react-router'
import { PRIMARY_BUTTON } from '../theme/ui'
import { MessageScreen } from './MessageScreen'

type InvalidUrlScreenProps = {
  readonly message: string
}

export function InvalidUrlScreen({ message }: InvalidUrlScreenProps) {
  return (
    <MessageScreen title="Invalid address">
      <p role="alert">{message}</p>
      <Link to="/" className={`${PRIMARY_BUTTON} mt-2`}>
        Go to home
      </Link>
    </MessageScreen>
  )
}
