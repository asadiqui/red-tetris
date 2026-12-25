import type { BonusMode, RoomJoinData, Spectrum } from '@red-tetris/shared'
import { describe, expect, it } from 'vitest'
import { deepFreeze } from '../test/boardArt'
import {
  connectionChanged,
  connectionLost,
  errorReported,
  gameOver,
  hostChanged,
  joinFailed,
  joinRequested,
  joinSucceeded,
  modeChanged,
  playerEliminated,
  playerJoined,
  playerLeft,
  roundStarted,
  scoreUpdated,
  spectrumUpdated,
} from './actions'
import { initialSessionState, sessionReducer, ZERO_SPECTRUM, type SessionState } from './session'

const ROUND = 'round-1'
const HEIGHTS: Spectrum = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

const joinData: RoomJoinData = {
  room: 'red',
  player: { playerId: 'me', playerName: 'Alice', host: false, active: true },
  phase: 'waiting',
  roundId: null,
  players: [
    { playerId: 'bob', playerName: 'Bob', host: true, active: true, spectrum: null },
    { playerId: 'me', playerName: 'Alice', host: false, active: true, spectrum: HEIGHTS },
  ],
}

const joined = (): SessionState =>
  sessionReducer(
    sessionReducer(initialSessionState, joinRequested({ room: 'red', playerName: 'Alice' })),
    joinSucceeded(joinData),
  )

const running = (): SessionState =>
  sessionReducer(
    joined(),
    roundStarted({
      roundId: ROUND,
      players: [
        { playerId: 'bob', playerName: 'Bob' },
        { playerId: 'me', playerName: 'Alice' },
      ],
    }),
  )

const player = (state: SessionState, playerId: string) =>
  state.players.find((member) => member.playerId === playerId)

describe('connection and joining', () => {
  it('tracks the connection status', () => {
    expect(sessionReducer(initialSessionState, connectionChanged('connected')).connection).toBe(
      'connected',
    )
  })

  it('moves to joining when a join is requested', () => {
    const state = sessionReducer(
      initialSessionState,
      joinRequested({ room: 'red', playerName: 'Alice' }),
    )
    expect(state.phase).toBe('joining')
    expect(state.room).toBe('red')
    expect(state.lastPlayerName).toBe('Alice')
  })

  it('starts with no remembered player name', () => {
    expect(initialSessionState.lastPlayerName).toBeNull()
  })

  it('keeps the remembered name through a lost connection and a failed join', () => {
    const lost = sessionReducer(joined(), connectionLost())
    expect(lost.lastPlayerName).toBe('Alice')
    const refused = sessionReducer(
      joined(),
      joinFailed({ code: 'ROOM_LOCKED', message: 'Round in progress' }),
    )
    expect(refused.lastPlayerName).toBe('Alice')
  })

  it('remembers the name of the latest join', () => {
    const state = sessionReducer(joined(), joinRequested({ room: 'blue', playerName: 'Bob' }))
    expect(state.lastPlayerName).toBe('Bob')
  })

  it('stores identity, phase and players from the join acknowledgement', () => {
    const state = joined()
    expect(state.phase).toBe('waiting')
    expect(state.playerId).toBe('me')
    expect(state.room).toBe('red')
    expect(state.players.map((member) => member.playerId)).toEqual(['bob', 'me'])
  })

  it('renders a null spectrum as ten zeros', () => {
    const state = joined()
    expect(player(state, 'bob')?.spectrum).toEqual(ZERO_SPECTRUM)
    expect(player(state, 'me')?.spectrum).toEqual(HEIGHTS)
  })

  it('moves to locked when the room is running', () => {
    const error = { code: 'ROOM_LOCKED' as const, message: 'Round in progress' }
    const state = sessionReducer(initialSessionState, joinFailed(error))
    expect(state.phase).toBe('locked')
    expect(state.lastError).toEqual(error)
  })

  it('moves to error for any other join failure', () => {
    const error = { code: 'BAD_REQUEST' as const, message: 'Bad name' }
    expect(sessionReducer(initialSessionState, joinFailed(error)).phase).toBe('error')
  })
})

describe('room membership', () => {
  it('adds a joining player with an empty spectrum', () => {
    const state = sessionReducer(
      joined(),
      playerJoined({
        player: { playerId: 'carol', playerName: 'Carol', host: false, active: true },
      }),
    )
    expect(player(state, 'carol')?.spectrum).toEqual(ZERO_SPECTRUM)
  })

  it('ignores a join notification for a known player', () => {
    const state = joined()
    const again = playerJoined({
      player: { playerId: 'bob', playerName: 'Bob', host: true, active: true },
    })
    expect(sessionReducer(state, again)).toBe(state)
  })

  it('removes a player who left', () => {
    const state = sessionReducer(
      joined(),
      playerLeft({ playerId: 'bob', playerName: 'Bob', reason: 'disconnect' }),
    )
    expect(state.players.map((member) => member.playerId)).toEqual(['me'])
  })

  it('moves the host flag to the new host', () => {
    const state = sessionReducer(joined(), hostChanged({ playerId: 'me', playerName: 'Alice' }))
    expect(player(state, 'me')?.host).toBe(true)
    expect(player(state, 'bob')?.host).toBe(false)
  })
})

describe('roundStarted', () => {
  it('starts the round and resets every spectrum to zeros', () => {
    const state = running()
    expect(state.phase).toBe('running')
    expect(state.roundId).toBe(ROUND)
    expect(state.players.every((member) => member.spectrum === ZERO_SPECTRUM)).toBe(true)
  })

  it('marks only the players in the round as active', () => {
    const state = sessionReducer(
      joined(),
      roundStarted({ roundId: ROUND, players: [{ playerId: 'me', playerName: 'Alice' }] }),
    )
    expect(player(state, 'me')?.active).toBe(true)
    expect(player(state, 'bob')?.active).toBe(false)
  })

  it('clears the previous winner', () => {
    const over = sessionReducer(
      running(),
      gameOver({
        roundId: ROUND,
        reason: 'last_player',
        winner: { playerId: 'me', playerName: 'Alice' },
      }),
    )
    const restarted = sessionReducer(over, roundStarted({ roundId: 'round-2', players: [] }))
    expect(restarted.winner).toBeNull()
    expect(restarted.gameOverReason).toBeNull()
  })
})

describe('round notifications', () => {
  it('stores an opponent spectrum for the current round', () => {
    const state = sessionReducer(
      running(),
      spectrumUpdated({
        roundId: ROUND,
        playerId: 'bob',
        playerName: 'Bob',
        sequence: 1,
        heights: HEIGHTS,
      }),
    )
    expect(player(state, 'bob')?.spectrum).toEqual(HEIGHTS)
  })

  it('ignores a spectrum from another round', () => {
    const state = running()
    const stale = spectrumUpdated({
      roundId: 'old',
      playerId: 'bob',
      playerName: 'Bob',
      sequence: 1,
      heights: HEIGHTS,
    })
    expect(sessionReducer(state, stale)).toBe(state)
  })

  it('marks an eliminated player inactive', () => {
    const state = sessionReducer(
      running(),
      playerEliminated({ roundId: ROUND, playerId: 'bob', playerName: 'Bob', reason: 'top_out' }),
    )
    expect(player(state, 'bob')?.active).toBe(false)
  })

  it('ignores an elimination from another round', () => {
    const state = running()
    const stale = playerEliminated({
      roundId: 'old',
      playerId: 'bob',
      playerName: 'Bob',
      reason: 'top_out',
    })
    expect(sessionReducer(state, stale)).toBe(state)
  })

  it('ends the round with the winner and reason', () => {
    const winner = { playerId: 'me', playerName: 'Alice' }
    const state = sessionReducer(
      running(),
      gameOver({ roundId: ROUND, reason: 'last_player', winner }),
    )
    expect(state.phase).toBe('over')
    expect(state.winner).toEqual(winner)
    expect(state.gameOverReason).toBe('last_player')
  })

  it('ignores a game over from another round', () => {
    const state = running()
    expect(
      sessionReducer(state, gameOver({ roundId: 'old', reason: 'solo_top_out', winner: null })),
    ).toBe(state)
  })
})

describe('errorReported', () => {
  it('keeps the last command error without changing the phase', () => {
    const error = { code: 'HOST_ONLY' as const, message: 'Only the host can start' }
    const state = sessionReducer(joined(), errorReported(error))
    expect(state.lastError).toEqual(error)
    expect(state.phase).toBe('waiting')
  })
})

describe('sessionReducer', () => {
  it('starts from the initial state', () => {
    expect(sessionReducer(undefined, { type: 'unknown' })).toBe(initialSessionState)
  })

  it('never mutates the previous state', () => {
    const state = deepFreeze(running())
    const actions = [
      connectionChanged('disconnected'),
      playerJoined({
        player: { playerId: 'carol', playerName: 'Carol', host: false, active: true },
      }),
      hostChanged({ playerId: 'me', playerName: 'Alice' }),
      spectrumUpdated({
        roundId: ROUND,
        playerId: 'bob',
        playerName: 'Bob',
        sequence: 2,
        heights: HEIGHTS,
      }),
      playerEliminated({ roundId: ROUND, playerId: 'bob', playerName: 'Bob', reason: 'top_out' }),
      gameOver({
        roundId: ROUND,
        reason: 'last_player',
        winner: { playerId: 'me', playerName: 'Alice' },
      }),
      playerLeft({ playerId: 'bob', playerName: 'Bob', reason: 'leave' }),
      errorReported({ code: 'BAD_REQUEST', message: 'x' }),
      roundStarted({ roundId: 'round-2', players: [] }),
    ]
    expect(() => actions.reduce(sessionReducer, state)).not.toThrow()
  })
})

describe('connectionLost', () => {
  it('moves any phase to disconnected and marks the connection closed', () => {
    const running = deepFreeze({
      ...initialSessionState,
      connection: 'connected' as const,
      phase: 'running' as const,
      roundId: ROUND,
    })
    const lost = sessionReducer(running, connectionLost())
    expect(lost.phase).toBe('disconnected')
    expect(lost.connection).toBe('disconnected')
    expect(lost.roundId).toBe(ROUND)
  })
})

describe('roundStarted and errors', () => {
  it('clears the last command error when a round starts', () => {
    const refused = deepFreeze({
      ...initialSessionState,
      phase: 'over' as const,
      lastError: { code: 'GAME_NOT_OVER' as const, message: 'Not over' },
    })
    const started = sessionReducer(refused, roundStarted({ roundId: ROUND, players: [] }))
    expect(started.lastError).toBeNull()
  })
})

describe('joinSucceeded after an earlier room', () => {
  it('forgets the winner and reason of a round this client saw elsewhere', () => {
    const finished = sessionReducer(
      running(),
      gameOver({
        roundId: ROUND,
        reason: 'last_player',
        winner: { playerId: 'bob', playerName: 'Bob' },
      }),
    )
    expect(finished.winner).not.toBeNull()
    const rejoined = sessionReducer(
      deepFreeze(finished),
      joinSucceeded({ ...joinData, room: 'blue', phase: 'over', roundId: 'round-blue' }),
    )
    expect(rejoined.phase).toBe('over')
    expect(rejoined.winner).toBeNull()
    expect(rejoined.gameOverReason).toBeNull()
  })
})

describe('sessionReducer: scores', () => {
  const inRound = () =>
    sessionReducer(
      sessionReducer(initialSessionState, joinSucceeded(joinData)),
      roundStarted({
        roundId: ROUND,
        players: joinData.players.map(({ playerId, playerName }) => ({ playerId, playerName })),
      }),
    )
  const scoreOf = (state: SessionState, playerId: string) =>
    state.players.find((member) => member.playerId === playerId)?.score

  it('starts every member of a joined room at 0', () => {
    const state = sessionReducer(initialSessionState, joinSucceeded(joinData))
    expect(state.players.map((member) => member.score)).toEqual(joinData.players.map(() => 0))
  })

  it('starts a player who joins later at 0', () => {
    const state = sessionReducer(
      sessionReducer(initialSessionState, joinSucceeded(joinData)),
      playerJoined({
        player: { playerId: 'carol', playerName: 'Carol', host: false, active: true },
      }),
    )
    expect(scoreOf(state, 'carol')).toBe(0)
  })

  it('sets the total for the current round only', () => {
    const state = deepFreeze(inRound())
    expect(
      scoreOf(
        sessionReducer(state, scoreUpdated({ roundId: ROUND, playerId: 'bob', totalScore: 500 })),
        'bob',
      ),
    ).toBe(500)
    expect(
      sessionReducer(state, scoreUpdated({ roundId: 'other', playerId: 'bob', totalScore: 500 })),
    ).toBe(state)
  })

  it('ignores a score before any round', () => {
    const state = sessionReducer(initialSessionState, joinSucceeded(joinData))
    expect(
      sessionReducer(state, scoreUpdated({ roundId: ROUND, playerId: 'bob', totalScore: 100 })),
    ).toEqual(state)
  })

  it('ignores a score for a player who is not in the room', () => {
    const state = inRound()
    const next = sessionReducer(
      state,
      scoreUpdated({ roundId: ROUND, playerId: 'ghost', totalScore: 100 }),
    )
    expect(next.players).toEqual(state.players)
  })

  it('resets every score when the next round starts', () => {
    const scored = sessionReducer(
      inRound(),
      scoreUpdated({ roundId: ROUND, playerId: 'bob', totalScore: 800 }),
    )
    const next = sessionReducer(
      scored,
      roundStarted({ roundId: 'round-2', players: [{ playerId: 'bob', playerName: 'Bob' }] }),
    )
    expect(next.players.map((member) => member.score)).toEqual(next.players.map(() => 0))
  })
})

describe('room mode', () => {
  const FAST: BonusMode = 'increased_gravity'
  const UNKNOWN = 'sideways' as BonusMode
  const fastLobby = () => sessionReducer(joined(), modeChanged({ mode: FAST }))

  it('is classic before joining and when the join answer has no mode', () => {
    expect(initialSessionState.mode).toBe('classic')
    expect(joined().mode).toBe('classic')
  })

  it('comes from the join answer, and does not carry over to another room', () => {
    const fast = sessionReducer(joined(), joinSucceeded({ ...joinData, mode: FAST }))
    expect(fast.mode).toBe(FAST)
    expect(sessionReducer(fast, joinSucceeded({ ...joinData, room: 'blue' })).mode).toBe('classic')
  })

  it('follows room:modeChanged both ways without mutating state', () => {
    const fast = sessionReducer(deepFreeze(joined()), modeChanged({ mode: FAST }))
    expect(fast.mode).toBe(FAST)
    expect(sessionReducer(fast, modeChanged({ mode: 'classic' })).mode).toBe('classic')
  })

  it('accepts Score Rush from the join answer, a change and a round start', () => {
    const mode: BonusMode = 'score_rush'
    expect(sessionReducer(joined(), joinSucceeded({ ...joinData, mode })).mode).toBe(mode)
    expect(sessionReducer(joined(), modeChanged({ mode })).mode).toBe(mode)
    expect(sessionReducer(joined(), roundStarted({ roundId: ROUND, players: [], mode })).mode).toBe(
      mode,
    )
  })

  it('clears an earlier refused command when it changes', () => {
    const refused = sessionReducer(
      joined(),
      errorReported({ code: 'BAD_REQUEST', message: 'Unknown mode' }),
    )
    expect(sessionReducer(refused, modeChanged({ mode: FAST })).lastError).toBeNull()
  })

  it('takes the mode a round starts with, and keeps the current one if it is missing', () => {
    const round = { roundId: ROUND, players: [] }
    expect(sessionReducer(joined(), roundStarted({ ...round, mode: FAST })).mode).toBe(FAST)
    expect(sessionReducer(fastLobby(), roundStarted({ ...round, mode: 'classic' })).mode).toBe(
      'classic',
    )
    expect(sessionReducer(fastLobby(), roundStarted(round)).mode).toBe(FAST)
  })

  it('survives a new host and the end of the round', () => {
    const newHost = sessionReducer(
      fastLobby(),
      hostChanged({ playerId: 'me', playerName: 'Alice' }),
    )
    const started = sessionReducer(newHost, roundStarted({ roundId: ROUND, players: [] }))
    const over = sessionReducer(
      started,
      gameOver({ roundId: ROUND, reason: 'no_active_players', winner: null }),
    )
    expect(over.phase).toBe('over')
    expect(over.mode).toBe(FAST)
  })

  it('treats a mode this client does not know as classic', () => {
    expect(sessionReducer(joined(), joinSucceeded({ ...joinData, mode: UNKNOWN })).mode).toBe(
      'classic',
    )
    expect(sessionReducer(fastLobby(), modeChanged({ mode: UNKNOWN })).mode).toBe('classic')
    expect(
      sessionReducer(fastLobby(), roundStarted({ roundId: ROUND, players: [], mode: UNKNOWN }))
        .mode,
    ).toBe('classic')
  })
})
