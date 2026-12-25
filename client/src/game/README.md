# Game loop

Runs a round on top of the store. The reducers in `src/store` enforce the rules; this folder only decides when to dispatch.

## Files

- `constants.ts`: `TICK_INTERVAL_MS` (500 ms, one row per tick), `TICK_INTERVALS_BY_LEVEL` (500 ms in `classic`, 250 ms in `increased_gravity`, 800 down to 100 ms by level in `score_rush`, protocol sections 9.4 and 9.5; a grounded piece locks on the next tick, so it also locks sooner), `REFILL_THRESHOLD` (4) and `PIECE_BATCH_SIZE` (8). The subject sets no speed; the values are our choices.
- `keys.ts`: `bindingForKey(key)` returns the action for a game key and whether holding it repeats.
- `level.ts`: pure functions from the round's accepted lines to the level, the lines left to the next one, and the tick interval of a mode. A new interval never delays the fall already on its way.
- `pieceSource.ts`: the `PieceSource` type, `(PieceRequestPayload) => Promise<PieceRequestData>`, and `createLocalPieceSource(random)`, an offline stand-in for `piece:request`. The same round and index always give the same piece. It rejects `count` outside 1–16 and negative or fractional `fromIndex`.
- `controller.ts`: `createGameController(store, source, onError)` with `start`, `step`, `handleKey` and `stop`.
- `useGameLoop.ts`: the React hook that runs a controller while the round is active.
- `localRound.ts`: `nextLocalRoundId`, round ids for offline play.
- `roomCommands.ts`: `RoomCommands` (`start`, `restart`, `setMode`), `RoomConnection` (`commands`, `pieceSource`, `join`, `dispose`) and `ConnectRoom`, the factory `RoomScreen` calls with the store and route. The server-backed `ConnectRoom` is `createSocketRoom` in `src/net/`.
- `playReports.ts`: `playReports(before, after)`, a pure function that says what the server must hear about one change of the board: a spectrum after a lock or a penalty insertion, a 1–4 line clear, each successful soft-drop cell, and a first top-out.
- `offlineRoom.ts`: `createOfflineRoom(pieceSource)` returns a `ConnectRoom` that plays the server's part for one solo player, for tests and the UI without a server. Creating it changes nothing; `join()` joins as host in `waiting`, `start` and `restart` begin a new local round, and a top-out ends the round with `solo_top_out` and no winner, as the server would. `dispose()` stops watching for top-out, and joining again replaces the old watcher.

## Behavior

| State or input                              | Result                                                                                                                                                               |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No round, top-out or game over              | No timer, no key listener, no piece request                                                                                                                          |
| Round starts                                | Request pieces from index 0; spawn as soon as they arrive                                                                                                            |
| Each tick with a piece                      | One row down. A piece that cannot fall is grounded; a grounded one locks on the next tick                                                                            |
| Each tick without a piece                   | Spawn from the buffer, if any                                                                                                                                        |
| After any lock (tick, soft or hard drop)    | Spawn the next piece at once                                                                                                                                         |
| Left / Right                                | Move, if free. Repeats while held                                                                                                                                    |
| Up                                          | Rotate clockwise, if free. Ignored while held                                                                                                                        |
| Down                                        | One extra tick (soft drop); can lock a grounded piece. Repeats while held                                                                                            |
| Space                                       | Hard drop and lock. Ignored while held                                                                                                                               |
| P, solo round                               | Pause or resume. The clock stops and then finishes the interrupted tick, so pausing cannot hold a piece in the air. Ignored while held. Ctrl+P and Cmd+P still print |
| P, round with other players                 | Nothing                                                                                                                                                              |
| Any other game key while paused             | Not handled, default not prevented                                                                                                                                   |
| Game key while active                       | Default prevented (no page scroll)                                                                                                                                   |
| Any key while inactive, or another key      | Not handled, default not prevented                                                                                                                                   |
| Buffer below `REFILL_THRESHOLD`             | Request `PIECE_BATCH_SIZE` from `nextRequestIndex`; one request at a time                                                                                            |
| Request fails                               | `onError` (default: `console.error`); no more requests this round, since a read by index that was refused once is refused again. The next round asks again           |
| Reply after unmount, top-out or a new round | Dropped                                                                                                                                                              |
| Game over for another round                 | Ignored; the loop keeps running                                                                                                                                      |

`main.tsx` passes `createSocketRoom(openGameSocket)`: pieces come from the server's `piece:request`. The batch of 8 and the refill below 4 buffered pieces are kept from Step 4. The protocol only suggests 5 and 2; the larger margin keeps a hard-dropping player from waiting on a round trip, and both stay within the 1–16 limit.
