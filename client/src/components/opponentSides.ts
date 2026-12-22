import type { SessionPlayer } from '../store/session'

export type OpponentSide = 'left' | 'right'

export const splitOpponents = (
  opponents: readonly SessionPlayer[],
): Readonly<Record<OpponentSide, readonly SessionPlayer[]>> => ({
  left: opponents.filter((_, index) => index % 2 === 0),
  right: opponents.filter((_, index) => index % 2 === 1),
})
