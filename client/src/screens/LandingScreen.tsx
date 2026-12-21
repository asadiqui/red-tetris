import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useSelector } from 'react-redux'
import { useNavigate } from 'react-router'
import { Logo, Wordmark } from '../components/Brand'
import { CubeStack } from '../components/Cube'
import { CyberFrame } from '../components/CyberFrame'
import type { Cell } from '../components/floatingPieces'
import { fitsInAddress, generateRoomCode, roomPath } from '../routing/roomPath'
import { validateRouteValue, type ValueResult } from '../routing/validateRoute'
import type { RootState } from '../store/store'
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../theme/ui'

type LandingScreenProps = {
  readonly makeRoomCode?: () => string
}

const validateField = (raw: string, label: string): ValueResult => {
  const result = validateRouteValue(raw, label)
  if (result.ok && !fitsInAddress(result.value)) {
    return { ok: false, message: `The ${label} cannot be "." or "..".` }
  }
  return result
}

const STAIRS: readonly Cell[] = [
  [2, 0],
  [1, 1],
  [2, 1],
  [0, 2],
  [1, 2],
  [2, 2],
]

type FieldProps = {
  readonly label: string
  readonly showLabel: boolean
  readonly prefix: ReactNode
  readonly value: string
  readonly onChange: (value: string) => void
  readonly error: string | null
  readonly hint?: string
  readonly placeholder: string
}

function Field({
  label,
  showLabel,
  prefix,
  value,
  onChange,
  error,
  hint,
  placeholder,
}: FieldProps) {
  const id = useId()
  const messageId = `${id}-message`
  const message = error ?? hint
  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className={
          showLabel
            ? 'font-sans text-sm font-bold uppercase tracking-wider text-neutral-300'
            : 'sr-only'
        }
      >
        {label}
      </label>
      <div
        className={`flex items-center rounded-xl border bg-black/70 transition-colors focus-within:border-crt-accent focus-within:shadow-[0_0_12px_rgba(255,77,61,0.35)] ${error === null ? 'border-neutral-700' : 'border-crt-accent'}`}
      >
        <span
          aria-hidden="true"
          className="flex w-12 shrink-0 items-center justify-center self-stretch border-r border-neutral-800 font-sans text-lg font-bold text-neutral-400"
        >
          {prefix}
        </span>
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error !== null}
          aria-describedby={message === undefined ? undefined : messageId}
          className="w-full min-w-0 bg-transparent px-3 py-3 font-sans text-neutral-100 placeholder:text-neutral-600 focus:outline-none"
        />
      </div>
      {message !== undefined && (
        <p
          id={messageId}
          className={`font-sans text-xs ${error === null ? 'text-neutral-500' : 'text-crt-accent'}`}
        >
          {message}
        </p>
      )}
    </div>
  )
}

type ActionButtonProps = {
  readonly label: string
  readonly variant: 'primary' | 'secondary'
  readonly disabled: boolean
}

// Always a form's submit button, so Enter in that form's fields presses it.
function ActionButton({ label, variant, disabled }: ActionButtonProps) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className={`${variant === 'primary' ? PRIMARY_BUTTON : SECONDARY_BUTTON} flex items-center justify-center gap-3 rounded-xl py-3.5 text-base`}
    >
      <span aria-hidden="true" className="icon-play" />
      {label}
    </button>
  )
}

// One text field's value, its validation, and its error once the player has typed in it.
function useCheckedField(initial: string, label: string) {
  const [value, setValue] = useState(initial)
  const [touched, setTouched] = useState(false)
  const result = validateField(value, label)
  const error = touched && !result.ok ? result.message : null
  const change = (next: string) => {
    setValue(next)
    setTouched(true)
  }
  return { value, result, error, change }
}

export function LandingScreen({ makeRoomCode = generateRoomCode }: LandingScreenProps) {
  const navigate = useNavigate()
  const lastPlayerName = useSelector((state: RootState) => state.session.lastPlayerName)
  // Create and Join each have their own name field; both start from the last name used.
  const createName = useCheckedField(lastPlayerName ?? '', 'player name')
  const joinName = useCheckedField(lastPlayerName ?? '', 'player name')
  const code = useCheckedField('', 'room code')

  const create = (event: FormEvent) => {
    event.preventDefault()
    if (!createName.result.ok) return
    navigate(roomPath(makeRoomCode(), createName.result.value))
  }

  const join = (event: FormEvent) => {
    event.preventDefault()
    if (!joinName.result.ok || !code.result.ok) return
    navigate(roomPath(code.result.value, joinName.result.value))
  }

  return (
    <section className="flex w-full max-w-4xl flex-col items-center gap-8 py-6">
      <div aria-hidden="true" className="flex flex-col items-center gap-4">
        <Logo size="hero" />
        <Wordmark />
      </div>

      <CyberFrame className="w-full" innerClassName="flex flex-col gap-6 p-6 sm:p-8">
        <h2 className="flex items-center gap-3 font-display text-3xl font-black uppercase italic tracking-wide text-neutral-100">
          {/* <Logo size="header" /> */}
          Play
        </h2>
        <div
          aria-hidden="true"
          className="h-px bg-linear-to-r from-crt-line via-neutral-800 to-transparent"
        />

        <div className="grid gap-6 md:grid-cols-2 md:gap-0">
          <form
            onSubmit={create}
            aria-label="Create game"
            className="flex flex-col gap-5 md:border-r md:border-neutral-800 md:pr-6"
          >
            <div className="relative flex flex-1 flex-col gap-5 overflow-hidden rounded-xl border border-crt-accent/70 bg-linear-to-br from-crt-accent/15 to-black/40 p-5 shadow-[0_0_18px_rgba(255,77,61,0.25)]">
              {/* <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-crt-accent/25 font-sans text-3xl leading-none font-bold text-white ring-1 ring-crt-accent/60"
                  >
                    +
                  </span> */}
              <div className="relative z-10 flex flex-col gap-2">
                <h3 className="font-sans text-xl font-bold text-neutral-100">Create game</h3>
                <p className="max-w-[58%] font-sans text-sm text-neutral-300">
                  Enter your name to start a new room and share its code.
                </p>
              </div>
              <CubeStack
                cells={STAIRS}
                color="var(--color-crt-accent)"
                size={26}
                className="absolute top-4 right-6 md:top-auto md:bottom-4"
              />
              <div className="relative z-10">
                <Field
                  label="Your name"
                  showLabel={false}
                  prefix={<span className="icon-user" />}
                  value={createName.value}
                  onChange={createName.change}
                  error={createName.error}
                  placeholder="Your name"
                />
              </div>
            </div>

            <ActionButton label="Create game" variant="primary" disabled={!createName.result.ok} />
          </form>

          <form onSubmit={join} aria-label="Join game" className="flex flex-col gap-5 md:pl-6">
            <div className="relative flex flex-1 flex-col gap-5 overflow-hidden rounded-xl border border-neutral-700/80 bg-black/40 p-5">
              <div className="relative z-10 flex flex-col gap-2">
                <h3 className="flex items-center gap-3 font-sans text-xl font-bold text-neutral-100">
                  {/* <span aria-hidden="true" className="icon-link text-crt-accent" /> */}
                  Join game
                </h3>
                <p className="max-w-[58%] font-sans text-sm text-neutral-300">
                  Enter your name and a room code to join a match.
                </p>
              </div>
              <CubeStack
                cells={STAIRS}
                color="#9ca3af"
                size={26}
                className="absolute top-4 right-6 opacity-50"
              />
              <div className="relative z-10 mt-auto flex flex-col gap-3">
                <Field
                  label="Your name"
                  showLabel={false}
                  prefix={<span className="icon-user" />}
                  value={joinName.value}
                  onChange={joinName.change}
                  error={joinName.error}
                  placeholder="Your name"
                />
                <Field
                  label="Room code"
                  showLabel={false}
                  prefix="#"
                  value={code.value}
                  onChange={code.change}
                  error={code.error}
                  hint="Codes are case-sensitive."
                  placeholder="e.g. 7F3Q"
                />
              </div>
            </div>
            <ActionButton
              label="Join game"
              variant="secondary"
              disabled={!joinName.result.ok || !code.result.ok}
            />
          </form>
        </div>
      </CyberFrame>

      <p className="font-sans text-xs text-neutral-500 sm:hidden">
        You need a keyboard to play: arrows to move and rotate, Space to drop.
      </p>
    </section>
  )
}
