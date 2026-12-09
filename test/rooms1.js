import chai from 'chai'
import io from 'socket.io-client'
import params from '../params'
import * as server from '../src/server/index'
import { RoomRegistry } from '../src/server/room-registry'

const expect = chai.expect

const expectDomainError = (operation, code) => {
  let thrown
  try {
    operation()
  }
  catch (error) {
    thrown = error
  }
  expect(thrown).to.be.instanceof(Error)
  expect(thrown.code).to.equal(code)
}

const registryJoin = (registry, room, playerName, socketId) => registry.join({
  room,
  playerId: socketId,
  playerName,
  socketId,
})

describe('room registry', () => {
  it('keeps concurrent rooms isolated and allows matching display names', () => {
    const rooms = new RoomRegistry()
    const redAlice = registryJoin(rooms, 'red', 'Alice', 'red-socket-1')
    const redBob = registryJoin(rooms, 'red', 'Bob', 'red-socket-2')
    const blueAlice = registryJoin(rooms, 'blue', 'Alice', 'blue-socket-1')

    expect(redAlice.hostChanged).to.equal(true)
    expect(redBob.hostChanged).to.equal(false)
    expect(blueAlice.hostChanged).to.equal(true)
    expect(redAlice.game).not.to.equal(blueAlice.game)
    expect(redAlice.game.host).to.equal(redAlice.player)
    expect(redBob.game.host).to.equal(redAlice.player)
    expect(blueAlice.game.host).to.equal(blueAlice.player)
    expect(redAlice.game.players.map(player => player.playerName)).to.deep.equal(['Alice', 'Bob'])
    expect(blueAlice.game.players.map(player => player.playerName)).to.deep.equal(['Alice'])
    expect(rooms.size).to.equal(2)
    expectDomainError(() => registryJoin(rooms, 'green', 'Other', 'red-socket-1'), 'ALREADY_JOINED')
  })

  it('locks running rooms, enforces current-host authority, admits in over, and deletes empty rooms', () => {
    const rooms = new RoomRegistry()
    const alice = registryJoin(rooms, 'red', 'Alice', 'socket-alice')
    const bob = registryJoin(rooms, 'red', 'Bob', 'socket-bob')

    expect(rooms.assertHost('socket-alice').player).to.equal(alice.player)
    expectDomainError(() => rooms.assertHost('socket-bob'), 'HOST_ONLY')

    alice.game.startRound('round-1')
    expectDomainError(() => registryJoin(rooms, 'red', 'Charlie', 'socket-charlie'), 'ROOM_LOCKED')
    alice.game.eliminatePlayer(bob.player.playerId)
    alice.game.finishRound(alice.player.playerId, 'last_player')

    const charlie = registryJoin(rooms, 'red', 'Charlie', 'socket-charlie')
    expect(charlie.game.phase).to.equal('over')
    expect(charlie.game.players).to.have.length(3)

    expect(rooms.leave('socket-alice').hostChanged).to.equal(true)
    expect(rooms.get('red').host).to.equal(bob.player)
    expect(rooms.leave('socket-bob').hostChanged).to.equal(true)
    expect(rooms.get('red').host).to.equal(charlie.player)
    expect(rooms.leave('socket-charlie').roomDeleted).to.equal(true)
    expect(rooms.get('red')).to.equal(null)
    expect(rooms.size).to.equal(0)
  })

  it('removes a disconnected running player and migrates host in join order', () => {
    const rooms = new RoomRegistry()
    const alice = registryJoin(rooms, 'red', 'Alice', 'socket-alice')
    const bob = registryJoin(rooms, 'red', 'Bob', 'socket-bob')
    const charlie = registryJoin(rooms, 'red', 'Charlie', 'socket-charlie')
    alice.game.startRound('round-1')

    const result = rooms.disconnect('socket-alice')
    expect(result.player).to.equal(alice.player)
    expect(result.player.connected).to.equal(false)
    expect(result.player.active).to.equal(false)
    expect(result.hostChanged).to.equal(true)
    expect(result.game.host).to.equal(bob.player)
    expect(result.game.activePlayers).to.deep.equal([bob.player, charlie.player])
    expect(rooms.disconnect('socket-alice')).to.equal(null)
  })
})

describe('room Socket.IO events', function() {
  let tetrisServer
  const clients = []

  const connectClient = () => new Promise((resolve, reject) => {
    const client = io(params.server.url, { forceNew: true, reconnection: false })
    clients.push(client)
    client.once('connect', () => resolve(client))
    client.once('connect_error', reject)
  })

  const emitWithAck = (client, eventName, payload) => new Promise(resolve => {
    client.emit(eventName, payload, resolve)
  })

  const receive = (client, eventName) => new Promise(resolve => {
    client.once(eventName, resolve)
  })

  const pause = duration => new Promise(resolve => setTimeout(resolve, duration))

  before(done => {
    const roomRegistry = new RoomRegistry()
    const runningRoom = registryJoin(roomRegistry, 'locked-room', 'Existing', 'seed-socket')
    runningRoom.game.startRound('round-locked')
    server.create(params.server, roomRegistry).then(runningServer => {
      tetrisServer = runningServer
      done()
    }, done)
  })

  after(done => {
    clients.forEach(client => client.disconnect())
    tetrisServer.stop(done)
  })

  it('rejects a transport join to a running room with ROOM_LOCKED', () => connectClient().then(client =>
    emitWithAck(client, 'room:join', {
      requestId: 'join-locked-room',
      room: 'locked-room',
      playerName: 'Late',
    }).then(response => {
      expect(response.ok).to.equal(false)
      expect(response.error.code).to.equal('ROOM_LOCKED')
    })
  ))

  it('acknowledges joins and keeps membership/host notifications inside their room', () => Promise.all([
    connectClient(), connectClient(), connectClient(), connectClient(),
  ]).then(([alice, bob, blueAlice, blueBob]) => {
    const aliceHostChange = receive(alice, 'room:hostChanged')
    let aliceJoin
    let bobJoin
    let blueAliceJoin
    let blueBobJoin
    const bobPayload = { requestId: 'join-red-bob', room: 'red', playerName: 'Bob' }

    return emitWithAck(alice, 'room:join', {
      requestId: 'join-red-alice', room: 'red', playerName: 'Alice',
    }).then(response => {
      aliceJoin = response
      expect(aliceJoin.ok).to.equal(true)
      expect(aliceJoin.data.player).to.include({ playerName: 'Alice', host: true, active: true })
      return aliceHostChange
    }).then(hostChange => {
      expect(hostChange).to.deep.equal({
        playerId: aliceJoin.data.player.playerId,
        playerName: 'Alice',
      })

      const alicePlayerJoined = receive(alice, 'room:playerJoined')
      return emitWithAck(bob, 'room:join', bobPayload).then(response => {
        bobJoin = response
        expect(bobJoin.ok).to.equal(true)
        expect(bobJoin.data.players).to.have.length(2)
        return alicePlayerJoined
      })
    }).then(joined => {
      expect(joined).to.deep.equal({
        player: {
          playerId: bobJoin.data.player.playerId,
          playerName: 'Bob',
          host: false,
          active: true,
        },
      })

      const redJoinNotifications = []
      const redHostNotifications = []
      alice.on('room:playerJoined', event => redJoinNotifications.push(event))
      bob.on('room:playerJoined', event => redJoinNotifications.push(event))
      alice.on('room:hostChanged', event => redHostNotifications.push(event))
      bob.on('room:hostChanged', event => redHostNotifications.push(event))

      return emitWithAck(bob, 'room:join', bobPayload).then(replayedJoin => {
        expect(replayedJoin).to.deep.equal(bobJoin)
        return emitWithAck(bob, 'room:join', {
          requestId: 'join-red-bob', room: 'blue', playerName: 'Bob',
        })
      }).then(reusedId => {
        expect(reusedId.ok).to.equal(false)
        expect(reusedId.error.code).to.equal('REQUEST_ID_REUSED')
        return { redJoinNotifications, redHostNotifications }
      })
    }).then(({ redJoinNotifications, redHostNotifications }) => {
      const blueHostChange = receive(blueAlice, 'room:hostChanged')
      return emitWithAck(blueAlice, 'room:join', {
        requestId: 'join-blue-alice', room: 'blue', playerName: 'Alice',
      }).then(response => {
        blueAliceJoin = response
        expect(blueAliceJoin.ok).to.equal(true)
        return blueHostChange
      }).then(hostChange => {
        expect(hostChange).to.deep.equal({
          playerId: blueAliceJoin.data.player.playerId,
          playerName: 'Alice',
        })

        const bluePlayerJoined = receive(blueAlice, 'room:playerJoined')
        return emitWithAck(blueBob, 'room:join', {
          requestId: 'join-blue-bob', room: 'blue', playerName: 'Bob',
        }).then(response => {
          blueBobJoin = response
          expect(blueBobJoin.ok).to.equal(true)
          return bluePlayerJoined
        })
      }).then(joined => {
        expect(joined.player.playerId).to.equal(blueBobJoin.data.player.playerId)
        return pause(25)
      }).then(() => {
        expect(redJoinNotifications).to.have.length(0)
        expect(redHostNotifications).to.have.length(0)
        return emitWithAck(bob, 'room:join', {
          requestId: 'join-red-bob-again', room: 'blue', playerName: 'Bob',
        })
      }).then(secondRoomJoin => {
        expect(secondRoomJoin.ok).to.equal(false)
        expect(secondRoomJoin.error.code).to.equal('ALREADY_JOINED')
      })
    })
  }))

  it('notifies non-host leave without changing host and migrates to the earliest survivor', () => Promise.all([
    connectClient(), connectClient(), connectClient(), connectClient(),
  ]).then(([alice, bob, charlie, dave]) => {
    let joinAlice
    let joinCharlie

    return emitWithAck(alice, 'room:join', {
      requestId: 'join-lobby-alice', room: 'lobby', playerName: 'Alice',
    }).then(response => {
      joinAlice = response
      return emitWithAck(bob, 'room:join', { requestId: 'join-lobby-bob', room: 'lobby', playerName: 'Bob' })
    }).then(() => emitWithAck(charlie, 'room:join', {
      requestId: 'join-lobby-charlie', room: 'lobby', playerName: 'Charlie',
    })).then(response => {
      joinCharlie = response
      return emitWithAck(dave, 'room:join', { requestId: 'join-lobby-dave', room: 'lobby', playerName: 'Dave' })
    }).then(() => {
      const hostEventsOnAlice = []
      alice.on('room:hostChanged', event => hostEventsOnAlice.push(event))
      const bobLeft = receive(alice, 'room:playerLeft')
      return emitWithAck(bob, 'room:leave', { requestId: 'leave-lobby-bob' }).then(response => {
        expect(response).to.deep.equal({ ok: true, data: { room: 'lobby' } })
        return bobLeft
      }).then(event => {
        expect(event).to.deep.equal({ playerId: bob.id, playerName: 'Bob', reason: 'leave' })
        return pause(25).then(() => hostEventsOnAlice)
      })
    }).then(hostEventsOnAlice => {
      expect(hostEventsOnAlice).to.have.length(0)
      const events = Promise.all([
        receive(charlie, 'room:playerLeft'),
        receive(charlie, 'room:hostChanged'),
        receive(dave, 'room:hostChanged'),
      ])
      return emitWithAck(alice, 'room:leave', { requestId: 'leave-lobby-alice' }).then(response => {
        expect(response).to.deep.equal({ ok: true, data: { room: 'lobby' } })
        return events
      })
    }).then(([playerLeft, charlieHostChange, daveHostChange]) => {
      expect(playerLeft).to.deep.equal({
        playerId: joinAlice.data.player.playerId,
        playerName: 'Alice',
        reason: 'leave',
      })
      const expectedHostChange = {
        playerId: joinCharlie.data.player.playerId,
        playerName: 'Charlie',
      }
      expect(charlieHostChange).to.deep.equal(expectedHostChange)
      expect(daveHostChange).to.deep.equal(expectedHostChange)

      const charlieSeesDaveLeave = receive(charlie, 'room:playerLeft')
      return emitWithAck(dave, 'room:leave', { requestId: 'leave-lobby-dave' }).then(response => {
        expect(response.ok).to.equal(true)
        return charlieSeesDaveLeave
      })
    }).then(event => {
      expect(event).to.deep.equal({ playerId: dave.id, playerName: 'Dave', reason: 'leave' })
    })
  }))

  it('broadcasts disconnect removal and host migration to remaining room members', () => Promise.all([
    connectClient(), connectClient(),
  ]).then(([alice, bob]) => emitWithAck(alice, 'room:join', {
    requestId: 'join-disconnect-alice', room: 'disconnect-room', playerName: 'Alice',
  }).then(() => emitWithAck(bob, 'room:join', {
    requestId: 'join-disconnect-bob', room: 'disconnect-room', playerName: 'Bob',
  })).then(bobJoin => {
    const aliceId = alice.id
    const events = Promise.all([
      receive(bob, 'room:playerLeft'),
      receive(bob, 'room:hostChanged'),
    ])
    alice.disconnect()
    return events.then(([playerLeft, hostChanged]) => {
      expect(playerLeft).to.deep.equal({
        playerId: aliceId,
        playerName: 'Alice',
        reason: 'disconnect',
      })
      expect(hostChanged).to.deep.equal({
        playerId: bobJoin.data.player.playerId,
        playerName: 'Bob',
      })
    })
  })))
})
