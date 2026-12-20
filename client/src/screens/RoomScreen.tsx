import { useEffect, useMemo } from 'react'
import { useSelector, useStore } from 'react-redux'
import type { ConnectRoom } from '../game/roomCommands'
import type { Route } from '../routing/validateRoute'
import type { RootState } from '../store/store'
import { DisconnectedScreen } from './DisconnectedScreen'
import { ErrorScreen } from './ErrorScreen'
import { GameInProgressScreen } from './GameInProgressScreen'
import { GameOverScreen } from './GameOverScreen'
import { JoiningScreen } from './JoiningScreen'
import { LobbyScreen } from './LobbyScreen'
import { PlayingScreen } from './PlayingScreen'

type RoomScreenProps = {
  readonly route: Route
  readonly connectRoom: ConnectRoom
}

// Joins the room on mount, leaves it on unmount, and shows the screen for the session phase.
export function RoomScreen({ route, connectRoom }: RoomScreenProps) {
  const store = useStore<RootState>()
  const phase = useSelector((state: RootState) => state.session.phase)
  const lastError = useSelector((state: RootState) => state.session.lastError)
  const connection = useMemo(() => connectRoom(store, route), [connectRoom, store, route])

  useEffect(() => {
    connection.join()
    return connection.dispose
  }, [connection])

  switch (phase) {
    case 'idle':
    case 'joining':
      return <JoiningScreen route={route} />
    case 'waiting':
      return <LobbyScreen commands={connection.commands} />
    case 'running':
      return <PlayingScreen pieceSource={connection.pieceSource} />
    case 'over':
      return <GameOverScreen commands={connection.commands} />
    case 'locked':
      return <GameInProgressScreen route={route} />
    case 'error':
      return <ErrorScreen error={lastError} />
    case 'disconnected':
      return <DisconnectedScreen />
  }
}
