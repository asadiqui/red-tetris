# Socket layer

Connects a room screen to the game server over Socket.IO, following `docs/protocol.md`. Every event name and payload type comes from `@red-tetris/shared`.

## Files

- `openSocket.ts`: `openGameSocket()` opens a Socket.IO connection to the page's own origin. The Vite dev server forwards `/socket.io` to the game server. Automatic reconnection is off: the protocol has no rejoin (section 4), and a new connection would not be in the room.
- `commands.ts`: `createCommandSender(socket)` with `send(name, body)` and `close()`. `send` adds a `requestId` to every command except `piece:request` and resolves with the acknowledgement. Request IDs are `<command>-<n>`, with `n` counting from 1 per connection, so they are unique within the connection (section 2). `close()` rejects every command still waiting with `ConnectionClosedError`, and later sends reject at once.
- `errors.ts`: `ConnectionClosedError`, and `CommandFailedError`, which carries the server's `{ code, message }`.
- `socketRoom.ts`: `createSocketRoom(openSocket)`, a `ConnectRoom` (see `src/game/roomCommands.ts`) backed by a socket.

## Behavior

| State or input                                                                  | Result                                                                                                                                                                 |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `join()`                                                                        | Close any previous socket, open a new one, then send `room:join { room, playerName }`. Phase `joining`.                                                                |
| `room:join` succeeds                                                            | `joinSucceeded(data)`: phase from the server (`waiting` or `over`)                                                                                                     |
| `room:join` fails with `ROOM_LOCKED`                                            | Phase `locked`: the "game in progress" screen                                                                                                                          |
| `room:join` fails with another code                                             | Phase `error` with the server's message                                                                                                                                |
| Host presses Start / Restart                                                    | Send `game:start` / `game:restart`. Only the host sees the buttons.                                                                                                    |
| Start / Restart fails                                                           | `errorReported`: the message is shown on the screen                                                                                                                    |
| Start / Restart succeeds                                                        | Nothing: the round starts from the `game:started` / `game:restarted` notification, which the server also sends to the host. Applying both would reset the board twice. |
| `game:started`, `game:restarted`                                                | `roundStarted`: new board, empty buffer and penalty queue, spectrum sequence back to 0, every opponent spectrum ten zeros, error cleared                               |
| `room:playerJoined`, `room:playerLeft`, `room:hostChanged`                      | Membership and host flags                                                                                                                                              |
| `spectrum:updated`, `player:eliminated`                                         | Update that player, current round only                                                                                                                                 |
| `penalty:received`                                                              | Added to the queue; inserted at the next spawn. Ignored for another round, after this player's top-out, or after `game:over`.                                          |
| `game:over`                                                                     | Loop and input stop for every player, the winner included; game-over screen                                                                                            |
| The game loop needs pieces                                                      | `piece:request { roundId, fromIndex, count }` with no `requestId`. When and how many: `src/game/README.md`.                                                            |
| `piece:request` fails                                                           | The piece source rejects with `CommandFailedError`; the loop logs it and asks again on the next tick                                                                   |
| A piece locks                                                                   | `spectrum:update` with the next sequence (1 for the first of a round) and the locked board's heights                                                                   |
| The lock cleared 1–4 lines                                                      | Also `game:linesCleared { roundId, eventId, count }`, after the spectrum                                                                                               |
| Penalty rows are inserted at a spawn                                            | `spectrum:update`                                                                                                                                                      |
| The next piece cannot spawn (or rows overflow)                                  | `player:topOut { roundId, eventId }`, once per round, after any spectrum for the inserted rows                                                                         |
| A report fails with `GAME_NOT_RUNNING`, `ROUND_MISMATCH` or `PLAYER_NOT_ACTIVE` | Ignored: the round ended or this player was eliminated while the report was on its way                                                                                 |
| A report fails with any other code                                              | `errorReported`                                                                                                                                                        |
| The server closes the socket, or it cannot connect                              | Phase `disconnected`: a "connection lost" screen. No automatic rejoin. Commands still waiting reject with `ConnectionClosedError`, which is ignored.                   |
| `dispose()` (screen unmounts, address changes)                                  | Stop reporting, reject waiting commands, disconnect. Events from that socket are ignored afterwards, and its disconnect does not show "connection lost".               |
| `join()` again after `dispose()` (React StrictMode)                             | A fresh socket and a fresh join; the old socket's late acknowledgements are dropped                                                                                    |

Event IDs are `clear-<n>` and `topout-<n>`, counting from 1 per room connection, so they never repeat within a round (section 5.5).
