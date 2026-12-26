import type { ReactNode } from 'react'
import { PANEL, PANEL_TITLE, PRIMARY_BUTTON } from '../theme/ui'
import { CONTROLS } from './controls'
import { useModalKeys } from './useModalKeys'

type HowToPlayProps = {
  readonly onClose: () => void
}

function Highlight({ children }: { readonly children: ReactNode }) {
  return <strong className="font-semibold text-crt-accent">{children}</strong>
}

const RULES: readonly { readonly id: string; readonly text: ReactNode }[] = [
  {
    id: 'pieces',
    text: (
      <>
        Every player gets the <Highlight>same pieces in the same order</Highlight>.
      </>
    ),
  },
  {
    id: 'penalty',
    text: (
      <>
        Clearing n lines at once sends <Highlight>n − 1 solid rows</Highlight> to every other
        player. Solid rows can never be cleared.
      </>
    ),
  },
  {
    id: 'winner',
    text: (
      <>
        In Classic and Fast, the <Highlight>last player still standing wins</Highlight>.
      </>
    ),
  },
  {
    id: 'points',
    text: (
      <>
        Clearing 1, 2, 3 or 4 lines at once gives{' '}
        <Highlight>40, 100, 300 or 1,200 points</Highlight>.
      </>
    ),
  },
  {
    id: 'score-rush',
    text: (
      <>
        In Score Rush with other players, the <Highlight>highest score wins</Highlight>, even after
        you top out. Every 10 lines raise your level: pieces fall faster and lines give more points.
        Leaving gives up your score.
      </>
    ),
  },
  {
    id: 'solo',
    text: (
      <>
        In every mode, a solo round <Highlight>ends when you top out, with no winner</Highlight>.
      </>
    ),
  },
  {
    id: 'late',
    text: (
      <>
        Nobody can join a round that has <Highlight>already started</Highlight>.
      </>
    ),
  },
]

export function HowToPlay({ onClose }: HowToPlayProps) {
  const { dialog, onKeyDown } = useModalKeys(onClose)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
      onKeyDown={onKeyDown}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-play-title"
        tabIndex={-1}
        className={`${PANEL} outline-none flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto p-6`}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="how-to-play-title" className={PANEL_TITLE}>
          How to play
        </h2>

        <section aria-labelledby="controls-title" className="flex flex-col gap-2">
          <h3 id="controls-title" className="font-sans text-sm font-bold text-neutral-200">
            Controls
          </h3>
          <ul className="grid grid-cols-2 gap-2 font-sans text-sm">
            {CONTROLS.map((control) => (
              <li key={control.key} className="flex items-center gap-2 text-neutral-300">
                <kbd className="min-w-12 rounded border border-neutral-600 bg-black/60 px-2 py-0.5 text-center text-neutral-100">
                  {control.label}
                </kbd>
                <span className="font-semibold text-neutral-100">{control.action}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="rules-title" className="flex flex-col gap-2">
          <h3 id="rules-title" className="font-sans text-sm font-bold text-neutral-200">
            Rules
          </h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 font-sans text-sm text-neutral-300">
            {RULES.map((rule) => (
              <li key={rule.id}>{rule.text}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="invite-title" className="flex flex-col gap-2">
          <h3 id="invite-title" className="font-sans text-sm font-bold text-neutral-200">
            Playing with friends
          </h3>
          <p className="font-sans text-sm text-neutral-300">
            Create a game and <Highlight>share the room code</Highlight>. Your friends enter it
            under Join game. Room codes are <Highlight>case-sensitive</Highlight>. The{' '}
            <Highlight>host starts the round</Highlight> when everyone is in.
          </p>
        </section>

        <button type="button" onClick={onClose} className={`${PRIMARY_BUTTON} self-end`}>
          Close
        </button>
      </div>
    </div>
  )
}
