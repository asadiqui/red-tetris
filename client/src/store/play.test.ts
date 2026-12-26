import type { PieceDescriptor, PieceType } from '@red-tetris/shared'
import { describe, expect, it } from 'vitest'
import { createBoard } from '../engine/board'
import { boardFromRows, boardToRows, deepFreeze } from '../test/boardArt'
import {
  clearAccepted,
  gameOver,
  hardDropped,
  joinSucceeded,
  movedLeft,
  movedRight,
  pauseToggled,
  penaltyReceived,
  piecesReceived,
  rotated,
  roundStarted,
  spawnNext,
  spectrumPublished,
  ticked,
} from './actions'
import { initialPlayState, playReducer, type PlayState } from './play'

const ROUND = 'round-1'

const descriptor = (index: number, type: PieceType = 'O', roundId = ROUND): PieceDescriptor => ({
  roundId,
  index,
  type,
  origin: { x: 3, y: 0 },
  rotation: 0,
})

const started = (): PlayState =>
  playReducer(initialPlayState, roundStarted({ roundId: ROUND, players: [] }))

// A running round with the given pieces buffered and the first one spawned.
const playing = (types: PieceType[] = ['O', 'T']): PlayState => {
  const pieces = types.map((type, index) => descriptor(index, type))
  return playReducer(playReducer(started(), piecesReceived({ pieces })), spawnNext())
}

const penalty = (count: number, roundId = ROUND) =>
  penaltyReceived({ roundId, fromPlayerId: 'bob', count, indestructible: true })

describe('roundStarted', () => {
  it('resets the board, buffer, spectrum sequence, penalty queue and flags', () => {
    const dirty: PlayState = {
      ...playing(),
      board: boardFromRows(['IIII......']),
      pendingPenalty: 3,
      spectrumSequence: 7,
      toppedOut: true,
      roundOver: true,
      lastCleared: 2,
      lastLineClear: { count: 3, rows: [18, 19] },
      acceptedLines: 34,
    }
    const next = playReducer(dirty, roundStarted({ roundId: 'round-2', players: [] }))
    expect(next).toEqual({ ...initialPlayState, roundId: 'round-2', board: createBoard() })
  })
})

describe('piecesReceived', () => {
  it('buffers pieces in order and advances the next index to request', () => {
    const state = playReducer(started(), piecesReceived({ pieces: [descriptor(0), descriptor(1)] }))
    expect(state.buffer.map((piece) => piece.index)).toEqual([0, 1])
    expect(state.nextRequestIndex).toBe(2)
  })

  it('ignores pieces it already has, pieces after a gap and pieces from another round', () => {
    const once = playReducer(started(), piecesReceived({ pieces: [descriptor(0), descriptor(1)] }))
    const again = playReducer(
      once,
      piecesReceived({
        pieces: [descriptor(1), descriptor(2), descriptor(4), descriptor(3, 'I', 'old')],
      }),
    )
    expect(again.buffer.map((piece) => piece.index)).toEqual([0, 1, 2])
    expect(again.nextRequestIndex).toBe(3)
  })
})

describe('piecesReceived with nothing new', () => {
  it('keeps the same state when every piece is already buffered', () => {
    const state = playReducer(started(), piecesReceived({ pieces: [descriptor(0)] }))
    expect(playReducer(state, piecesReceived({ pieces: [descriptor(0)] }))).toBe(state)
  })
})

describe('spawnNext', () => {
  it('spawns the first buffered piece at its descriptor position', () => {
    const state = playing(['T', 'I'])
    expect(state.piece).toEqual({ type: 'T', rotation: 0, x: 3, y: 0 })
    expect(state.buffer.map((piece) => piece.type)).toEqual(['I'])
  })

  it('does nothing while a piece is still falling', () => {
    const state = playing()
    expect(playReducer(state, spawnNext())).toBe(state)
  })

  it('waits when the buffer is empty', () => {
    const state = started()
    expect(playReducer(state, spawnNext())).toBe(state)
  })

  it('inserts queued penalty rows before the new piece enters', () => {
    const withPenalty = playReducer(
      playReducer(started(), piecesReceived({ pieces: [descriptor(0)] })),
      penalty(2),
    )
    const state = playReducer(withPenalty, spawnNext())
    expect(boardToRows(state.board)).toEqual(['XXXXXXXXXX', 'XXXXXXXXXX'])
    expect(state.pendingPenalty).toBe(0)
    expect(state.piece).not.toBeNull()
  })

  it('tops out when the new piece cannot enter, and only once', () => {
    const full = Array.from({ length: 20 }, () => '....I.....')
    const blocked: PlayState = {
      ...playReducer(started(), piecesReceived({ pieces: [descriptor(0), descriptor(1)] })),
      board: boardFromRows(full),
    }
    const toppedOut = playReducer(blocked, spawnNext())
    expect(toppedOut.toppedOut).toBe(true)
    expect(toppedOut.piece).toBeNull()
    expect(playReducer(toppedOut, spawnNext())).toBe(toppedOut)
  })

  it('tops out when penalty rows push the stack above the top', () => {
    const tower = Array.from({ length: 20 }, () => 'I.........')
    const state: PlayState = {
      ...playReducer(started(), piecesReceived({ pieces: [descriptor(0)] })),
      board: boardFromRows(tower),
      pendingPenalty: 1,
    }
    expect(playReducer(state, spawnNext()).toppedOut).toBe(true)
  })
})

describe('moves', () => {
  it('moves the piece left and right', () => {
    const state = playing()
    expect(playReducer(state, movedLeft()).piece?.x).toBe(2)
    expect(playReducer(state, movedRight()).piece?.x).toBe(4)
  })

  it('rotates the piece clockwise', () => {
    expect(playReducer(playing(['T']), rotated()).piece?.rotation).toBe(1)
  })

  it('keeps the same state when a move is blocked', () => {
    const atWall: PlayState = { ...playing(), piece: { type: 'O', rotation: 0, x: -1, y: 5 } }
    expect(playReducer(atWall, movedLeft())).toBe(atWall)
  })

  it('clears grounded when a move frees the piece', () => {
    const ledge: PlayState = {
      ...playing(),
      board: boardFromRows(['JJJJ......']),
      piece: { type: 'O', rotation: 0, x: 2, y: 17 },
      grounded: true,
    }
    const slid = playReducer(ledge, movedRight())
    expect(slid.piece?.x).toBe(3)
    expect(slid.grounded).toBe(false)
  })
})

describe('ticked', () => {
  it('moves the piece down one row', () => {
    expect(playReducer(playing(), ticked()).piece?.y).toBe(1)
  })

  it('grounds a resting piece, then locks it on the next tick', () => {
    const resting: PlayState = { ...playing(), piece: { type: 'O', rotation: 0, x: 3, y: 18 } }
    const grounded = playReducer(resting, ticked())
    expect(grounded.grounded).toBe(true)
    expect(grounded.piece).toEqual(resting.piece)
    const locked = playReducer(grounded, ticked())
    expect(locked.piece).toBeNull()
    expect(locked.grounded).toBe(false)
    expect(boardToRows(locked.board)).toEqual(['....OO....', '....OO....'])
  })

  it('records the lines cleared by the lock', () => {
    const state: PlayState = {
      ...playing(),
      board: boardFromRows(['IIII..IIII', 'IIII..IIII']),
      piece: { type: 'O', rotation: 0, x: 3, y: 18 },
      grounded: true,
    }
    const locked = playReducer(state, ticked())
    expect(locked.lastCleared).toBe(2)
    expect(boardToRows(locked.board)).toEqual([])
  })

  it('resets lastCleared when the next piece spawns', () => {
    const cleared: PlayState = { ...playing(), piece: null, lastCleared: 2 }
    expect(playReducer(cleared, spawnNext()).lastCleared).toBe(0)
  })
})

describe('clearAccepted', () => {
  it.each([
    ['a tick', ticked()],
    ['a hard drop', hardDropped()],
  ])('a clear by %s does not count until the server accepts it', (_label, action) => {
    const state: PlayState = {
      ...playing(),
      board: boardFromRows(['IIII..IIII', 'IIII..IIII']),
      piece: { type: 'O', rotation: 0, x: 3, y: 18 },
      grounded: true,
      acceptedLines: 9,
    }
    const cleared = playReducer(state, action)
    expect(cleared.lastCleared).toBe(2)
    expect(cleared.acceptedLines).toBe(9)
    const accepted = playReducer(cleared, clearAccepted({ roundId: ROUND, count: 2 }))
    expect(accepted.acceptedLines).toBe(11)
    expect(playReducer(accepted, spawnNext()).acceptedLines).toBe(11)
  })

  it('ignores a clear of another round', () => {
    const state = playing()
    expect(playReducer(state, clearAccepted({ roundId: 'old', count: 4 }))).toBe(state)
  })
})

describe('hardDropped', () => {
  it('drops and locks the piece at once', () => {
    const state = playReducer(playing(), hardDropped())
    expect(state.piece).toBeNull()
    expect(boardToRows(state.board)).toEqual(['....OO....', '....OO....'])
    expect(state.lastCleared).toBe(0)
  })

  it('records the trail, and keeps it when the next piece spawns', () => {
    const dropped = playReducer(playing(['O', 'T']), hardDropped())
    expect(dropped.lastHardDrop).toEqual({
      count: 1,
      trail: [
        { x: 4, y: 0, rows: 18 },
        { x: 5, y: 0, rows: 18 },
      ],
    })
    expect(playReducer(dropped, spawnNext()).lastHardDrop).toBe(dropped.lastHardDrop)
  })

  it('counts every hard drop of the round', () => {
    const actions = [hardDropped(), spawnNext(), hardDropped()]
    expect(actions.reduce(playReducer, playing(['O', 'O'])).lastHardDrop?.count).toBe(2)
  })

  it('records nothing for a piece that locks on a tick', () => {
    const state = Array.from({ length: 20 }, () => ticked()).reduce(playReducer, playing())
    expect(state.piece).toBeNull()
    expect(state.lastHardDrop).toBeNull()
  })

  it('forgets the last drop when a new round starts', () => {
    const dropped = playReducer(playing(), hardDropped())
    const next = playReducer(dropped, roundStarted({ roundId: 'round-2', players: [] }))
    expect(next.lastHardDrop).toBeNull()
  })
})

describe('penaltyReceived', () => {
  it('adds the count to the queue without touching the board', () => {
    const state = playReducer(playReducer(playing(), penalty(2)), penalty(1))
    expect(state.pendingPenalty).toBe(3)
    expect(boardToRows(state.board)).toEqual([])
  })

  it('ignores a penalty from another round', () => {
    const state = playing()
    expect(playReducer(state, penalty(2, 'old'))).toBe(state)
  })

  it('ignores a penalty after a local top-out', () => {
    const state: PlayState = { ...playing(), toppedOut: true }
    expect(playReducer(state, penalty(2))).toBe(state)
  })

  it('ignores a penalty after game over', () => {
    const over = playReducer(
      playing(),
      gameOver({ roundId: ROUND, reason: 'solo_top_out', winner: null }),
    )
    expect(playReducer(over, penalty(2))).toBe(over)
  })
})

describe('spectrumPublished', () => {
  it('counts sequences from 1 within a round', () => {
    const once = playReducer(started(), spectrumPublished())
    expect(once.spectrumSequence).toBe(1)
    expect(playReducer(once, spectrumPublished()).spectrumSequence).toBe(2)
  })
})

describe('gameOver', () => {
  it('stops input for the current round', () => {
    const over = playReducer(
      playing(),
      gameOver({ roundId: ROUND, reason: 'solo_top_out', winner: null }),
    )
    expect(over.roundOver).toBe(true)
    for (const action of [
      movedLeft(),
      movedRight(),
      rotated(),
      ticked(),
      hardDropped(),
      spawnNext(),
    ]) {
      expect(playReducer(over, action)).toBe(over)
    }
  })

  it('ignores a game over for another round', () => {
    const state = playing()
    const action = gameOver({ roundId: 'old', reason: 'solo_top_out', winner: null })
    expect(playReducer(state, action)).toBe(state)
  })
})

describe('pauseToggled', () => {
  const alice = { playerId: 'a', playerName: 'Alice' }
  const bob = { playerId: 'b', playerName: 'Bob' }
  const solo = (): PlayState => ({ ...playing(['O', 'T']), solo: true })
  const paused = (): PlayState => playReducer(solo(), pauseToggled())

  it.each([
    ['one player', [alice], true],
    ['two players', [alice, bob], false],
  ])('a round that starts with %s', (_label, players, pauses) => {
    const round = playReducer(initialPlayState, roundStarted({ roundId: ROUND, players }))
    expect(round.paused).toBe(false)
    expect(playReducer(round, pauseToggled()).paused).toBe(pauses)
  })

  it('pauses and resumes without changing the board or the piece', () => {
    const before = solo()
    expect(playReducer(before, pauseToggled())).toEqual({ ...before, paused: true })
    expect(playReducer(paused(), pauseToggled())).toEqual(before)
  })

  it.each([
    ['with other players', { solo: false }],
    ['before a round', { roundId: null }],
    ['after a top-out', { toppedOut: true }],
    ['after game over', { roundOver: true }],
  ])('does nothing %s', (_label, change) => {
    const state: PlayState = { ...solo(), ...change }
    expect(playReducer(state, pauseToggled())).toBe(state)
  })

  it.each([movedLeft(), movedRight(), rotated(), ticked(), hardDropped()])(
    'ignores $type while paused',
    (action) => {
      const state = paused()
      expect(playReducer(state, action)).toBe(state)
    },
  )

  it('keeps pieces that arrive while paused, and spawns only after resuming', () => {
    const waiting: PlayState = { ...started(), solo: true, paused: true }
    const received = playReducer(waiting, piecesReceived({ pieces: [descriptor(0)] }))
    expect(received.buffer).toHaveLength(1)
    expect(playReducer(received, spawnNext())).toBe(received)
    const resumed = playReducer(received, pauseToggled())
    expect(playReducer(resumed, spawnNext()).piece?.type).toBe('O')
  })

  it('ends the pause on game over and on a new round', () => {
    const over = gameOver({ roundId: ROUND, reason: 'solo_top_out', winner: null })
    expect(playReducer(paused(), over).paused).toBe(false)
    const next = roundStarted({ roundId: 'round-2', players: [alice] })
    expect(playReducer(paused(), next).paused).toBe(false)
  })
})

describe('after a top-out', () => {
  it('ignores moves, ticks and drops', () => {
    const state: PlayState = { ...playing(), toppedOut: true }
    for (const action of [movedLeft(), movedRight(), rotated(), ticked(), hardDropped()]) {
      expect(playReducer(state, action)).toBe(state)
    }
  })
})

describe('playReducer', () => {
  it('starts from the initial state', () => {
    expect(playReducer(undefined, { type: 'unknown' })).toBe(initialPlayState)
  })

  it('ignores unrelated actions while a piece is falling', () => {
    const state = playing()
    expect(playReducer(state, { type: 'session/connectionChanged', payload: 'connected' })).toBe(
      state,
    )
  })

  it('never mutates the previous state', () => {
    const state = deepFreeze({
      ...playing(['O', 'T', 'I']),
      board: boardFromRows(['IIII..IIII']),
      pendingPenalty: 1,
    })
    const actions = [
      movedLeft(),
      movedRight(),
      rotated(),
      ticked(),
      hardDropped(),
      spawnNext(),
      penalty(1),
      spectrumPublished(),
      piecesReceived({ pieces: [descriptor(3)] }),
      gameOver({ roundId: ROUND, reason: 'solo_top_out', winner: null }),
      roundStarted({ roundId: 'round-2', players: [] }),
    ]
    expect(() => actions.reduce(playReducer, state)).not.toThrow()
  })
})

describe('joinSucceeded', () => {
  it("drops an earlier room's board, pieces, queue and flags", () => {
    const earlier = deepFreeze(playReducer(playReducer(playing(), hardDropped()), penalty(2)))
    expect(boardToRows(earlier.board)).not.toEqual([])
    const joined = playReducer(
      earlier,
      joinSucceeded({
        room: 'blue',
        player: { playerId: 'me', playerName: 'Alice', host: false, active: true },
        phase: 'over',
        roundId: 'round-blue',
        players: [],
      }),
    )
    expect(joined).toEqual(initialPlayState)
  })
})

describe('lastLineClear', () => {
  const beforeClear = (rows: string[], y = 18): PlayState => ({
    ...playing(['O', 'O', 'O']),
    board: boardFromRows(rows),
    piece: { type: 'O', rotation: 0, x: 3, y },
    grounded: true,
  })
  const full = 'IIII..IIII'

  it.each([
    ['a tick', ticked()],
    ['a hard drop', hardDropped()],
  ])('records the rows cleared by %s, and keeps them when the next piece spawns', (_, action) => {
    const cleared = playReducer(beforeClear([full, full]), action)
    expect(cleared.lastLineClear).toEqual({ count: 1, rows: [18, 19] })
    expect(playReducer(cleared, spawnNext()).lastLineClear).toBe(cleared.lastLineClear)
  })

  it('records only the full rows', () => {
    const state = playReducer(beforeClear(['III...IIII', full]), hardDropped())
    expect(state.lastLineClear).toEqual({ count: 1, rows: [19] })
  })

  it.each([
    ['a tick', ticked()],
    ['a hard drop', hardDropped()],
  ])('is unchanged when %s locks without a clear', (_, action) => {
    const lastLineClear = { count: 2, rows: [19] }
    const state = { ...beforeClear([]), lastLineClear }
    const next = playReducer(state, action)
    expect(next.piece).toBeNull()
    expect(next.lastLineClear).toBe(lastLineClear)
  })

  it('counts every clear of the round, so the same rows animate again', () => {
    const once = playReducer(beforeClear([full, full]), hardDropped())
    const again = { ...beforeClear([full, full]), lastLineClear: once.lastLineClear }
    expect(playReducer(again, hardDropped()).lastLineClear).toEqual({ count: 2, rows: [18, 19] })
  })

  it('is forgotten when a new round starts', () => {
    const cleared = playReducer(beforeClear([full, full]), hardDropped())
    const next = playReducer(cleared, roundStarted({ roundId: 'round-2', players: [] }))
    expect(next.lastLineClear).toBeNull()
  })
})
