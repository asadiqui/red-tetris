import { useDispatch, useSelector } from 'react-redux'
import { muteToggled } from '../store/actions'
import type { RootState } from '../store/store'
import { SMALL_HEADER_BUTTON } from '../theme/ui'
import { useKeepSpaceForGame } from './useKeepSpaceForGame'

export function MuteButton() {
  const dispatch = useDispatch()
  const muted = useSelector((state: RootState) => state.settings.muted)
  const handlers = useKeepSpaceForGame(() => dispatch(muteToggled()))

  return (
    <button type="button" {...handlers} className={`${SMALL_HEADER_BUTTON} w-20 shrink-0`}>
      {muted ? 'Unmute' : 'Mute'}
    </button>
  )
}
