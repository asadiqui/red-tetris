import type { KeyboardEvent } from 'react'
import { useSelector } from 'react-redux'
import { selectIsPlaying } from '../store/selectors'

export const useKeepSpaceForGame = () => {
  const playing = useSelector(selectIsPlaying)
  return (event: KeyboardEvent) => {
    if (playing && event.key === ' ') event.preventDefault()
  }
}
