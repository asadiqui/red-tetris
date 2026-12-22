# Red Tetris — Teammate B Implementation Plan

This plan covers Teammate B's TypeScript client: the pure game engine, Redux state, socket layer and the single-page UI. The official specification in en.subject.pdf is authoritative. docs/work-split.md defines ownership. docs/protocol.md is frozen and defines the wire contract. docs/teammate-a-implementation-plan.md covers the server. This plan may choose implementation details only where those sources leave them open, and it must not present an implementation choice as a specification requirement.

## Baseline

On 2026-12-09 the team restarted on main with TypeScript on both sides and a client/server/shared package layout. client/ currently contains only a placeholder. There is no package manifest, so nothing installs, builds or tests yet. Do not claim the client builds or passes tests until the commands exist and have been run.

Teammate A's Step 0 creates the package manifests and the quality pipeline. Step 0 below is the client's share of that work and must be agreed with A before either side edits manifests.

## Architecture and boundaries

- client/ is a React and TypeScript package owned by B. shared/ holds protocol types maintained jointly with A.
- The client owns all board simulation: the 10×20 board, tetromino shapes and rotations, collision, locking, line clearing, penalty-row insertion, top-out detection and spectrum calculation. The server never does any of these.
- The server owns room membership, host, round lifecycle, the shared piece sequence, spectrum relay and penalty routing. The client reports clears and top-outs, and the server trusts those reports.
- The game engine (`client/src/engine/`) is pure TypeScript. It has no React, no Redux, no timers and no sockets. Everything else calls it.
- Client source never uses `this`, except in custom `Error` subclasses.
- The UI uses HTML with CSS Grid or Flexbox. No `<table>`, `<canvas>`, SVG (including CSS data-URI SVG backgrounds), jQuery or other DOM-manipulation libraries.
- Do not add scoring, persistence or game modes to mandatory work. The PDF says there is no scoring system and no persistence is necessary.

## Ordered implementation steps

Complete each step and its acceptance checks before starting the next. For every step: read the relevant docs, state the scope, make only that step's changes, add or update tests, run the checks, fix regressions, update docs and record actual results in the execution log.

### Step 0 — Client package bootstrap (with A)

**Why / dependency:** nothing else can run without a reproducible TypeScript client build, test and coverage workflow.

**Work:**

- Agreed split: B creates the client/ package manifest and tooling, A creates the server/ one. Still to agree with A: who creates the shared/ manifest, how client and server link to shared/, the Node and npm versions, and the client build output directory that the server will serve.
- Client toolchain, confirmed by A's Step 0 verification (PR #13): Vite, React 19, TypeScript with `strict: true`, Vitest with the V8 coverage provider, Testing Library with jsdom, and Redux with react-redux.
- Add package scripts for dev, typecheck, production build, test and coverage. Set Vitest coverage thresholds to 70% statements, functions and lines and 50% branches.
- Enforce the graded rules with lint: forbid `ThisExpression` in client source (allowing the single file that defines custom `Error` subclasses), and forbid the `table`, `canvas` and `svg` elements.
- Configure the dev server so the client can reach the Socket.IO server (proxy or explicit URL). Production serves the built bundle from the same origin as the server.

**Acceptance / verification:** a clean checkout installs, typechecks, builds and runs one placeholder test and the coverage command with the agreed Node and npm versions. The lint rules reject a test file containing `this`, `<table>` and `<canvas>`. Lockfiles are tracked, and `.env` stays ignored.

**Documentation:** add the verified client commands and output paths to the root README. Never document a command that has not been run.

### Step 1 — Engine types and tetromino data

**Why / dependency:** the engine and the socket layer need one shared vocabulary before any behavior.

**Work:**

- Define types: `PieceType` (`I | J | L | O | S | T | Z`), `Rotation` (0 to 3), `Cell` (empty, a piece type, or penalty), `Board` (20 rows of 10 cells, readonly), `ActivePiece` (type, rotation, x, y) and the piece descriptor shape from docs/protocol.md section 5.3.
- Encode the 28 shapes (7 pieces × 4 rotations) as 4×4 frames copied from the figure in the PDF (the shapes and rotation states). Spawn is origin (3, 0), rotation 0, for every piece type.
- Define constants for width 10, height 20 and the penalty cell marker.

**Acceptance / tests:** every shape has exactly four filled cells and fits its 4×4 frame; rotating through four steps returns to the start; spawn cells for every type lie inside the 10×20 field.

**Documentation:** note the source figure in a comment and in the engine README section.

### Step 2 — Pure board engine

**Why / dependency:** the spec requires the board and piece logic to be pure functions (PDF IV). This is the core of B's mandatory work.

**Work (all functions pure, returning new values):**

- `createBoard`, `pieceCells`, `collides(board, piece)`, `tryMove(board, piece, dx, dy)`, `tryRotate(board, piece)` (decide and document wall-kick behavior; the PDF specifies none, so the minimal rule is that a rotation that collides is rejected).
- `lockPiece(board, piece)` merges the piece into a copy of the board. `clearLines(board)` returns `{ board, cleared }` with `cleared` from 0 to 4.
- `addPenaltyRows(board, count)` inserts indestructible rows at the bottom, shifts the stack up, and reports whether any filled cell was pushed above the top.
- `spectrum(board)` returns ten integers from 0 to 20: the highest filled cell in each column, counting penalty rows.
- `spawnPiece(descriptor)` and `canSpawn(board, piece)` for top-out detection.
- Locking: the spec says a piece locks one frame after it touches the pile. Implement as a tick function: if the piece can move down, move it and clear `grounded`; if it cannot and `grounded` is already set, lock; otherwise set `grounded`. A successful move or rotation that frees the piece clears `grounded`. Document this rule.
- Hard drop moves the piece to its lowest legal position and locks it at once.

**Acceptance / tests:** table-driven tests for every function, including walls, floor, pile collision, rotation near walls, 1–4 line clears, non-adjacent clears, penalty insertion that does and does not overflow, spectrum with an empty board, a full column and penalty rows, last-moment slide and rotate before locking, and hard drop. Add a test asserting that inputs are not mutated (deep-freeze them).

**Dependencies / risks:** no React, Redux, timers or randomness in this layer. Penalty rows must never be removed by `clearLines`.

**Documentation:** list the engine's exports and the documented lock and rotation rules.

### Step 3 — Redux state and reducers

**Why / dependency:** the UI and the socket layer need one predictable state container.

**Work:**

- Design the state: connection status, room and player identity (from the join acknowledgement), phase (`idle`, `joining`, `waiting`, `running`, `over`, `locked`, `error`), `roundId`, players with spectrums, the board, the current piece, a buffer of upcoming piece descriptors with the next index to request, a queue of pending penalty rows, a local `toppedOut` flag, the winner and the last error.
- Write reducers as pure functions that call the engine. Keep reducers free of timers and I/O.
- Decide between plain Redux with `redux-thunk` and Redux Toolkit; record the decision. Either way, state shapes stay serializable.

**Acceptance / tests:** reducer tests for each action, including a round start resetting the board, buffer, spectrum sequence and penalty queue, a piece spawning from the buffer, a lock followed by a clear, and a top-out setting `toppedOut` once.

**Documentation:** document the state shape and action list.

### Step 4 — Game loop and keyboard input (offline solo)

**Why / dependency:** Milestone 1 requires a locally playable game before the server is ready.

**Work:**

- Implement a constant-speed tick (one drop per interval, with the interval a named constant) as a React hook or middleware. It starts when the round is running and stops on top-out, `game:over` or unmount.
- Map keys: Left and Right move, Up rotates, Down soft-drops, Space hard-drops. Prevent default scrolling for those keys and ignore input unless the round is running and the player has not topped out.
- Provide a local piece source that returns descriptors in the protocol's shape, used for tests and for offline solo play until the server is connected. It must not remain the default in production.

**Acceptance / tests:** with fake timers, assert one drop per tick, lock-after-touch timing, soft and hard drop, input ignored after top-out, and loop cleanup. Manually verify a full solo game: pieces fall, lines clear, the game ends on top-out.

### Step 5 — Routing, screens and UI

**Why / dependency:** the SPA must parse `/<room>/<player_name>` and show the board, next piece, host controls and opponent spectrums (PDF V.2).

**Work:**

- Implement `parseRoute(pathname)` as a pure, tested function: exactly two non-empty segments, each percent-decoded once and trimmed, 1–64 characters, no control characters, room names case-sensitive. Invalid URLs show a clear message.
- Screens: invalid URL, joining, lobby (waiting, with the host's Start button), playing, "game in progress" (after `ROOM_LOCKED`), and game over (winner, reason, host's Restart button).
- `Board` renders the 20×10 matrix with CSS Grid, one element per cell, styled by cell type; the active piece is drawn by merging it onto a copy of the board for display only. A next-piece preview uses the first buffered piece. An opponents panel lists names and renders each spectrum as ten bars with Flexbox or Grid. Treat a `null` spectrum as ten zeros.
- Use CSS variables for piece colors, `aspect-ratio` for responsive sizing, and `gap` for cell spacing. Remove any SVG or CodePen background snippets.

**Acceptance / tests:** `parseRoute` table tests, component tests for each screen using a mocked store, and a check that `Board` renders exactly 200 cells and no `table`, `canvas` or `svg`.

### Step 6 — Socket layer and protocol integration

**Why / dependency:** Milestone 2 connects the client to the live server using the frozen protocol.

**Work:**

- Build a typed socket middleware that imports event and payload types from shared/. Every command except `piece:request` carries a `requestId` unique within the connection. Handle each acknowledgement envelope, mapping error codes to UI state.
- Join on load with the parsed room and name. Send `game:start` and `game:restart` only from the host UI.
- Piece supply: when a round starts, request the first batch (suggested five pieces, `fromIndex: 0`), and request more when fewer than two unplayed pieces remain. Never request below the next unrequested index except on retry.
- After each lock, clear and penalty insertion, send `spectrum:update` with `sequence` starting at 1 each round. After a clear of 1–4 lines, send `game:linesCleared` with a unique `eventId`. When the next piece cannot spawn, send `player:topOut` once with an `eventId`.
- On `penalty:received`, add the count to the pending queue and insert the rows when the next piece spawns. Ignore penalties after local top-out or `game:over`, and ignore events with a stale `roundId`.
- On `game:started` and `game:restarted`, reset the board, buffer, queue, opponent spectrums (to zeros) and the local sequence. On `game:over`, stop the loop and input for every client, including the winner.
- Handle `room:playerJoined`, `room:playerLeft`, `room:hostChanged`, `spectrum:updated` and `player:eliminated`. A disconnect shows a clear message; there is no automatic rejoin.

**Acceptance / tests:** tests with a fake socket covering each command's payload and `requestId`, each acknowledgement and notification, the piece prefetch thresholds, spectrum sequence reset, unique event IDs, penalty queuing and application, and ignoring stale-round events. Add a type-level check that the client can only build payloads that match shared/.

### Step 7 — End-to-end integration with the server

**Why / dependency:** confirms the client and A's server agree on the frozen contract.

**Work:**

- Run the contract fixtures in docs/protocol.md section 7 (solo, shared pieces, penalties, host departure, room isolation, late join, refresh during a running round, penalty after top-out) against the real server, using automated tests where practical and two browser tabs for manual checks.
- Fix mismatches in the implementation. Change docs/protocol.md only with both teammates' agreement.

**Acceptance / verification:** every fixture passes. Two players in one room see identical pieces, spectrums update, penalties arrive, elimination and game over behave as documented, and a refresh mid-round returns the "game in progress" screen.

### Step 8 — Coverage, quality gate and readiness

**Work:**

- Run a clean install, typecheck, lint, build, tests and coverage from a clean checkout. Confirm 70% statements, functions and lines and 50% branches for client code, and that the combined project report meets the same thresholds.
- Review uncovered branches that represent required behavior. Do not exclude required code or lower thresholds.
- Walk through the peer-evaluation checklist from the PDF (single page, no forbidden elements, no `this`, pure engine, concurrent rooms, solo play) and record the results. Confirm no secrets are committed.
- Only then consider bonus work, on separate branches.

## Requirement traceability

| Requirement                                                             | Official source | Client coverage                       |
| ----------------------------------------------------------------------- | --------------- | ------------------------------------- |
| TypeScript allowed; latest JavaScript                                   | PDF IV          | Step 0                                |
| No `this` in client code                                                | PDF IV          | Step 0 lint rule, all steps           |
| Board and piece logic as pure functions                                 | PDF IV          | Steps 1–2                             |
| Modern framework; no table, canvas, SVG or jQuery; Grid or Flexbox      | PDF IV, V.2     | Steps 0 and 5                         |
| 10×20 board, original tetrominoes and rotations                         | PDF V.1         | Steps 1–2                             |
| Left, Right, Up, Down and Space controls; lock one frame after touching | PDF V.1         | Steps 2 and 4                         |
| Spectrum of opponents; next-piece preview                               | PDF V.1         | Steps 2 and 5                         |
| n cleared lines send n minus 1 penalty rows                             | PDF V.1         | Steps 2 and 6                         |
| URL `/<room>/<player_name>`; host controls; no mid-round joins          | PDF V.2.1       | Steps 5 and 6                         |
| Same pieces for all players in a room                                   | PDF V.2         | Step 6 (consumes the shared sequence) |
| Solo play; last survivor wins                                           | PDF V.1         | Steps 4 and 6                         |
| Coverage thresholds                                                     | PDF IV, V.2.5   | Steps 0 and 8                         |
| No committed secrets                                                    | PDF V.2.5       | Step 0                                |
| Scoring, persistence and modes                                          | PDF VI          | Deferred bonus                        |

## Decisions deliberately left open

- Rotation wall-kick behavior beyond "reject colliding rotations".
- The drop interval and keyboard auto-repeat handling.
- The method for generating `requestId` and `eventId` values (counter or UUID).
- Styling approach (plain CSS versus CSS modules) and the color palette.

## Execution log

Record each step's actual commands, results and date here after it has been verified.

### Step 0 — 2026-12-13

Verified on Node 26.14.0 and npm 11.21.3 after A's workspace bootstrap (PR #13) merged. From the repository root: `npm install`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run coverage --workspace=client` all passed. Coverage thresholds are 70% statements, functions and lines and 50% branches. ESLint rejects `this`, `<table>`, `<canvas>` and `<svg>` in client source, and allows `this` only in files named `errors.ts`. Lint does not inspect CSS, so a data-URI SVG background must be caught in review. The dev server proxies `/socket.io` to `VITE_SERVER_URL`, default `http://localhost:3004`, which matches the server's default `PORT`.

### Step 1 — 2026-12-13

Added `client/src/engine/shapes.ts` (the 28 shapes, `shapeCells`, `rotateClockwise`), `ActivePiece` and `CellOffset` in `types.ts`, and the frame, spawn and cell constants in `constants.ts`. `PieceType`, `Rotation` and `PieceDescriptor` are re-exported from `@red-tetris/shared`, not redeclared. `shapes.test.ts` checks four distinct cells per state, the 4×4 frame, clockwise rotation inside a 4×4 box for I and a 3×3 box for J, L, S, T and Z, a fixed O, the spawn orientations from the subject's figure, spawn inside the 10×20 field and frozen data. `npm run typecheck`, `npm run lint`, `npm test` (client 44 tests), `npm run build` and `npm run coverage --workspace=client` (100% statements, functions and lines, 75% branches) passed.

### Step 2 — 2026-12-13

Added `client/src/engine/board.ts` (`createBoard`, `pieceCells`, `collides`, `lockPiece`, `clearLines`, `addPenaltyRows`, `spectrum`) and `client/src/engine/piece.ts` (`spawnPiece`, `canSpawn`, `tryMove`, `tryRotate`, `isResting`, `groundedAfterMove`, `tick`, `hardDrop`), with the test helper `client/src/test/boardArt.ts`. Decisions: rotation has no wall kick and a colliding rotation is refused; a move or rotation that would collide returns `null`; a piece locks on the tick after it first rests, and a move or rotation that frees it clears `grounded`; `addPenaltyRows` throws `RangeError` for a negative or non-integer count. The rules are documented in `client/src/engine/README.md`. Tests cover walls, floor, pile, rotation near walls, 1–4 and non-adjacent clears, indestructible penalty rows, penalty insertion with and without overflow, spectrum cases, last-moment slide and rotation, hard drop, and deep-frozen inputs. `npm run typecheck`, `npm run lint`, `npm test` (client 118 tests), `npm run build` and `npm run coverage --workspace=client` (100% statements, functions and lines, 96.77% branches) passed.

### Step 3 — 2026-12-14

Decision: Redux Toolkit. It provides `configureStore`, typed `createAction` actions and the development serializability and immutability checks. The reducers are plain functions rather than `createSlice` with Immer, so they return new state like the engine and are tested on deep-frozen state. Added `client/src/store/` with `actions.ts`, `session.ts` (connection, room, players with spectrums, phase, round, winner, last error), `play.ts` (board, piece, piece buffer and next request index, penalty queue, spectrum sequence, last clear count, top-out and round-over flags) and `store.ts` (`makeStore`). The state shape and action list are in `client/src/store/README.md`. Tests cover every action, including: round start resetting the board, buffer, spectrum sequence, penalty queue and opponent spectrums; spawning from the buffer with queued penalties; lock then clear; top-out set once; ignoring stale-round notifications and penalties after top-out or game over; and a solo round through the real store. `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test` (client 173 tests), `npm run build` and `npm run coverage --workspace=client` passed; the store files have full coverage.

### Step 4 — 2026-12-14

Added `client/src/game/`: `useGameLoop` (a 500 ms interval and a window `keydown` listener, active only while a round is set and the player has neither topped out nor seen game over), `createGameController` (tick, keys and piece requests; the reducers enforce the rules), `bindingForKey` (Left/Right move and Down soft-drop repeat while held; Up rotate and Space hard drop do not), and `createLocalPieceSource` (protocol-shaped descriptors, the same piece for the same round and index, 1–16 per request). Added `selectIsPlaying` and `selectVisibleBoard` in `client/src/store/selectors.ts`, and `OfflineGame`, which starts a local round on mount and offers Play again after top-out. `main.tsx` now creates the store and passes the local piece source; Step 7 replaces it. Removed the demo board. The behavior table is in `client/src/game/README.md`. Fake-timer tests cover one drop per tick, locking one tick after the piece is found resting, sliding off a ledge, soft and hard drop, line clear, key repeat, default prevention, input ignored after top-out and game over, cleanup on unmount and on a new round, piece refill, one request in flight, failures reported and retried, and late replies dropped. `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test` (client 262 tests), `npm run build` and `npm run coverage --workspace=client` (100% statements, branches, functions and lines) passed. In the dev server (Chromium), a piece fell one row per 500 ms, Left moved it with the default prevented, repeated hard drops topped out and showed Game over, keys were then ignored, and Play again started a new round. Adil then played a full solo game by hand: pieces fall, lines clear and the game ends on top-out.

### Step 5 — 2026-12-18

Decision: React Router (`react-router` 8, `BrowserRouter`), as the work split suggests. `App` has a `/:room/:playerName` route and a `*` route for every other path. The router splits the path and decodes each param once; `validateRouteParams` in `client/src/routing/` trims each value and applies the server's `normalizeRoomValue` limits (1–64 characters, no C0 or DEL control characters, case kept). This replaces the planned `parseRoute(pathname)`. Because the router does the matching, two results differ from a strict reading of protocol section 1: a trailing slash (`/red/alice/`) still matches, and a segment with malformed percent-encoding (`/red/100%`) is passed through undecoded instead of rejected. Both values are valid for the server.

Added `client/src/screens/`: invalid address, joining, lobby (Start for the host only), playing (board, next piece, opponents, "You are out" after top-out), game in progress (`ROOM_LOCKED`), game over (winner or none, reason, final board and spectrums, Restart for the host only) and an error screen for other join failures. `RoomScreen` picks the screen from `session.phase`. It creates a `RoomConnection` through the `ConnectRoom` prop, joins on mount and disposes on unmount. Added `NextPiece` (4×4 grid, spawn rotation), `Opponents` (ten Flexbox bars per player), and the selectors `selectSelf`, `selectIsHost`, `selectOpponents` and `selectNextPieceType`. Decision: until Step 6, `createOfflineRoom` is the `ConnectRoom` and stands in for the server (joins as host, starts and restarts local rounds, ends a top-out with `solo_top_out`), so solo play keeps working; it replaces `OfflineGame`, which was removed. The route table and screen matrix are in `client/src/screens/README.md`.

Tests cover every validation row, routing through `MemoryRouter` (wrong-shape paths, decoding once, encoded slash, trailing slash, no join on an invalid address, dispose on unmount), each screen with a preloaded store, host and non-host controls, every game-over reason, the screen for each phase, a solo round through the offline room, and no `table`, `canvas` or `svg` on any screen. `Board` still renders exactly 200 cells. On Node 26.14.0: `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test` (client 355 tests), `npm run build` and `npm run coverage --workspace=client` (99.78% statements, 99.61% branches, 100% functions and lines) passed. In the dev server (Chromium, `BrowserRouter`, StrictMode): `/`, `/red` and `/a/b/c` showed the wrong-shape message and `/%20/x` the empty-room message; `/red/alice/` joined room `red`; `/%2520/al.ice` joined room `%20` as `al.ice`; `/Red%20Room/al.ice` showed the lobby, Start showed 200 cells and the next piece, hard drops ended with "No winner" and the solo top-out reason, and Restart started a clean round. No console warnings or errors.

### Step 6 — 2026-12-19

Added `client/src/net/`. `createCommandSender` (`commands.ts`) sends every command with types from `@red-tetris/shared`: `send(name, body)` adds a `requestId` of the form `<command>-<n>` (counting per connection) to every command except `piece:request`, resolves with the acknowledgement envelope, and on `close()` rejects every command still waiting with `ConnectionClosedError`, so nothing waits forever on a dead socket. `createSocketRoom(openSocket)` (`socketRoom.ts`) is the server-backed `ConnectRoom`: it opens a socket and sends `room:join` on `join()`, maps every notification to the existing store action, sends `game:start` / `game:restart` from the host buttons, serves `piece:request` through the connection's new `pieceSource`, and handles a lost connection. `openGameSocket` (`openSocket.ts`) connects to the page's origin with automatic reconnection off. `main.tsx` now uses `createSocketRoom(openGameSocket)`; the local piece source is no longer the default. The behavior table is in `client/src/net/README.md`.

Added `playReports(before, after)` in `client/src/game/`, a pure function the socket room runs after every dispatch: a lock or a penalty insertion publishes a spectrum (sequence from 1 each round, kept in `play.spectrumSequence`), a lock that cleared 1–4 lines sends `game:linesCleared` after it, and a first top-out sends `player:topOut`. Event IDs are `clear-<n>` and `topout-<n>`. Penalty queuing, insertion at the next spawn, stale-round filtering and the reset at each round were already in the reducers (Step 3) and are now exercised through the socket.

Decisions: a round starts only from the `game:started` / `game:restarted` notification, never from the start acknowledgement, because the server sends the notification to the host too and applying both would reset the board twice. Report refusals with `GAME_NOT_RUNNING`, `ROUND_MISMATCH` or `PLAYER_NOT_ACTIVE` are ignored, because they only mean the round ended or this player was eliminated while the report was on its way; any other refusal, and every refused Start or Restart, is shown on the screen (`CommandError`, from `session.lastError`, cleared at the next round). A lost connection or a failed first connection moves the session to the new `disconnected` phase and shows `DisconnectedScreen`; there is no automatic rejoin. The piece batch of 8 and the refill below 4 from Step 4 are kept rather than the protocol's suggested 5 and 2. `RoomConnection` gained `pieceSource`, so `App` and `RoomScreen` no longer take one; `createOfflineRoom(pieceSource)` stays for tests.

Tests use a fake socket (`client/src/test/fakeSocket.ts`): the payload and `requestId` of every command, unique request and event IDs, success and error acknowledgements, every notification, the first piece request from index 0 and the refill threshold, spectrum numbering from 1 and its reset at the next round, penalty queuing and insertion with the spectrum that follows, penalties ignored for another round, after top-out and after game over, top-out reported once, which refusals are shown, the lost-connection screen, dispose, and a second `join()` (StrictMode) ignoring the old socket. `commands.test.ts` has type-level checks (`expectTypeOf` and `@ts-expect-error`) that a payload not matching `shared/` does not compile; `tsc -b` fails otherwise. Breaking the stale-socket guard, the event-ID counter or the `connect_error` handler each fails a test. On Node 26.14.0: `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test` (client 440 tests, server 20), `npm run build` and `npm run coverage --workspace=client` (99.67% statements, 99.37% branches, 100% functions and lines) passed.

Smoke test against the real server: the server from Abdellah's PR #27 branch (`c6a1e7f`, which includes #23 and #24; not merged yet) and the Vite dev server, with Alice and Bob in two isolated browser contexts. Bob joined and saw Alice as host with no Start button; Alice started; pieces arrived from `piece:request`; Bob saw Alice's spectrum update; Alice's hard drops topped her out, and both screens showed game over with Bob as the winner ("You win!" for Bob) and Restart for the host only; Restart gave both a fresh board and zero spectrums; stopping the server showed "Connection lost". No console errors or warnings. Penalty rows between two real clients were not exercised; that, and the rest of the protocol section 7 fixtures, is Step 7.

Review fixes (PR #29, 2026-12-20). Joining a room in `over`: the join acknowledgement has no winner or reason, and that round's `game:over` went out before the socket joined, so the game-over screen showed "No winner" or, after another room, that room's result and board. `joinSucceeded` now clears `winner` and `gameOverReason` and resets the play state; with no reason, `GameOverScreen` says the last round ended before you joined and shows no board, keeping Restart for the host. Refused `piece:request`: the loop used to retry the same refused request every tick with only a console log, so a round that hit the server's 4,096-piece limit froze silently. The socket room now shows the server's message (except the three race codes), and the controller stops requesting for the rest of the round after a failure, since a refused read by index is refused again. The Step 4 test for a retry on the next tick and the Step 5 test for a board with no reason were changed to the new behavior. New tests: reducers, the game-over screen, the loop, the socket room, and `App.socket.test.tsx`, which drives the whole app through a fake socket (a fresh join into `over`, a join after another finished room, and a refused piece request shown on the playing screen with no repeat requests over ten ticks). Undoing any of the four fixes fails at least two tests.

### Step 7 — 2026-12-21

Added `client/src/net/serverIntegration.test.ts`: the real client against the real server, in one process. It starts `createGameServer` on a free port with a fixed piece order and drives clients made of `createSocketRoom`, the store and `createGameController` over real Socket.IO connections, one test per fixture in `docs/protocol.md` section 7 (solo, same pieces, penalties, host leaving, late join, room isolation, refresh mid-round, penalty after top-out). A 2-line clear is forced with five O pieces side by side. Decision: the test imports the server from `server/src` (test only; nothing in `server/` changed) and has its own `tsconfig.integration.json`, because the server's TypeScript uses parameter properties that the client's `erasableSyntaxOnly` rejects. No mismatch between the client and the server was found, so no client code changed.

To check the tests can fail, four expectations were broken on purpose (penalty count, ROOM_LOCKED, sender echo, penalty after top-out); each made its test fail. The file passed 8 runs in a row. On Node 26.14.0: `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm run coverage --workspace=client` (586 tests, after rebasing onto `main` with PR #34; 99.48% statements, 98.6% branches, 100% functions and lines), the server's 48 tests, `npm run coverage` (combined 97.18% statements, 95.92% branches, 98.78% functions, 98.22% lines) and `npm run build` passed.

Manual pass against the dev server (Vite plus the game server on port 3004, Chromium, three tabs in one room): Alice started; after three hard drops Bob's screen showed Alice's column heights (`0, 0, 0, 4, 4, 4, 4, 0, 0, 0`) and Carol's as zeros; Alice reloaded mid-round and got the "Game in progress" screen; Bob's opponents list then showed only Carol and his round kept running.

### Step 8 — 2026-12-21

Ran the quality gate from a fresh `git worktree` of `401b030` (main plus PR #36): `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm run build`, `npm test` and `npm run coverage` all passed. Walked every requirement in chapters IV, V and VII of the subject and recorded the method and result for each in `docs/peer-evaluation-checklist.md`.

One violation found and fixed: the build shipped Vite's default `client/public/favicon.svg`, and the subject forbids SVG. It is replaced by `favicon.ico` (48×48 and 32×32) with PNG icons for other sizes, and `src/noSvgAssets.test.ts` now fails if an SVG file appears in `public/` or `src/`, if `index.html` or `index.css` mentions SVG, or if `index.html` links to a file missing from `public/`. Also: `client/.env.example` added (the ignored local `client/.env` only sets `VITE_SERVER_URL`); the landing page's unused `showLabel` option removed; tests added for submitting either landing form while it is invalid. The three client lines still uncovered are defensive and not required behavior; the checklist explains each.

Secrets: no tracked or historical `.env`, key or credential files, and a history search for API keys, tokens and passwords found nothing. `npm audit --omit=dev` reported 0 vulnerabilities. Production smoke test (port 3010): `/` and `/red/alice` return the app, `/favicon.ico` is served as `image/x-icon`, and `/favicon.svg` is gone.

Open item for both teammates: the server treats a path ending in a known asset extension as a file request, so `/red/bob.png` returns 404 although the client accepts the name `bob.png` (issue #37).

On Node 26.14.0 after the changes: client 592 tests (99.74% statements, 99.3% branches, 100% functions and lines), server 48 tests, combined 97.33% statements, 96.28% branches, 98.78% functions, 98.22% lines.
