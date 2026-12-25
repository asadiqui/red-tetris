import type { PieceDescriptor, PieceType } from '@red-tetris/shared'
import { describe, expect, it } from 'vitest'
import {
  hardDropped,
  movedLeft,
  penaltyReceived,
  piecesReceived,
  roundStarted,
  spawnNext,
  softDropRequested,
  spectrumPublished,
  ticked,
} from '../store/actions'
import { initialPlayState, playReducer, type PlayState } from '../store/play'
import { boardFromRows } from '../test/boardArt'
import { playReports } from './playReports'

const ROUND = 'r1'

const descriptor = (index: number, type: PieceType = 'O', roundId = ROUND): PieceDescriptor => ({
  roundId,
  index,
  type,
  origin: { x: 3, y: 0 },
  rotation: 0,
})

const buffered = (count: number, type: PieceType = 'O') =>
  piecesReceived({ pieces: Array.from({ length: count }, (_, index) => descriptor(index, type)) })

const started = (): PlayState =>
  playReducer(initialPlayState, roundStarted({ roundId: ROUND, players: [] }))

// A round with a falling O over the given board.
const falling = (rows: string[] = []): PlayState => {
  const state = playReducer(started(), buffered(3))
  return playReducer({ ...state, board: boardFromRows(rows) }, spawnNext())
}

const penalty = (count: number) =>
  penaltyReceived({ roundId: ROUND, fromPlayerId: 'bob', count, indestructible: true })

const reportsFor = (before: PlayState, action: Parameters<typeof playReducer>[1]) =>
  playReports(before, playReducer(before, action))

describe('playReports', () => {
  it('publishes a spectrum when a piece locks without clearing', () => {
    expect(reportsFor(falling(), hardDropped())).toEqual([{ kind: 'spectrum' }])
  })

  it('publishes a spectrum when a tick locks a grounded piece', () => {
    const grounded = { ...falling(), grounded: true, piece: { ...falling().piece!, y: 18 } }
    expect(reportsFor(grounded, ticked())).toEqual([{ kind: 'spectrum' }])
  })

  it.each([
    [1, ['IIII..IIII']],
    [2, ['IIII..IIII', 'IIII..IIII']],
  ])('reports a %i-line clear after the spectrum', (count, rows) => {
    expect(reportsFor(falling(rows), hardDropped())).toEqual([
      { kind: 'spectrum' },
      { kind: 'linesCleared', count },
    ])
  })

  it('reports clears of 3 and 4 lines', () => {
    const iPiece = (rows: string[]) => {
      const state = playReducer(started(), buffered(2, 'I'))
      const spawned = playReducer({ ...state, board: boardFromRows(rows) }, spawnNext())
      // Turn the I upright in column 5 so it fills four rows.
      return { ...spawned, piece: { ...spawned.piece!, rotation: 1 as const } }
    }
    const full = 'IIIII.IIII'
    expect(reportsFor(iPiece([full, full, full]), hardDropped())).toContainEqual({
      kind: 'linesCleared',
      count: 3,
    })
    expect(reportsFor(iPiece([full, full, full, full]), hardDropped())).toContainEqual({
      kind: 'linesCleared',
      count: 4,
    })
  })

  it('reports nothing for a move, a tick that only falls, or a spawn without penalty', () => {
    const state = falling()
    expect(reportsFor(state, movedLeft())).toEqual([])
    expect(reportsFor(state, ticked())).toEqual([])
    const locked = playReducer(state, hardDropped())
    expect(reportsFor(locked, spawnNext())).toEqual([])
  })

  it('reports one soft-drop cell only when the soft-drop input moves the piece down', () => {
    const state = falling()
    expect(reportsFor(state, softDropRequested())).toEqual([{ kind: 'softDrop' }])

    const grounded = { ...state, grounded: true, piece: { ...state.piece!, y: 18 } }
    expect(reportsFor(grounded, softDropRequested())).toEqual([{ kind: 'spectrum' }])
  })

  it('reports nothing when a penalty is only queued', () => {
    expect(reportsFor(falling(), penalty(2))).toEqual([])
  })

  it('publishes a spectrum when queued penalty rows are inserted at the next spawn', () => {
    const queued = playReducer(playReducer(falling(), hardDropped()), penalty(2))
    expect(reportsFor(queued, spawnNext())).toEqual([{ kind: 'spectrum' }])
  })

  it('reports a top-out when the next piece cannot spawn', () => {
    const blocked = playReducer(started(), buffered(1))
    const covered = { ...blocked, board: boardFromRows(Array(20).fill('....OO....')) }
    expect(reportsFor(covered, spawnNext())).toEqual([{ kind: 'topOut' }])
  })

  it('reports the spectrum before the top-out when penalty rows overflow the field', () => {
    const tall = playReducer(started(), buffered(1))
    const nearlyFull = {
      ...tall,
      board: boardFromRows(Array(19).fill('O.........')),
      pendingPenalty: 3,
    }
    expect(reportsFor(nearlyFull, spawnNext())).toEqual([{ kind: 'spectrum' }, { kind: 'topOut' }])
  })

  it('reports a top-out only once', () => {
    const blocked = playReducer(started(), buffered(2))
    const covered = { ...blocked, board: boardFromRows(Array(20).fill('....OO....')) }
    const out = playReducer(covered, spawnNext())
    expect(out.toppedOut).toBe(true)
    expect(reportsFor(out, spawnNext())).toEqual([])
  })

  it('reports nothing for a new round, even though the board and piece reset', () => {
    const next = roundStarted({ roundId: 'r2', players: [] })
    expect(reportsFor(falling(), next)).toEqual([])
  })

  it('reports nothing before any round', () => {
    expect(playReports(initialPlayState, initialPlayState)).toEqual([])
  })

  it('reports nothing for the sequence bump that follows a spectrum', () => {
    expect(reportsFor(falling(), spectrumPublished())).toEqual([])
  })
})
