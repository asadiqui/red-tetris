import { MAX_PLAYERS_PER_ROOM } from '@red-tetris/shared'
import type { SessionPlayer } from '../store/session'

type PlayerSlotsProps = {
  readonly players: readonly SessionPlayer[]
  readonly playerId: string | null
}

const CARD_COLORS = [
  'bg-piece-i',
  'bg-piece-l',
  'bg-piece-o',
  'bg-piece-s',
  'bg-piece-t',
  'bg-piece-j',
  'bg-piece-z',
]

const SLOT =
  'min-w-0 items-center gap-3 rounded-md border px-3 py-2 font-sans sm:min-h-32 sm:flex-col sm:justify-center sm:gap-2 sm:px-2 sm:py-3'
const YOUR_CARD =
  'border-crt-accent bg-linear-to-br from-crt-accent/20 to-black/50 shadow-[0_0_14px_rgba(255,77,61,0.35)]'
const OTHER_CARD = 'border-neutral-700 bg-black/50'
const EMPTY_SLOT = 'border-dashed border-neutral-700 text-xs text-neutral-500'
const TAG = 'rounded px-1.5 py-0.5 text-xs font-bold'

const placesLeft = (count: number) => `${count} ${count === 1 ? 'place' : 'places'} left`

export function PlayerSlots({ players, playerId }: PlayerSlotsProps) {
  const free = Math.max(0, MAX_PLAYERS_PER_ROOM - players.length)

  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-sans text-sm font-bold text-neutral-200">
        Players{' '}
        <span className="text-neutral-500">
          {players.length}/{MAX_PLAYERS_PER_ROOM}
        </span>
      </h3>
      <ul aria-label="Players" className="grid gap-2 sm:grid-cols-5">
        {players.map((player, index) => {
          const isYou = player.playerId === playerId
          return (
            <li
              key={player.playerId}
              aria-current={isYou ? 'true' : undefined}
              className={`player-slot flex ${SLOT} ${isYou ? YOUR_CARD : OTHER_CARD}`}
            >
              <span
                aria-hidden="true"
                className={`h-6 w-6 shrink-0 rounded-xs sm:h-8 sm:w-8 ${CARD_COLORS[index % CARD_COLORS.length]}`}
              />
              <span
                title={player.playerName}
                className="min-w-0 flex-1 truncate text-neutral-100 sm:w-full sm:flex-none sm:text-center"
              >
                {player.playerName}
              </span>
              <span className="flex shrink-0 gap-1 sm:h-5">
                {isYou && <span className={`${TAG} bg-crt-accent text-black`}>You</span>}
                {player.host && (
                  <span className={`${TAG} bg-crt-accent/20 text-crt-accent`}>Host</span>
                )}
              </span>
            </li>
          )
        })}
        {Array.from({ length: free }, (_, index) => (
          <li
            key={`free-${index}`}
            aria-hidden="true"
            data-testid="free-slot"
            className={`hidden sm:flex ${SLOT} ${EMPTY_SLOT}`}
          >
            <span className="text-2xl leading-none">+</span>
            Waiting{'\u2026'}
          </li>
        ))}
      </ul>
      {free > 0 && (
        <p
          data-testid="places-left"
          className={`rounded-md border px-3 py-2 text-center font-sans sm:hidden ${EMPTY_SLOT}`}
        >
          {placesLeft(free)}
        </p>
      )}
    </div>
  )
}
