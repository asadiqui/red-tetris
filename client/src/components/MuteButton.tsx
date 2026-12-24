import type { KeyboardEvent } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { muteToggled } from '../store/actions'
import { selectIsPlaying } from '../store/selectors'
import type { RootState } from '../store/store'
import { SMALL_HEADER_BUTTON } from '../theme/ui'

export function MuteButton() {
  const dispatch = useDispatch()
  const muted = useSelector((state: RootState) => state.settings.muted)
  const playing = useSelector(selectIsPlaying)

  const onKeyUp = (event: KeyboardEvent) => {
    if (playing && event.key === ' ') event.preventDefault()
  }

  return (
    <button
      type="button"
      onClick={() => dispatch(muteToggled())}
      onKeyUp={onKeyUp}
      className={`${SMALL_HEADER_BUTTON} w-20 shrink-0`}
    >
      {muted ? 'Unmute' : 'Mute'}
    </button>
  )
}
