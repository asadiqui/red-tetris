import { useSelector } from 'react-redux'
import { selectChase, type Chase } from '../store/selectors'
import type { RootState } from '../store/store'
import { PANEL } from '../theme/ui'
import { formatScore } from './formatScore'

const chaserText = ({ leaderName, bestScore, pointsNeeded }: Chase): string => {
  const best = formatScore(bestScore)
  const lead =
    leaderName === null ? `The best score is ${best}.` : `${leaderName} leads with ${best}.`
  return `Last one playing! ${lead} You need ${formatScore(pointsNeeded)} more to win.`
}

const watcherText = ({ chaserName, pointsNeeded }: Chase): string =>
  `${chaserName} needs ${formatScore(pointsNeeded)} more to win.`

export function RoundStatus() {
  const toppedOut = useSelector((state: RootState) => state.play.toppedOut)
  const solo = useSelector((state: RootState) => state.play.solo)
  const mode = useSelector((state: RootState) => state.session.mode)
  const playerId = useSelector((state: RootState) => state.session.playerId)
  const chase = useSelector(selectChase)

  const highestScoreWins = mode === 'score_rush' && !solo
  const messages: string[] = []
  if (toppedOut) {
    messages.push(
      highestScoreWins
        ? 'You are out. Your score still counts.'
        : 'You are out. Waiting for the round to end.',
    )
  }
  if (chase !== null) {
    messages.push(chase.chaserId === playerId ? chaserText(chase) : watcherText(chase))
  }

  const message = messages.length > 0 && (
    <p role="status" className={`${PANEL} px-4 py-2 text-center font-sans text-sm text-crt-accent`}>
      {messages.join(' ')}
    </p>
  )
  return highestScoreWins ? (
    <div data-testid="round-status" className="flex min-h-10 items-center">
      {message}
    </div>
  ) : (
    message
  )
}
