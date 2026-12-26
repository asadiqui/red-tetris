import { describe, expect, it } from 'vitest'
import type { PieceDescriptor } from '@red-tetris/shared'
import { DomainError, Game, Piece, Player } from './index.js'
import { validateOpaqueId } from './validation.js'

const pieceDescriptor = (overrides: Partial<PieceDescriptor> = {}): PieceDescriptor => ({
  roundId: 'round-1',
  index: 0,
  type: 'T',
  origin: { x: 3, y: 0 },
  rotation: 0,
  ...overrides,
})

const player = (playerId: string, room = 'red', playerName = 'Alice') =>
  new Player({ playerId, playerName, room })

function expectDomainError(action: () => unknown, code: DomainError['code']): void {
  try {
    action()
    expect.fail(`Expected ${code}`)
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError)
    expect((error as DomainError).code).toBe(code)
  }
}

describe('opaque identifiers', () => {
  it('accepts identifiers up to 64 characters and rejects longer values', () => {
    expect(validateOpaqueId('i'.repeat(64), 'id')).toBe('i'.repeat(64))
    expect(() => validateOpaqueId('i'.repeat(65), 'id')).toThrow(DomainError)
  })
})

describe('Player', () => {
  it('uses a class prototype and normalizes valid room and display names', () => {
    const member = player('player-1', ' red ', ' Alice ')
    expect(Object.getPrototypeOf(member)).toBe(Player.prototype)
    expect(member.room).toBe('red')
    expect(member.playerName).toBe('Alice')
    expect(member.connected).toBe(true)
    expect(member.active).toBe(true)
    expect(member.host).toBe(false)
  })

  it('rejects empty identifiers, invalid names, controls, and overlong names', () => {
    for (const options of [
      { playerId: '', playerName: 'Alice', room: 'red' },
      { playerId: 'p\u0000', playerName: 'Alice', room: 'red' },
      { playerId: 'p', playerName: '  ', room: 'red' },
      { playerId: 'p', playerName: 'A\nlice', room: 'red' },
      { playerId: 'p', playerName: 'a'.repeat(65), room: 'red' },
      { playerId: 'p', playerName: 'Alice', room: '  ' },
    ]) {
      expect(() => new Player(options)).toThrow(DomainError)
    }
  })

  it('keeps host, elimination, and disconnect state consistent', () => {
    const member = player('player-1')
    member.setHost(true)
    expect(member.host).toBe(true)
    expect(member.eliminate()).toBe(true)
    expect(member.eliminate()).toBe(false)
    expect(member.active).toBe(false)
    member.disconnect()
    expect(member.connected).toBe(false)
    expect(member.host).toBe(false)
    expect(() => member.setHost(true)).toThrow(DomainError)
  })
})

describe('Piece', () => {
  it('is prototype-backed, preserves the shared type and spawn descriptor, and serializes defensively', () => {
    const descriptor = pieceDescriptor({ type: 'Z' })
    const piece = new Piece(descriptor)
    descriptor.origin.x = 8
    expect(Object.getPrototypeOf(piece)).toBe(Piece.prototype)
    expect(piece.toDescriptor()).toEqual({
      roundId: 'round-1', index: 0, type: 'Z', origin: { x: 3, y: 0 }, rotation: 0,
    })
    const serialized = piece.toDescriptor()
    serialized.origin.x = 6
    expect(piece.toDescriptor().origin.x).toBe(3)
  })

  it('rejects an invalid type, identifier, index, spawn origin, or orientation', () => {
    const invalidDescriptors = [
      pieceDescriptor({ roundId: '' }),
      pieceDescriptor({ index: -1 }),
      pieceDescriptor({ index: 0.5 }),
      pieceDescriptor({ type: 'Q' as PieceDescriptor['type'] }),
      pieceDescriptor({ origin: { x: 4, y: 0 } }),
      pieceDescriptor({ origin: { x: 3, y: 1 } }),
      pieceDescriptor({ rotation: 1 }),
    ]
    for (const descriptor of invalidDescriptors) {
      expect(() => new Piece(descriptor)).toThrow(DomainError)
    }
  })
})

describe('Game', () => {
  it('defaults each room to classic and changes mode only for its host outside a running round', () => {
    const red = new Game('red')
    const blue = new Game('blue')
    red.addPlayer(player('red-host', 'red'))
    red.addPlayer(player('red-guest', 'red'))
    blue.addPlayer(player('blue-host', 'blue'))

    expect(red.mode).toBe('classic')
    expect(blue.mode).toBe('classic')
    expect(red.setMode('red-host', 'increased_gravity')).toBe('increased_gravity')
    expect(red.mode).toBe('increased_gravity')
    expect(blue.mode).toBe('classic')
    expectDomainError(() => red.setMode('red-guest', 'classic'), 'HOST_ONLY')
    expect(red.mode).toBe('increased_gravity')
    expectDomainError(() => red.setMode('red-host', 'unknown'), 'BAD_REQUEST')
    expect(red.mode).toBe('increased_gravity')

    red.startRound('red-host', 'round-1')
    expectDomainError(() => red.setMode('red-host', 'classic'), 'GAME_ALREADY_RUNNING')
    expect(red.mode).toBe('increased_gravity')
  })

  it('keeps independent room state and exposes defensive membership and winner views', () => {
    const red = new Game('red')
    const blue = new Game('blue')
    const aliceRed = player('red-alice', 'red')
    const aliceBlue = player('blue-alice', 'blue')
    red.addPlayer(aliceRed)
    blue.addPlayer(aliceBlue)
    expect(Object.getPrototypeOf(red)).toBe(Game.prototype)
    expect(red.host).toBe(aliceRed)
    expect(red.players).toEqual([aliceRed])
    expect(blue.host).toBe(aliceBlue)
    red.players.pop()
    expect(red.players).toEqual([aliceRed])
    expect(blue.players).toEqual([aliceBlue])
    expect(() => red.addPlayer(aliceBlue)).toThrow(DomainError)
  })

  it('assigns the first member as host, allows duplicate display names, and rejects repeated membership', () => {
    const game = new Game('red')
    const first = player('p1', 'red', 'Same')
    const second = player('p2', 'red', 'Same')
    game.addPlayer(first)
    game.addPlayer(second)
    expect(game.host).toBe(first)
    expect(first.host).toBe(true)
    expect(second.host).toBe(false)
    expectDomainError(() => game.addPlayer(first), 'ALREADY_JOINED')
  })

  it('caps membership at five and frees a slot when a member leaves', () => {
    const game = new Game('red')
    const members = Array.from({ length: 5 }, (_, index) => player(`p${index + 1}`))
    members.forEach((member) => game.addPlayer(member))

    expect(game.players).toHaveLength(5)
    expectDomainError(() => game.addPlayer(player('p6')), 'ROOM_FULL')
    expect(game.players.map((member) => member.playerId)).not.toContain('p6')

    game.removePlayer('p3')
    game.addPlayer(player('p6'))
    expect(game.players.map((member) => member.playerId)).toEqual(['p1', 'p2', 'p4', 'p5', 'p6'])
  })

  it('keeps running-phase rejection precedence even when the room is at capacity', () => {
    const game = new Game('red')
    Array.from({ length: 5 }, (_, index) => player(`p${index + 1}`)).forEach((member) => game.addPlayer(member))
    game.startRound('p1', 'round-1')

    expectDomainError(() => game.addPlayer(player('p6')), 'ROOM_LOCKED')
    expect(game.players).toHaveLength(5)
  })

  it('migrates the host to the earliest joined survivor and reports membership errors', () => {
    const game = new Game('red')
    const first = player('p1')
    const second = player('p2')
    const third = player('p3')
    game.addPlayer(first)
    game.addPlayer(second)
    game.addPlayer(third)
    const nonHostDeparture = game.removePlayer('p3')
    expect(nonHostDeparture.hostChanged).toBe(false)
    expect(game.host).toBe(first)
    const hostDeparture = game.removePlayer('p1')
    expect(hostDeparture.hostChanged).toBe(true)
    expect(game.host).toBe(second)
    expect(game.players.map((member) => member.playerId)).toEqual(['p2'])
    expect(game.removePlayer('p2').host).toBeNull()
    expect(game.host).toBeNull()
    expectDomainError(() => game.removePlayer('missing'), 'NOT_IN_ROOM')
  })

  it('enforces host-only lifecycle transitions and validates game-over winners', () => {
    const game = new Game('red')
    const host = player('host')
    const guest = player('guest')
    game.addPlayer(host)
    game.addPlayer(guest)
    expectDomainError(() => game.startRound('guest', 'round-1'), 'HOST_ONLY')
    expectDomainError(() => game.restartRound('host', 'round-1'), 'GAME_NOT_OVER')
    game.startRound('host', 'round-1')
    expect(game.phase).toBe('running')
    expect(game.roundId).toBe('round-1')
    expectDomainError(() => game.startRound('host', 'round-2'), 'GAME_ALREADY_RUNNING')
    expectDomainError(() => game.restartRound('host', 'round-2'), 'GAME_NOT_OVER')
    expectDomainError(() => game.finishRound('last_player', 'guest'), 'BAD_REQUEST')
    expectDomainError(() => game.finishRound('last_player', 'host'), 'BAD_REQUEST')
    expect(game.eliminatePlayer('guest')).toBe(true)
    expect(game.eliminatePlayer('guest')).toBe(false)
    expect(game.players).toContain(guest)
    expect(game.players.find((member) => member.playerId === 'guest')?.active).toBe(false)
    expectDomainError(() => game.finishRound('highest_score', 'host'), 'BAD_REQUEST')
    game.finishRound('last_player', 'host')
    expect(game.phase).toBe('over')
    expect(game.winner).toEqual({ playerId: 'host', playerName: 'Alice' })
    const winnerView = game.winner
    if (winnerView) winnerView.playerName = 'changed'
    expect(game.winner?.playerName).toBe('Alice')
    expectDomainError(() => game.startRound('host', 'round-2'), 'GAME_ALREADY_RUNNING')
    expectDomainError(() => game.restartRound('guest', 'round-2'), 'HOST_ONLY')
    expectDomainError(() => game.restartRound('host', 'round-1'), 'BAD_REQUEST')
  })

  it('accepts round end reasons only when active players and winner match', () => {
    const solo = new Game('solo')
    const alice = player('alice', 'solo')
    solo.addPlayer(alice)
    solo.startRound('alice', 'solo-1')
    expectDomainError(() => solo.finishRound('no_active_players', null), 'BAD_REQUEST')
    solo.eliminatePlayer('alice')
    expectDomainError(() => solo.finishRound('solo_top_out', 'missing'), 'BAD_REQUEST')
    solo.finishRound('solo_top_out', null)
    expect(solo.winner).toBeNull()

    const empty = new Game('empty')
    const bob = player('bob', 'empty')
    empty.addPlayer(bob)
    empty.startRound('bob', 'empty-1')
    empty.eliminatePlayer('bob')
    expectDomainError(() => empty.finishRound('no_active_players', 'unknown'), 'BAD_REQUEST')
    empty.finishRound('no_active_players', null)
    expect(empty.phase).toBe('over')

    const multiplayerEmpty = new Game('multiplayer-empty')
    multiplayerEmpty.addPlayer(player('multi-a', 'multiplayer-empty'))
    multiplayerEmpty.addPlayer(player('multi-b', 'multiplayer-empty', 'Bob'))
    multiplayerEmpty.startRound('multi-a', 'multi-empty-round')
    multiplayerEmpty.eliminatePlayer('multi-a')
    multiplayerEmpty.eliminatePlayer('multi-b')
    multiplayerEmpty.finishRound('no_active_players', null)
    expect(multiplayerEmpty.phase).toBe('over')
    expectDomainError(() => new Game('  '), 'BAD_REQUEST')
  })

  it('accepts highest_score only for a multiplayer Score Rush round and a room member', () => {
    const game = new Game('score-rush')
    const host = player('host', 'score-rush', 'Host')
    const guest = player('guest', 'score-rush', 'Guest')
    game.addPlayer(host)
    game.addPlayer(guest)
    expect(game.setMode('host', 'score_rush')).toBe('score_rush')
    game.startRound('host', 'score-rush-1')
    expectDomainError(() => game.finishRound('highest_score', 'host'), 'BAD_REQUEST')
    expect(game.phase).toBe('running')
    game.eliminatePlayer('guest')
    expectDomainError(() => game.finishRound('highest_score', null), 'BAD_REQUEST')
    game.finishRound('highest_score', 'host')
    expect(game.winner).toEqual({ playerId: 'host', playerName: 'Host' })

    const toppedOutWinner = new Game('score-rush-top-out')
    toppedOutWinner.addPlayer(player('out-host', 'score-rush-top-out'))
    toppedOutWinner.addPlayer(player('out-guest', 'score-rush-top-out', 'Guest'))
    toppedOutWinner.setMode('out-host', 'score_rush')
    toppedOutWinner.startRound('out-host', 'score-rush-top-out-1')
    toppedOutWinner.eliminatePlayer('out-host')
    toppedOutWinner.eliminatePlayer('out-guest')
    toppedOutWinner.finishRound('highest_score', 'out-guest')
    expect(toppedOutWinner.winner).toEqual({ playerId: 'out-guest', playerName: 'Guest' })

    const invalid = new Game('classic')
    invalid.addPlayer(player('classic-host', 'classic'))
    invalid.addPlayer(player('classic-guest', 'classic', 'Guest'))
    invalid.startRound('classic-host', 'classic-1')
    expectDomainError(() => invalid.finishRound('highest_score', 'classic-host'), 'BAD_REQUEST')
    expect(invalid.phase).toBe('running')
    expect(invalid.winner).toBeNull()
    expectDomainError(() => invalid.finishRound('highest_score', 'unknown'), 'BAD_REQUEST')
    expect(invalid.phase).toBe('running')

    const solo = new Game('solo-score-rush')
    solo.addPlayer(player('solo-host', 'solo-score-rush'))
    solo.setMode('solo-host', 'score_rush')
    solo.startRound('solo-host', 'solo-score-rush-1')
    expectDomainError(() => solo.finishRound('highest_score', 'solo-host'), 'BAD_REQUEST')
    expect(solo.phase).toBe('running')
  })

  it('does not classify a multiplayer round as solo after a disconnect', () => {
    const game = new Game('duo')
    game.addPlayer(player('alice', 'duo'))
    game.addPlayer(player('bob', 'duo', 'Bob'))
    game.startRound('alice', 'duo-1')
    game.removePlayer('alice')
    game.eliminatePlayer('bob')
    expectDomainError(() => game.finishRound('solo_top_out', null), 'BAD_REQUEST')
    game.finishRound('no_active_players', null)
    expect(game.phase).toBe('over')
  })

  it('locks membership while running and resets round state on restart', () => {
    const game = new Game('red')
    const host = player('host')
    const guest = player('guest')
    game.addPlayer(host)
    game.addPlayer(guest)
    game.startRound('host', 'round-1')
    expectDomainError(() => game.addPlayer(player('late')), 'ROOM_LOCKED')
    game.appendPiece(pieceDescriptor())
    game.eliminatePlayer('guest')
    game.finishRound('last_player', 'host')
    const late = player('late')
    game.addPlayer(late)
    game.restartRound('host', 'round-2')
    expect(game.phase).toBe('running')
    expect(game.roundId).toBe('round-2')
    expect(game.winner).toBeNull()
    expect(game.pieceSequence).toEqual([])
    expect(game.pieceCount).toBe(0)
    expect(game.players.every((member) => member.active)).toBe(true)
    expect(game.host).toBe(host)
  })

  it('stores a contiguous, round-scoped piece sequence without exposing its array', () => {
    const game = new Game('red')
    game.addPlayer(player('host'))
    game.startRound('host', 'round-1')
    const piece = game.appendPiece(pieceDescriptor())
    expect(game.pieceCount).toBe(1)
    expect(game.pieceAt(0)).toBe(piece)
    expect(game.pieceAt(1)).toBeNull()
    expectDomainError(() => game.pieceAt(-1), 'BAD_REQUEST')
    expectDomainError(() => game.appendPiece(pieceDescriptor({ roundId: 'old-round', index: 1 })), 'ROUND_MISMATCH')
    expectDomainError(() => game.appendPiece(pieceDescriptor({ index: 2 })), 'BAD_REQUEST')
    game.pieceSequence.pop()
    expect(game.pieceSequence).toHaveLength(1)
    expect(game.pieceCount).toBe(1)
    game.eliminatePlayer('host')
    game.finishRound('solo_top_out', null)
  })
})
