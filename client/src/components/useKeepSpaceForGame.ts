import type { KeyboardEvent, MouseEvent } from 'react'
import { useSelector } from 'react-redux'
import { selectIsPlaying } from '../store/selectors'

export const useKeepSpaceForGame = (onPress: () => void) => {
  const playing = useSelector(selectIsPlaying)

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    const pressedByPointer = event.detail > 0
    if (pressedByPointer) event.currentTarget.blur()
    onPress()
  }
  const onKeyUp = (event: KeyboardEvent) => {
    if (playing && event.key === ' ') event.preventDefault()
  }

  return { onClick, onKeyUp }
}
