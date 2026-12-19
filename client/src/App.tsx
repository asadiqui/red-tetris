import { useMemo } from 'react'
import { Route as RouterRoute, Routes, useParams } from 'react-router'
import type { PieceSource } from './game/pieceSource'
import type { ConnectRoom } from './game/roomCommands'
import { ROUTE_USAGE, validateRouteParams } from './routing/validateRoute'
import { InvalidUrlScreen } from './screens/InvalidUrlScreen'
import { RoomScreen } from './screens/RoomScreen'

type AppProps = {
  readonly connectRoom: ConnectRoom
  readonly pieceSource: PieceSource
}

const WRONG_SHAPE_MESSAGE = `The address must have exactly two parts. ${ROUTE_USAGE}`

function RoomRoute({ connectRoom, pieceSource }: AppProps) {
  const { room, playerName } = useParams()
  const result = useMemo(() => validateRouteParams(room, playerName), [room, playerName])
  if (!result.ok) return <InvalidUrlScreen message={result.message} />
  // A new key per room and name so a different address gets a fresh connection
  return (
    <RoomScreen
      key={`${result.route.room}/${result.route.playerName}`}
      route={result.route}
      connectRoom={connectRoom}
      pieceSource={pieceSource}
    />
  )
}

function App({ connectRoom, pieceSource }: AppProps) {
  return (
    <main className="flex min-h-screen flex-col items-center gap-4 p-4">
      <h1 className="text-lg text-crt-accent">Red tetris</h1>
      <Routes>
        <RouterRoute
          path="/:room/:playerName"
          element={<RoomRoute connectRoom={connectRoom} pieceSource={pieceSource} />}
        />
        <RouterRoute path="*" element={<InvalidUrlScreen message={WRONG_SHAPE_MESSAGE} />} />
      </Routes>
    </main>
  )
}

export default App
