import { configureStore } from '@reduxjs/toolkit'
import { playReducer, type PlayState } from './play'
import { sessionReducer, type SessionState } from './session'

export type RootState = {
  readonly session: SessionState
  readonly play: PlayState
}

export const makeStore = (preloadedState?: RootState) =>
  configureStore({
    reducer: { session: sessionReducer, play: playReducer },
    preloadedState,
  })

export type AppStore = ReturnType<typeof makeStore>
export type AppDispatch = AppStore['dispatch']
