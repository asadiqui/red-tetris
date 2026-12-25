import { useEffect, useState, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { NAV_BUTTON } from '../theme/ui'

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
      title={armed ? undefined : 'Leave the room'}
      onClick={onClick}
      className={`${NAV_BUTTON} min-w-11 shrink-0 ${armed ? 'bg-crt-accent/15 text-crt-accent' : ''}`}
    >
      <span aria-hidden="true" className="text-lg leading-none">
        {'\u2190'}
      </span>
      <span className={armed ? '' : 'sr-only md:not-sr-only'}>
        {armed ? 'Leave and forfeit?' : 'Leave'}
      </span>
    </button>
  )
}
