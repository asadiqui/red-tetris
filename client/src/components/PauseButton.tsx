import { useDispatch, useSelector } from 'react-redux'
import { pauseToggled } from '../store/actions'
import { canPause } from '../store/play'
import type { RootState } from '../store/store'
import { SMALL_HEADER_BUTTON } from '../theme/ui'
import { useKeepSpaceForGame } from './useKeepSpaceForGame'

export function PauseButton() {
  const dispatch = useDispatch()
  const available = useSelector((state: RootState) => canPause(state.play))
  const paused = useSelector((state: RootState) => state.play.paused)
  const onKeyUp = useKeepSpaceForGame()

  if (!available) return null
  return (
    <button
      type="button"
      onClick={() => dispatch(pauseToggled())}
      onKeyUp={onKeyUp}
      className={`${SMALL_HEADER_BUTTON} w-20 shrink-0`}
    >
      {paused ? 'Resume' : 'Pause'}
    </button>
  )
}
