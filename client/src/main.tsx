import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import { openGameSocket } from './net/openSocket'
import { createSocketRoom } from './net/socketRoom'
import { attachSound } from './sound/attachSound'
import { createSoundPlayer } from './sound/player'
import { browserStorage, createPersistedStore } from './store/persistSettings'

const store = createPersistedStore(browserStorage())
attachSound(
  store,
  createSoundPlayer(() => new AudioContext()),
)
const connectRoom = createSocketRoom(openGameSocket)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App connectRoom={connectRoom} />
      </BrowserRouter>
    </Provider>
  </StrictMode>,
)
