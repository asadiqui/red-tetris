import { useMemo, type ReactNode } from 'react'
import { useSelector } from 'react-redux'
import { Route as RouterRoute, Routes, useParams } from 'react-router'
import { AnimatedBackground } from './components/AnimatedBackground'
import { GameHeader } from './components/GameHeader'
import { SoundShortcut } from './components/SoundShortcut'
import type { ConnectRoom } from './game/roomCommands'
import { ROUTE_USAGE, validateRouteParams } from './routing/validateRoute'
import { InvalidUrlScreen } from './screens/InvalidUrlScreen'
import { LandingScreen } from './screens/LandingScreen'
import { RoomScreen } from './screens/RoomScreen'
import type { RootState } from './store/store'

type AppProps = {
  readonly connectRoom: ConnectRoom
}

const WRONG_SHAPE_MESSAGE = `The address must have exactly two parts. ${ROUTE_USAGE}`

function Page({ room, children }: { readonly room: string | null; readonly children: ReactNode }) {
  return (
    <>
      <GameHeader room={room} />
      <div className="flex w-full flex-1 flex-col items-center justify-center gap-4 p-4">
        {children}
      </div>
    </>
  )
}

function RoomRoute({ connectRoom }: AppProps) {
  const { room, playerName } = useParams()
  const result = useMemo(() => validateRouteParams(room, playerName), [room, playerName])
  if (!result.ok) {
    return (
      <Page room={null}>
        <InvalidUrlScreen message={result.message} />
      </Page>
    )
  }
  return (
    <Page room={result.route.room}>
      <RoomScreen
        key={`${result.route.room}/${result.route.playerName}`}
        route={result.route}
        connectRoom={connectRoom}
      />
    </Page>
  )
}

function App({ connectRoom }: AppProps) {
  const palette = useSelector((state: RootState) => state.settings.palette)

  return (
    <main
      data-palette={palette}
      className="main-game isolate flex min-h-screen flex-col items-center"
    >
      <AnimatedBackground />
      <SoundShortcut />
      <Routes>
        <RouterRoute
          path="/"
          element={
            <Page room={null}>
              <LandingScreen />
            </Page>
          }
        />
        <RouterRoute path="/:room/:playerName" element={<RoomRoute connectRoom={connectRoom} />} />
        <RouterRoute
          path="*"
          element={
            <Page room={null}>
              <InvalidUrlScreen message={WRONG_SHAPE_MESSAGE} />
            </Page>
          }
        />
      </Routes>
    </main>
  )
}

export default App
