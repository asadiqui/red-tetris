# Game loop

Runs a round on top of the store. The reducers in `src/store` enforce the rules; this folder only decides when to dispatch.

## Files

- `constants.ts`: `TICK_INTERVAL_MS` (500 ms, one row per tick), `REFILL_THRESHOLD` (4) and `PIECE_BATCH_SIZE` (8). The subject sets no speed; these are our choices.
- `keys.ts`: `bindingForKey(key)` returns the action for a game key and whether holding it repeats.
- `pieceSource.ts`: the `PieceSource` type, `(PieceRequestPayload) => Promise<PieceRequestData>`, and `createLocalPieceSource(random)`, an offline stand-in for `piece:request`. The same round and index always give the same piece. It rejects `count` outside 1–16 and negative or fractional `fromIndex`.
- `controller.ts`: `createGameController(store, source, onError)` with `start`, `step`, `handleKey` and `stop`.
- `useGameLoop.ts`: the React hook that runs a controller while the round is active.
- `localRound.ts`: `nextLocalRoundId`, round ids for offline play.

## Behavior

| State or input                              | Result                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| No round, top-out or game over              | No timer, no key listener, no piece request                                               |
| Round starts                                | Request pieces from index 0; spawn as soon as they arrive                                 |
| Each tick with a piece                      | One row down. A piece that cannot fall is grounded; a grounded one locks on the next tick |
| Each tick without a piece                   | Spawn from the buffer, if any                                                             |
| After any lock (tick, soft or hard drop)    | Spawn the next piece at once                                                              |
| Left / Right                                | Move, if free. Repeats while held                                                         |
| Up                                          | Rotate clockwise, if free. Ignored while held                                             |
| Down                                        | One extra tick (soft drop); can lock a grounded piece. Repeats while held                 |
| Space                                       | Hard drop and lock. Ignored while held                                                    |
| Game key while active                       | Default prevented (no page scroll)                                                        |
| Any key while inactive, or another key      | Not handled, default not prevented                                                        |
| Buffer below `REFILL_THRESHOLD`             | Request `PIECE_BATCH_SIZE` from `nextRequestIndex`; one request at a time                 |
| Request fails                               | `onError` (default: `console.error`); retried on the next tick                            |
| Reply after unmount, top-out or a new round | Dropped                                                                                   |
| Game over for another round                 | Ignored; the loop keeps running                                                           |

`main.tsx` passes the local piece source for offline solo play. Step 7 replaces it with the server's `piece:request`.
