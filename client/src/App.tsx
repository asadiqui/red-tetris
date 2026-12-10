import { Board } from './components/Board'
import { sampleBoard } from './demo/sampleBoard'

function App() {
  return (
    <main className="flex min-h-screen flex-col items-center gap-4 p-4">
      <h1 className="text-lg text-crt-accent">Red tetris</h1>
      <Board board={sampleBoard()} />
    </main>
  )
}

export default App
