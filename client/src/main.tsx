import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import './index.css'
import App from './App.tsx'
import { createLocalPieceSource } from './game/pieceSource'
import { makeStore } from './store/store'

const store = makeStore()
// temp offline solo
const pieceSource = createLocalPieceSource()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <App pieceSource={pieceSource} />
    </Provider>
  </StrictMode>,
)
