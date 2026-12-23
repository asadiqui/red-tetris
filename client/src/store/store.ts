import { configureStore } from '@reduxjs/toolkit'
import { playReducer, type PlayState } from './play'
import { sessionReducer, type SessionState } from './session'
import { settingsReducer, type SettingsState } from './settings'

export type RootState = {
  readonly session: SessionState
  readonly play: PlayState
  readonly settings: SettingsState
}

export const makeStore = (preloadedState?: Partial<RootState>) =>
  configureStore({
    reducer: { session: sessionReducer, play: playReducer, settings: settingsReducer },
    preloadedState,
  })

export type AppStore = ReturnType<typeof makeStore>
export type AppDispatch = AppStore['dispatch']
