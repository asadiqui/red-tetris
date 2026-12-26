# Store

Redux Toolkit store with three slices. `makeStore()` in `store.ts` builds it.

`persistSettings.ts` is the client's only browser storage. `createPersistedStore(storage)`, which `main.tsx` uses, starts the store from the settings saved in `localStorage` (`red-tetris.palette`, `red-tetris.volume` and `red-tetris.muted`) and saves each one again when it changes. A missing or invalid saved value means the default. If storage is blocked or a read or write fails, the game logs a warning and goes on with the settings in memory. Nothing about rooms, rounds or players is stored.

Redux Toolkit provides `configureStore`, typed actions (`createAction`) and the development checks for serializable, never-mutated state. The reducers are plain functions, not `createSlice` with Immer: each returns a new state, or the same state when an action does not apply, so they follow the same no-mutation rule as the engine and are tested on deep-frozen state. Reducers call only the pure engine. They have no timers, sockets or other I/O.

## State

### `session`: what the server says about the room

| Field                      | Meaning                                                                                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `connection`               | `disconnected`, `connecting` or `connected`                                                                                                                                   |
| `phase`                    | `idle`, `joining`, `waiting`, `running`, `over`, `locked` (join refused with `ROOM_LOCKED`), `error` or `disconnected`                                                        |
| `room`, `playerId`         | this client's room and server-assigned id                                                                                                                                     |
| `roundId`                  | the current round, or `null`                                                                                                                                                  |
| `mode`                     | the room's mode (bonus A4): `classic`, `increased_gravity` or `score_rush`. A missing or unknown mode at join is `classic`                                                    |
| `players`                  | every member in join order, this player included: `playerId`, `playerName`, `host`, `active`, `spectrum`, `score`. A spectrum not sent yet is ten zeros; a score starts at 0. |
| `winner`, `gameOverReason` | set by `game:over`, cleared at the next round                                                                                                                                 |
| `lastError`                | the last `{ code, message }` from a failed command                                                                                                                            |

### `play`: this player's board

| Field                        | Meaning                                                                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `roundId`                    | the round this board belongs to                                                                                                   |
| `board`, `piece`, `grounded` | the 10×20 board, the falling piece (or `null`) and the lock flag from the engine                                                  |
| `buffer`                     | received pieces not yet played, in index order                                                                                    |
| `nextRequestIndex`           | the first index not received yet: the next `fromIndex` for `piece:request`                                                        |
| `pendingPenalty`             | penalty rows waiting for the next spawn                                                                                           |
| `spectrumSequence`           | the last spectrum sequence published this round; 0 before the first                                                               |
| `lastCleared`                | lines cleared by the most recent lock; 0 again after the next spawn                                                               |
| `acceptedLines`              | lines of this round's clears that the server accepted; Score Rush levels come from it, so they match the server's                 |
| `lastHardDrop`               | the latest hard drop of the round: its `count` and `trail`, for the animation; `null` before the first                            |
| `lastLineClear`              | the latest lock that cleared lines: its `count` and `rows` (before they were removed), for the animation; `null` before the first |
| `toppedOut`                  | set once when this player tops out                                                                                                |
| `roundOver`                  | set by `game:over` for this round                                                                                                 |
| `solo`                       | the round started with one player                                                                                                 |
| `paused`                     | a solo round is paused; false again on game over or a new round                                                                   |

### `settings`: display preferences

| Field     | Meaning                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| `palette` | board and Next cell colours: `red` (default), `colorblind` (Okabe-Ito, bold symbols) or `vivid`. Chosen in Settings. |
| `volume`  | sound volume, a whole number from 0 to 100; 50 by default. Chosen in Settings.                                       |
| `muted`   | whether sound is off. Always true at volume 0.                                                                       |

## Actions

| Action                                                | Effect                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `connectionChanged(status)`                           | session: connection status                                                                                                                                                                                                                                              |
| `connectionLost()`                                    | session: connection `disconnected` and phase `disconnected`; there is no rejoin                                                                                                                                                                                         |
| `joinRequested({ room, playerName })`                 | session: phase `joining`                                                                                                                                                                                                                                                |
| `joinSucceeded(RoomJoinData)`                         | session: identity, phase, round and players from the join acknowledgement; winner and reason cleared, since the acknowledgement does not carry them. Play: back to the initial state, so no board from an earlier room carries over.                                    |
| `joinFailed(error)`                                   | session: phase `locked` for `ROOM_LOCKED`, otherwise `error`                                                                                                                                                                                                            |
| `playerJoined`, `playerLeft`, `hostChanged`           | session: membership and host flags                                                                                                                                                                                                                                      |
| `modeChanged(RoomModeData)`                           | session: the room's mode; `lastError` cleared. `joinSucceeded` and `roundStarted` also set it when their payload has one                                                                                                                                                |
| `roundStarted(GameRoundData)`                         | both, for `game:started` and `game:restarted`. Session: phase `running`, every spectrum reset to zeros and every score to 0, only listed players active, `lastError` cleared. Play: new board; buffer, request index, penalty queue, spectrum sequence and flags reset. |
| `spectrumUpdated`, `playerEliminated`, `scoreUpdated` | session: update one player in the current round                                                                                                                                                                                                                         |
| `gameOver(GameOverPayload)`                           | both: session phase `over` with winner and reason; play stops all input                                                                                                                                                                                                 |
| `errorReported(error)`                                | session: `lastError`                                                                                                                                                                                                                                                    |
| `piecesReceived({ pieces })`                          | play: appends the contiguous run starting at `nextRequestIndex` for this round; ignores duplicates, gaps and other rounds                                                                                                                                               |
| `spawnNext()`                                         | play: inserts queued penalty rows, then spawns the first buffered piece. Tops out if the rows overflow or the piece cannot enter. Does nothing while a piece is falling or the buffer is empty.                                                                         |
| `movedLeft()`, `movedRight()`, `rotated()`            | play: move or rotate if free, updating `grounded`                                                                                                                                                                                                                       |
| `ticked()`                                            | play: one gravity step, also used for soft drop; may lock and clear lines                                                                                                                                                                                               |
| `hardDropped()`                                       | play: drop and lock at once                                                                                                                                                                                                                                             |
| `pauseToggled()`                                      | play: pauses or resumes a running solo round, and does nothing in any other. While paused, moves, ticks, drops and spawns do nothing; received pieces are still buffered.                                                                                               |
| `clearAccepted({ roundId, count })`                   | play: adds a clear to `acceptedLines` once the server acknowledges it; a refused clear or one of another round never counts                                                                                                                                             |
| `penaltyReceived(PenaltyReceivedPayload)`             | play: adds to the queue, except for another round, after a local top-out or after game over                                                                                                                                                                             |
| `spectrumPublished()`                                 | play: increments `spectrumSequence`                                                                                                                                                                                                                                     |
| `paletteChosen(palette)`                              | settings: switches the palette; ignores unknown values. No other action changes it, so it survives rooms, rounds and lost connections.                                                                                                                                  |
| `volumeChosen(volume)`                                | settings: sets the volume; 0 mutes and any other value unmutes. Ignores invalid values.                                                                                                                                                                                 |
| `muteToggled()`                                       | settings: mutes or unmutes. Unmuting at volume 0 goes back to the default volume.                                                                                                                                                                                       |

Every notification for one round (`spectrumUpdated`, `playerEliminated`, `scoreUpdated`, `gameOver`, `penaltyReceived`, `piecesReceived`) is ignored if its `roundId` is not the current one. Moves, ticks, drops and spawns do nothing after a top-out or game over.

## Selectors

`selectors.ts`: `isRoundActive(play)` and `selectIsPlaying(state)` are true while a round is set and the player has neither topped out nor seen game over; `selectIsPlaying` is false during a pause. `selectVisibleBoard(state)` draws the falling piece over the locked board for display, memoized on board and piece. `selectSelf` is this player's entry (or `null`), `selectIsHost` its host flag (false before joining), `selectOpponents` every other member in join order, and `selectNextPieceType` the first buffered piece's type (or `null`). `selectRankedScores` sorts by score, with a `highest_score` winner first among equals. `selectChase` describes the end of a Score Rush round: who is the last one playing, the best score of the others and the points still needed. It is `null` in other modes, while two or more play, and once nothing is missing.
