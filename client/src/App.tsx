import { OfflineGame } from './components/OfflineGame'
import type { PieceSource } from './game/pieceSource'

type AppProps = {
  readonly pieceSource: PieceSource
}

function App({ pieceSource }: AppProps) {
  return (
    <main className="flex min-h-screen flex-col items-center gap-4 p-4">
      <h1 className="text-lg text-crt-accent">Red tetris</h1>
      <OfflineGame pieceSource={pieceSource} />
    </main>
  )
}

export default App
