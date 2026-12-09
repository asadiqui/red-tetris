import chai from 'chai'
import { Game, Piece, Player } from '../src/server/domain'

const expect = chai.expect

const player = (playerId, playerName, socketId) => new Player({ playerId, playerName, socketId })

const expectDomainError = (operation, code) => {
  let thrown
  try {
    operation()
  } catch (error) {
    thrown = error
  }
  expect(thrown).to.be.instanceof(Error)
  expect(thrown.code).to.equal(code)
}

describe('server domain classes', () => {
  describe('Player', () => {
    it('creates a prototype-backed player with normalized identity and room state', () => {
      const alice = player('player-1', ' Alice ', 'socket-1')

      expect(alice).to.be.instanceof(Player)
      expect(typeof Player.prototype._attachToRoom).to.equal('function')
      expect(alice.playerId).to.equal('player-1')
      expect(alice.playerName).to.equal('Alice')
      expect(alice.room).to.equal(null)
      expect(alice.connected).to.equal(true)
      expect(alice.active).to.equal(true)
      expect(alice.host).to.equal(false)
      expect(alice.spectrum).to.equal(null)
      expect(alice.spectrumSequence).to.equal(0)
    })

    it('rejects empty IDs, empty names, control characters, and names over 64 characters', () => {
      expectDomainError(() => player('', 'Alice', 'socket-1'), 'BAD_REQUEST')
      expectDomainError(() => player('player-1', '   ', 'socket-1'), 'BAD_REQUEST')
      expectDomainError(() => player('player-1', 'Alice', ''), 'BAD_REQUEST')
      expectDomainError(() => player('player-1', 'Al\nice', 'socket-1'), 'BAD_REQUEST')
      expectDomainError(() => player('player-1', 'Al\u0085ice', 'socket-1'), 'BAD_REQUEST')
      expectDomainError(() => player('player-1', 'A'.repeat(65), 'socket-1'), 'BAD_REQUEST')
    })
  })

  describe('Piece', () => {
    it('preserves the frozen protocol spawn descriptor and serializes JSON data', () => {
      const piece = new Piece({ roundId: 'round-1', index: 0, type: 'O' })

      expect(piece).to.be.instanceof(Piece)
      expect(typeof Piece.prototype.toJSON).to.equal('function')
      expect(piece.toJSON()).to.deep.equal({
        roundId: 'round-1',
        index: 0,
        type: 'O',
        origin: { x: 3, y: 0 },
        rotation: 0,
      })
      expect(Object.isFrozen(piece)).to.equal(true)
      expect(Object.isFrozen(piece.origin)).to.equal(true)
      expect(Piece.types).to.deep.equal(['I', 'J', 'L', 'O', 'S', 'T', 'Z'])
    })

    it('rejects invalid types, indices, identifiers, and spawn transforms', () => {
      expectDomainError(() => new Piece({ roundId: 'round-1', index: 0, type: 'X' }), 'BAD_REQUEST')
      expectDomainError(() => new Piece({ roundId: 'round-1', index: -1, type: 'O' }), 'BAD_REQUEST')
      expectDomainError(() => new Piece({ roundId: '', index: 0, type: 'O' }), 'BAD_REQUEST')
      expectDomainError(() => new Piece({ roundId: 'round-1', index: 0, type: 'O', origin: { x: 4, y: 0 } }), 'BAD_REQUEST')
      expectDomainError(() => new Piece({ roundId: 'round-1', index: 0, type: 'O', rotation: 1 }), 'BAD_REQUEST')
    })
  })

  describe('Game', () => {
    it('keeps room, host, lifecycle, and sequence state isolated per instance', () => {
      const red = new Game('red')
      const blue = new Game('blue')
      const alice = player('player-1', 'Alice', 'socket-1')
      const bob = player('player-2', 'Bob', 'socket-2')

      expect(red).to.be.instanceof(Game)
      expect(typeof Game.prototype.startRound).to.equal('function')
      red.addPlayer(alice)
      blue.addPlayer(bob)
      red.startRound('red-round')
      red.appendPiece(new Piece({ roundId: 'red-round', index: 0, type: 'T' }))

      expect(red.room).to.equal('red')
      expect(blue.room).to.equal('blue')
      expect(red.phase).to.equal(Game.phases.RUNNING)
      expect(blue.phase).to.equal(Game.phases.WAITING)
      expect(red.host).to.equal(alice)
      expect(blue.host).to.equal(bob)
      expect(red.pieces).to.have.length(1)
      expect(blue.pieces).to.have.length(0)
      expect(red.roundId).to.equal('red-round')
      expect(blue.roundId).to.equal(null)
    })

    it('assigns the first member as host and rejects repeated or cross-room membership', () => {
      const red = new Game('red')
      const alice = player('player-1', 'Alice', 'socket-1')
      const bob = player('player-2', 'Bob', 'socket-2')

      red.addPlayer(alice)
      red.addPlayer(bob)

      expect(red.players).to.deep.equal([alice, bob])
      expect(red.host).to.equal(alice)
      expect(alice.host).to.equal(true)
      expect(bob.host).to.equal(false)
      expectDomainError(() => red.addPlayer(alice), 'ALREADY_JOINED')
      expectDomainError(() => red.addPlayer(player('player-3', 'Other', 'socket-2')), 'ALREADY_JOINED')
      expectDomainError(() => new Game('blue').addPlayer(alice), 'ALREADY_JOINED')
      expectDomainError(() => red.addPlayer({ playerId: 'player-3' }), 'BAD_REQUEST')
    })

    it('returns a defensive member list and migrates host by join order', () => {
      const game = new Game('red')
      const alice = player('player-1', 'Alice', 'socket-1')
      const bob = player('player-2', 'Bob', 'socket-2')
      const charlie = player('player-3', 'Charlie', 'socket-3')

      game.addPlayer(alice)
      game.addPlayer(bob)
      game.addPlayer(charlie)
      game.players.pop()
      game.startRound('round-host-migration')
      game.eliminatePlayer('player-2')

      expect(game.players).to.have.length(3)
      expect(game.removePlayer('player-1')).to.equal(alice)
      expect(alice.connected).to.equal(false)
      expect(alice.room).to.equal(null)
      expect(alice.host).to.equal(false)
      expect(bob.active).to.equal(false)
      expect(game.host).to.equal(bob)
      expect(bob.host).to.equal(true)
      expect(charlie.host).to.equal(false)
      expect(game.removePlayer('missing')).to.equal(null)
      expect(game.removePlayer('player-1')).to.equal(null)
      expect(game.removePlayer('player-2')).to.equal(bob)
      expect(game.host).to.equal(charlie)
      expect(game.removePlayer('player-3')).to.equal(charlie)
      expect(game.host).to.equal(null)
    })

    it('starts, finishes, and restarts a round while resetting round state', () => {
      const game = new Game('red')
      const alice = player('player-1', 'Alice', 'socket-1')
      const bob = player('player-2', 'Bob', 'socket-2')
      game.addPlayer(alice)
      game.addPlayer(bob)
      game.startRound('round-1')
      game.appendPiece(new Piece({ roundId: 'round-1', index: 0, type: 'I' }))
      expect(game.eliminatePlayer('player-2')).to.equal(bob)
      expect(game.eliminatePlayer('player-2')).to.equal(null)

      expectDomainError(() => game.addPlayer(player('player-3', 'Charlie', 'socket-3')), 'ROOM_LOCKED')
      expectDomainError(() => game.startRound('round-duplicate'), 'GAME_ALREADY_RUNNING')
      expectDomainError(() => game.restartRound('round-duplicate'), 'GAME_NOT_OVER')
      expectDomainError(() => game.finishRound('player-2', 'last_player'), 'BAD_REQUEST')

      expect(game.finishRound('player-1', 'last_player')).to.equal(alice)
      expect(game.phase).to.equal(Game.phases.OVER)
      expect(game.winner).to.equal(alice)
      expect(game.winnerReason).to.equal('last_player')
      expectDomainError(() => game.startRound('round-2'), 'GAME_ALREADY_RUNNING')

      game.restartRound('round-2')
      expect(game.phase).to.equal(Game.phases.RUNNING)
      expect(game.roundId).to.equal('round-2')
      expect(game.winner).to.equal(null)
      expect(game.winnerReason).to.equal(null)
      expect(game.pieces).to.have.length(0)
      expect(alice.active).to.equal(true)
      expect(alice.spectrum).to.equal(null)
      expect(alice.spectrumSequence).to.equal(0)
      expect(bob.active).to.equal(true)
      expect(bob.connected).to.equal(true)
    })

    it('allows a solo round and a no-winner finish', () => {
      const game = new Game('solo')
      const alice = player('player-1', 'Alice', 'socket-1')
      game.addPlayer(alice)
      game.startRound('solo-round')
      expect(game.eliminatePlayer('player-1')).to.equal(alice)
      expect(game.finishRound(null, 'solo_top_out')).to.equal(null)
      expect(game.winnerReason).to.equal('solo_top_out')
      expectDomainError(() => game.restartRound('solo-round'), 'BAD_REQUEST')
    })

    it('validates room, lifecycle transitions, game-over reason, and piece sequence indices', () => {
      const game = new Game('red')
      expectDomainError(() => new Game('  '), 'BAD_REQUEST')
      expectDomainError(() => game.startRound('round-empty'), 'BAD_REQUEST')
      game.addPlayer(player('player-1', 'Alice', 'socket-1'))
      game.startRound('round-1')

      expectDomainError(() => game.appendPiece({ roundId: 'round-1', index: 0, type: 'O' }), 'BAD_REQUEST')
      expectDomainError(() => game.eliminatePlayer('missing'), 'NOT_IN_ROOM')
      expectDomainError(() => game.appendPiece(new Piece({ roundId: 'round-2', index: 0, type: 'O' })), 'ROUND_MISMATCH')
      expectDomainError(() => game.appendPiece(new Piece({ roundId: 'round-1', index: 1, type: 'O' })), 'PIECE_INDEX_MISMATCH')
      game.appendPiece(new Piece({ roundId: 'round-1', index: 0, type: 'O' }))
      expectDomainError(() => game.appendPiece(new Piece({ roundId: 'round-1', index: 0, type: 'I' })), 'PIECE_INDEX_MISMATCH')
      expectDomainError(() => game.finishRound(null, 'last_player'), 'BAD_REQUEST')
      expectDomainError(() => game.finishRound(null, 'unknown'), 'BAD_REQUEST')
      expectDomainError(() => game.finishRound(null, 'no_active_players'), 'BAD_REQUEST')
      game.eliminatePlayer('player-1')
      game.finishRound(null, 'no_active_players')
      expectDomainError(() => game.appendPiece(new Piece({ roundId: 'round-1', index: 1, type: 'I' })), 'GAME_NOT_RUNNING')
      expectDomainError(() => game.eliminatePlayer('player-1'), 'GAME_NOT_RUNNING')
    })
  })
})
