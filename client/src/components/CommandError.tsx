import { useSelector } from 'react-redux'
import type { RootState } from '../store/store'

// The server's message for the last command it refused in this room, if any.
export function CommandError() {
  const error = useSelector((state: RootState) => state.session.lastError)
  if (error === null) return null
  return (
    <p role="alert" className="text-crt-accent">
      {error.message}
    </p>
  )
}
