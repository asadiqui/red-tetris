import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import { createOfflineRoom } from './game/offlineRoom'
import { createLocalPieceSource } from './game/pieceSource'
import { makeStore } from './store/store'

const store = makeStore()
// temp offline solo
const pieceSource = createLocalPieceSource()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App connectRoom={createOfflineRoom} pieceSource={pieceSource} />
      </BrowserRouter>
    </Provider>
  </StrictMode>,
)
