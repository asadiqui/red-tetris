import { useDispatch, useSelector } from 'react-redux'
import { pauseToggled } from '../store/actions'
import { canPause } from '../store/play'
import type { RootState } from '../store/store'
import { NAV_BUTTON } from '../theme/ui'
import { useKeepSpaceForGame } from './useKeepSpaceForGame'

export function PauseButton() {
  const dispatch = useDispatch()
  const available = useSelector((state: RootState) => canPause(state.play))
  const paused = useSelector((state: RootState) => state.play.paused)
  const handlers = useKeepSpaceForGame(() => dispatch(pauseToggled()))

  if (!available) return null
  return (
    <button
      type="button"
      aria-keyshortcuts="P"
      {...handlers}
      className={`${NAV_BUTTON} min-w-28 shrink-0`}
    >
      {paused ? 'Resume' : 'Pause'}
      <kbd
        aria-hidden="true"
        className="rounded border border-neutral-600 px-1.5 font-sans text-xs text-neutral-400"
      >
        P
      </kbd>
    </button>
  )
}
