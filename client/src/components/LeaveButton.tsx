import { useEffect, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { SMALL_HEADER_BUTTON } from '../theme/ui'

type LeaveButtonProps = {
  readonly forfeits: boolean
}

export const LEAVE_CONFIRM_MS = 3000

export function LeaveButton({ forfeits }: LeaveButtonProps) {
  const navigate = useNavigate()
  const [armed, setArmed] = useState(false)

  if (armed && !forfeits) setArmed(false)

  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), LEAVE_CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [armed])

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (forfeits && !armed) {
      event.currentTarget.blur()
      setArmed(true)
      return
    }
    navigate('/')
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`${SMALL_HEADER_BUTTON} shrink-0 whitespace-nowrap ${armed ? 'border-crt-accent bg-crt-accent/15 text-crt-accent' : ''}`}
    >
      {armed ? 'Leave and forfeit?' : 'Leave'}
    </button>
  )
}
