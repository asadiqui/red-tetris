import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { Provider } from 'react-redux'
import { initialPlayState, type PlayState } from '../store/play'
import {
  initialSessionState,
  ZERO_SPECTRUM,
  type SessionPlayer,
  type SessionState,
} from '../store/session'
import { initialSettingsState, type SettingsState } from '../store/settings'
import { makeStore } from '../store/store'

export type StateOverrides = {
  readonly session?: Partial<SessionState>
  readonly play?: Partial<PlayState>
  readonly settings?: Partial<SettingsState>
}

export const member = (
  playerId: string,
  playerName: string,
  change: Partial<SessionPlayer> = {},
): SessionPlayer => ({
  playerId,
  playerName,
  host: false,
  active: true,
  spectrum: ZERO_SPECTRUM,
  score: 0,
  ...change,
})

export const renderWithStore = (ui: ReactElement, overrides: StateOverrides = {}) => {
  const store = makeStore({
    session: { ...initialSessionState, ...overrides.session },
    play: { ...initialPlayState, ...overrides.play },
    settings: { ...initialSettingsState, ...overrides.settings },
  })
  const result = render(<Provider store={store}>{ui}</Provider>)
  return { ...result, store }
}
