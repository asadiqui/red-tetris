# Red Tetris — Teammate A Implementation Plan

This plan covers Teammate A's Node.js server, transport protocol, and room orchestration. It treats `en.subject.pdf` as authoritative for required behavior and `docs/work-split.md` as the ownership and coordination guide. It is a plan only; no application implementation is included here.

## Current repository baseline

At planning time, this checkout contains the official PDF, `docs/work-split.md`, this plan draft, and `red_tetris_boilerplate/`. The starter is a 2016-era React/Redux + Babel/Webpack 1 + Node/Socket.IO 1 scaffold, with `src/server/index.js` as the HTTP/Socket.IO server, `src/server/main.js` as its launcher, `params.js` for host/port, and `webpack.config.js` building `build/bundle.js`. Existing server behavior is only static reads for `/bundle.js` plus an index fallback and a `server/ping` → `pong` socket action; existing client code is an alert placeholder. Sample tests cover a trivial assertion, placeholder React/Redux behavior, and ping/pong. No feature-level Red Tetris behavior is implemented.

Step 0 has now installed the dependencies and generated a `package-lock.json`. The package scripts are `srv-dev`, `client-dev`, `srv-dist`, `client-dist`, `test`, `coverage`, and `eslint`. The manifest now explicitly declares `debug`, `socket.io-client`, and `react-addons-test-utils`; an unused `glob` import was removed from the placeholder test entry point. `redux-thunk` is pinned to 2.0.1 to match the starter's Redux 3 dependency and avoid the peer mismatch reported by the newest compatible 2.x release. Both root and starter ignore files exclude `.env` and `.env.*`, while allowing `.env.example`; the starter does not ignore lockfiles. See the Step 0 record below for verified commands and results.

The official spec permits TypeScript, but requires a JavaScript project (latest available JavaScript); use the language and build choices of the provided boilerplate unless there is a documented compatibility issue. The server must use prototype-based OOP and define `Player`, `Piece`, and `Game` classes. The browser's `this`-free functional game engine and UI belong to Teammate B.

## Scope and boundaries

### Teammate A owns

- Node.js HTTP server and asynchronous Socket.IO event loop.
- Serving the SPA's `index.html`, `bundle.js`, and static assets over HTTP.
- Server-side `Player`, `Piece`, and `Game` domain classes using prototypes/classes.
- Named room membership, isolated concurrent games, host selection/migration, start/restart permissions, and admission lock while a game is running.
- Solo and multiplayer lifecycle orchestration, including ending a multiplayer game when one player remains.
- Room-scoped, identical piece sequence and spawn positions/coordinates for all players, even when their piece requests occur at different times.
- Real-time relay of opponent spectrum updates and `n - 1` indestructible penalty-line events.
- Server unit tests and the server's contribution to the required coverage thresholds.

### Teammate B owns; Teammate A integrates through the contract

Teammate B owns URL routing in the SPA, a modern client framework and Redux/asynchronous client state, the browser-side `this`-free pure 10×20 board and piece mechanics, movement/rotation/locking, line clearing, spectrum calculation, penalty-line application/rendering, and the visual UI. B also owns the client constraints: no `<table>`, `<canvas>`, `<svg>`, or DOM manipulation libraries, with grid/flexbox layout. The server may receive client events needed to orchestrate these actions, but the exact event direction and ownership of each state transition must be agreed in the shared protocol before implementation.

### Mandatory versus bonus

The mandatory scope does not include scoring or persistence: the spec explicitly says no data persistence is necessary and says there is no scoring system. The separate bonus track in `docs/work-split.md` assigns Teammate A score validation/storage, a leaderboard API, and room-level mode configuration. Treat those only as optional post-mandatory work; none is needed to pass the mandatory requirements. Do not let bonus work delay mandatory acceptance.

## Ordered implementation steps

Steps 0–1 are setup/coordination gates. Steps 2–8 depend on completing them. Each later step should be implemented and verified before moving on. The tests below are acceptance tests to add when that implementation step is reached; this planning task does not run or create application tests.

### Step 0 — Baseline the existing project boilerplate

**Why / dependency:** The spec points to the boilerplate for the server runner, browser bundle build, and test/coverage pipeline. It is present here, so its actual source layout and commands can be established now; this first step confirms a working baseline before feature changes.

**Work:** Use the already-present `red_tetris_boilerplate`; inspect its README, scripts, dependencies, server setup, static serving/build paths, and sample tests. Preserve useful working setup. Verify whether declared dependencies support those imports and whether the documented build/test commands work; resolve only necessary compatibility/dependency issues and record them. Correct ignore rules so `.env` and secrets cannot be committed (while avoiding an overly broad lockfile ignore if the team intends to track a lockfile). Record actual commands and paths for later steps. Keep the provided server scaffold where possible, but expect to extend its route handling: it currently sends `index.html` for every non-`/bundle.js` request and does not serve arbitrary static assets or distinguish asset 404s from SPA routes.

**Acceptance / verification:** A clean checkout can install the agreed dependencies, start the baseline server, build the SPA bundle, and run the supplied tests/coverage command. Confirm `.env` and secrets are ignored. Record baseline failures before feature changes; do not claim the scaffold or its tests work until actually run. Verify the expected paths (`index.html`, `build/bundle.js`, and any added static assets) against the real build output.

**Dependencies / risks:** The boilerplate is dated and npm reports substantial advisories in its dependency tree. Avoid a wholesale framework/toolchain migration unless the starter cannot satisfy the authoritative spec; evaluate compatibility before changing versions. Do not assume its sample tests or static server behavior are sufficient for the required product. Baseline coverage is below the specification's statement/function/line thresholds.

**Documentation:** Update the root README or the boilerplate's existing documentation with verified setup, run, build, test, and coverage commands. Keep secrets out of tracked files.

**Step 0 execution record (2026-12-08):** `npm ci` succeeded from `package-lock.json`; `npm run srv-dist`, `npm run client-dist`, and `npm run eslint` exited successfully (ESLint reported warnings but no errors). `npm test` passed 4 tests. `npm run coverage` passed those tests and reported 66.67% statements, 61.9% functions, 66.67% lines, and 50% branches, so the scaffold does not yet meet the required thresholds. The development server started; HTTP smoke checks returned 200 for `/`, `/bundle.js`, and `/room/player`, but also returned the SPA HTML with 200 for `/missing.png`. Test and coverage commands needed the approved local-server/home-directory permissions in this managed workspace. Npm reported 263 advisories (18 low, 74 moderate, 143 high, 28 critical); no broad dependency upgrade was attempted.

### Step 1 — Agree and document the client/server protocol

**Why / dependency:** The spec requires clearly defined shared responsibilities and a network protocol (V.2.2). The work split calls for a jointly authored `docs/protocol.md` (or shared TypeScript types). Teammate B's client and Teammate A's server need the same contract before parallel feature work.

**Work:** Draft the event names, direction, payload schema, room targeting, and success/error behavior for joining/leaving; host changes; start/restart and game-over lifecycle; acquiring the shared piece sequence; player elimination/top-out notification; spectrum publication/relay; and penalty-line broadcast. Specify URL-to-room/player values, piece type and spawn transform, how players at different speeds index the same sequence, and how `n` cleared lines maps to `n - 1` opponent lines. Document ownership of board state, spectrum, line clears, and top-out. A proposed contract is now in [`docs/protocol.md`](protocol.md); review it with Teammate B and revise it until both agree before treating it as frozen.

**Acceptance / verification:** Both developers have reviewed and agreed on all event names, payload fixtures, validation and lifecycle behavior, and can independently implement compatible stubs. Examples cover solo play, multiplayer, different piece-request timings, one and multiple cleared lines, host departure, room isolation, and rejected late joins. This documentation draft exists, but joint review is still pending; do not start dependent implementation against it as a frozen contract until that review occurs.

**Dependencies / risks:** The official PDF and work split leave event names, payload keys, piece request/push strategy, sequence indexing/randomization, spawn encoding, host election, disconnect handling, and solo top-out behavior open. `docs/protocol.md` records concrete proposals for these choices, clearly distinguished from official requirements. Teammate B must review them; any agreed change must update both implementations and the protocol.

**Documentation:** Drafted `docs/protocol.md` and linked it from the boilerplate README and this plan. Update these links or the protocol itself if the shared review selects a different contract.

**Step 1 execution record (2026-12-08):** Created the protocol draft with event schemas, acknowledgements/errors, room/round lifecycle, ownership boundaries, indexed shared-piece requests, spectrum relay, penalty routing, top-out reporting, and integration fixtures. It is not frozen: Teammate B review and approval remain required.

### Step 2 — Implement and unit-test the server domain classes

**Why / dependency:** The spec requires server-side OOP using prototypes and, at minimum, `Player`, `Piece`, and `Game` classes (IV). This creates the units used by room and transport orchestration.

**Work:** Implement the smallest classes that represent a connected player and their room identity/status, a piece descriptor suitable for the shared sequence and agreed spawn coordinates, and one room/game's membership, host, lifecycle, and piece sequence state. Keep client board transforms and gameplay calculations out of these classes; those belong to Teammate B. Avoid adding persistence or a generic game framework.

**Acceptance / tests:** Unit tests show instances/prototypes for all three required classes; one `Game` keeps its state separate from another; player membership and host reference are consistent; piece descriptors preserve the agreed type and spawn data. Test empty/invalid identifiers and repeated membership operations according to the protocol's chosen validation rules.

**Dependencies / risks:** Exact constructors and representation depend on Step 1. The PDF requires original Tetrimino shapes and rotations, but those game mechanics are assigned to B; the server's `Piece` representation must interoperate with B without duplicating rotation/collision logic.

**Documentation:** Document the class responsibilities and any exported server module entry points in the relevant source README/API docs, if the boilerplate uses them.

### Step 3 — Add room membership, host assignment, and host migration

**Why / dependency:** Game management requires URL-addressed rooms, first-join host assignment, migration when the host leaves, concurrent games, and an admission lock during a started match (V.2.1). This builds on Step 2 and the join/leave contract from Step 1.

**Work:** Map each accepted join to exactly one named room and player identity. Make the first player host. On host disconnect, elect one remaining active player and broadcast the new host identity/permissions. Reject joins to a room while its match is in progress. Keep membership and broadcasts isolated across rooms. Ensure a disconnected player is removed from the active roster.

**Acceptance / tests:** Cover first join, subsequent join, two concurrent rooms with identical player names, leave by host and non-host, migration with multiple survivors, removal of the last player, and attempted join during a running match. Verify room A never receives room B's membership or host event. Verify only the current host can invoke host-only operations.

**Dependencies / risks:** The spec says host changes on leaving but does not dictate election order or behavior for an empty room. Choose and document a deterministic survivor policy, such as join order, and define whether an empty room is immediately removed or retained for restart according to agreed product behavior. Host permission checks must be applied server-side, not only hidden in the client UI.

**Documentation:** Update protocol membership, rejection, and `hostChanged` semantics; document the chosen host election and empty-room handling.

### Step 4 — Implement game lifecycle, admission lock, and elimination

**Why / dependency:** A game can run solo or multiplayer, host controls start/restart, no player may join once started until the next round, and multiplayer ends at one remaining player (V.2.1; V.1). This builds on rooms and host ownership from Step 3.

**Work:** Implement explicit room lifecycle states sufficient to distinguish joinable, running, and ended/restartable rounds. Accept start/restart only from the current host. Lock joins for the duration of a running round and reopen them at the agreed next-round boundary. Consume the protocol's player-out/top-out signal, mark that player eliminated once, and end a multiplayer match when one active player remains. Handle a solo game as a supported session; the exact solo end/winner presentation must be agreed because the spec's “one player remains” multiplayer rule does not explain solo top-out behavior.

**Acceptance / tests:** Cover host start, non-host start rejection, start with one player, start with several players, duplicate start, late join rejection, restart by current host, restart rejection by non-host, lock release at next round, repeated elimination event, elimination until one survivor and exactly one game-over notification. Test disconnects during a game against the chosen elimination policy. Confirm a solo session can start and run.

**Dependencies / risks:** PDF does not spell out empty-room behavior, whether restart resets the same room/player set, whether a disconnect counts as elimination, or solo top-out semantics. Record team decisions in the protocol before encoding them. Do not change the spec's multiplayer last-survivor condition.

**Documentation:** Update lifecycle state transitions and event conditions in `docs/protocol.md` and README game/server behavior.

### Step 5 — Provide one room-scoped deterministic piece sequence

**Why / dependency:** Every player in the same game must receive the same pieces in the same positions and coordinates even at different times (V.2.2); the work split assigns deterministic sequence generation to A. This relies on the piece descriptor from Step 2 and protocol from Step 1.

**Work:** Maintain a shared sequence per `Game`, not a separately advanced queue per player. Expose pieces by stable sequence index or the agreed equivalent so timing differences cannot change piece identity, spawn position, or coordinates. Extend the same shared sequence as needed. Ensure a fresh round uses the agreed reset behavior. Do not mandate a particular randomizer (including 7-bag): the spec gives no distribution algorithm.

**Acceptance / tests:** With two or more players requesting at different times and in different orders, the same sequence positions resolve to identical piece types and spawn data. Requests do not advance another player's independent cursor or cause sequence divergence. Verify concurrent rooms have independent sequences and restart behavior matches the agreed contract. Include enough sequential requests to exercise sequence extension.

**Dependencies / risks:** The official text does not define randomness, queue length, seeding, initial orientation, or coordinate origin. Agree the representation and initialization with B so it matches B's board model. Guarantee deterministic shared output; avoid claiming reproducibility across separate rounds unless the chosen contract requires it.

**Documentation:** Specify sequence indexing, room/round scope, spawn data, and reset behavior in `docs/protocol.md`.

### Step 6 — Relay spectrum updates and route penalty lines

**Why / dependency:** Players must see opponent names and a real-time spectrum with 10 column heights (V.1); the server handles spectrum updates (V.2.2). A line clear causes opponents to receive `n - 1` indestructible lines at the bottom (V.1). Work split assigns spectrum relay and penalty routing to A. This depends on the event contract and room membership/lifecycle.

**Work:** Receive a player's computed spectrum and relay it to the other players in that same room with its player identity. Validate the agreed representation as exactly 10 column heights; the server relays rather than implementing B's spectrum calculation. On an accepted line-clear event with `n` cleared lines, broadcast `n - 1` indestructible penalty lines to room opponents, excluding the sender. Keep the penalty message distinct from applying/inserting lines, which is client game-engine work.

**Acceptance / tests:** Verify updates are relayed promptly to room peers, not echoed to the sender if contract says so, and never leak across rooms; reject malformed spectrum length/values per the agreed validation. Verify 1 cleared line produces 0 penalty lines, 2 produces 1, and n produces n−1; sender receives none and every opponent receives one equivalent event. Verify invalid/non-positive clear counts cannot result in negative penalties.

**Dependencies / risks:** “Real-time” gives no numeric latency budget. The spec does not define spectrum value encoding, event rate limiting, or client authority for a line-clear claim. Agree these interfaces with B; ensure client work owns the 10×20 board, height calculation, and actual insertion/rendering of indestructible rows.

**Documentation:** Keep payload examples and routing semantics in `docs/protocol.md`; identify client responsibility for applying penalty rows.

### Step 7 — Connect Socket.IO to HTTP and serve the SPA

**Why / dependency:** The Node.js server must run an asynchronous Socket.IO loop and serve `index.html`, `bundle.js`, and static assets over HTTP (V.2.2). The SPA loads one HTML entry point and communicates over Socket.IO (V.2.3). This integrates the earlier server modules and the boilerplate established in Step 0.

**Work:** Attach Socket.IO to the existing boilerplate HTTP server where possible. Serve the built SPA entry and assets from the verified output directory. Preserve SPA route handling so `/<room>/<player_name>` can load the same client entry on direct navigation/refresh while the client router parses those values. Register transport handlers that validate inputs and delegate to the domain/game services. Keep transport concerns separate from board mechanics.

**Acceptance / tests:** Start the server and fetch the root/SPA route and a nested room/player route; verify both return the entry HTML and referenced bundle/assets resolve. Verify Socket.IO connects and can join/receive events per the protocol. Verify unknown static paths and malformed socket payloads follow documented error behavior. Run two rooms simultaneously in a local integration test.

**Dependencies / risks:** Exact build output paths and SPA fallback support must be confirmed against the present boilerplate and its actual build output. Do not serve development files or secrets accidentally; use the build's intended static output. Directly loading nested SPA routes must not be mistaken for a missing server page, and missing static assets must not silently receive the SPA HTML.

**Documentation:** Update README with server start/build commands, required environment configuration, served paths, and the documented client route format. Keep `.env` gitignored.

### Step 8 — Complete server integration, failure-path, and coverage verification

**Why / dependency:** The PDF requires at least 70% statements, functions, and lines, and at least 50% branches (IV; V.2.5). Work split makes the server test suite A's responsibility. This gate follows all mandatory server behavior.

**Work:** Run the boilerplate's verified test and coverage scripts. Add/fix server unit and integration tests for the paths above; test reconnect/disconnect, duplicate or out-of-order lifecycle events, unauthorized host actions, malformed events, absent rooms, duplicate player identity handling, and room isolation. Review any uncovered branch that represents a required behavior. Run the client/server protocol scenarios with B and fix contract mismatches.

**Acceptance / verification:** The full project test command succeeds. Server and overall required metrics meet or exceed 70% statements/functions/lines and 50% branches. A two-room multiplayer scenario verifies shared pieces, host migration, admission lock, spectrum relay, penalties, and last-survivor game-over. Solo start and restart are also exercised. Record actual command output/metrics rather than claiming unrun results.

**Dependencies / risks:** Coverage thresholds apply to the project per official spec; coordinate with B so combined coverage is measured by the expected pipeline and neither side assumes the other's results. Avoid weakening thresholds or excluding required code just to improve percentages.

**Documentation:** Record reproducible test/coverage commands and results in project documentation or CI output. Keep the protocol synchronized with the tested behavior.

## Optional Teammate A bonus track

Only start these steps after the mandatory game is complete, functional, and passing the required coverage gate. The PDF says bonuses are evaluated only after mandatory requirements are complete (VI, p. 11). These tasks come from the Teammate A bonus assignment in `docs/work-split.md`; they are not mandatory spec requirements. Do not add scoring or persistence to the mandatory implementation.

### Bonus A1 — Agree score and mode contracts

**Dependencies:** Step 8 must be complete. Coordinate score ownership/calculation inputs and client display with B before implementing any bonus API.

**Work:** Document the score formula and validation rules, persistence lifetime and storage choice, leaderboard query/order/tie behavior, allowed room-level mode fields and defaults, and how configured modes are delivered to clients at round start. Choose only the minimum required score and mode semantics; the PDF gives examples of scoring, persistence, invisible pieces, and increased gravity but specifies no formulas or configuration schema (VI, p. 11).

**Acceptance / tests:** A shared bonus protocol describes valid and invalid score submissions, leaderboard responses, mode configuration, and the round-start payload; both teammates approve fixtures before work begins. Reject ambiguous or unsupported values according to the documented rules.

**Documentation:** Add the approved bonus API and data contract to `docs/protocol.md` and explain that this is post-mandatory bonus scope.

### Bonus A2 — Validate and persist scores; expose leaderboard

**Dependencies:** Bonus A1; mandatory room/player identity and game-over lifecycle from Steps 2–4.

**Work:** Implement server-side score validation and persistence using the storage selected in A1, plus the agreed HTTP or Socket.IO endpoint(s) for leaderboard reads. Do not trust client-supplied identity or arbitrary score values; bind a result to the server's room/player lifecycle and apply only the agreed validation. Keep storage access limited to the bonus requirement.

**Acceptance / tests:** Unit and integration tests cover accepted score writes, invalid/missing/negative or otherwise disallowed values, duplicate submissions/retries, persistence across server restart if the agreed storage promises it, empty leaderboard, ordering/ties/limits, and endpoint errors. Verify records for one player/room do not leak into another query unless the agreed leaderboard is global.

**Documentation:** Document storage setup (without committing credentials), any schema/migration command, endpoint payloads, and verified local run/test steps.

### Bonus A3 — Configure room modes and publish at round start

**Dependencies:** Bonus A1 and mandatory host/lifecycle controls from Steps 3–4.

**Work:** Add only the agreed room-level mode settings. Enforce host permission and validate settings server-side; snapshot the selected configuration when a round starts and include it in the start event so clients use the same values for that round. Do not implement client visual/gravity effects; those remain B's bonus responsibility.

**Acceptance / tests:** Test defaults, valid setting changes, rejected invalid/unauthorized changes, isolation across concurrent rooms, identical mode payloads to all clients at start, and defined behavior for changes attempted during a running round. Confirm restart follows the agreed persistence/reset semantics for the mode.

**Documentation:** Update `docs/protocol.md` with mode fields and start-event behavior, plus README bonus setup instructions if storage or configuration adds any.

## Cross-step integration contract with Teammate B

Before parallel implementation, agree and preserve these boundaries in `docs/protocol.md`:

1. The browser URL supplies room and player name; the server associates the Socket.IO connection with that room/player.
2. Server room/game state owns membership, host permission, lifecycle, elimination count, and shared piece ordering. Client pure functions own board representation, movement, rotations, line clearing, spectrum calculation, and rendering/application of penalties.
3. Piece descriptors include enough agreed data for all clients to start each piece identically. Clients may consume the sequence at different wall-clock times without changing the room sequence.
4. Server events are room-scoped; player-originated events carry enough identity/context for the server to associate them with the authenticated socket membership rather than trusting an arbitrary room/player field. Define rejection behavior in the contract.
5. Establish a clear client signal for top-out/elimination and line clear, including whether duplicate/replayed messages are idempotent. The PDF assigns management/win detection to the server and pure mechanics/line clear to the client through the work split, but does not specify validation or authority for those signals.

## Requirement traceability

References use the PDF's printed section labels and page numbers (`en.subject.pdf`). The work-split references are its named sections/headings.

| Requirement or assignment | Source | Planned coverage |
|---|---|---|
| Full-stack JavaScript; latest available JS; TypeScript permitted | PDF IV, p. 5 | Steps 0–2; use boilerplate-compatible JS/TS and avoid adding a second stack. |
| Server uses prototype-based OOP; at least `Player`, `Piece`, `Game` | PDF IV, p. 5; work split “Core Paradigm” | Step 2 and class acceptance tests. |
| Networked client/server; HTTP and Socket.IO; asynchronous server loop | PDF V.2, p. 7 and V.2.2, p. 8 | Steps 1 and 7. |
| Clearly defined client/server responsibilities and network protocol | PDF V.2.2, p. 8; work split Phase 0 | Step 1 and integration contract. |
| Serve `index.html`, `bundle.js`, static assets | PDF V.2.2, p. 8 | Step 7. |
| URL room and player name; first player is host | PDF V.2.1, p. 8 | Steps 1 and 3; SPA parsing is B-owned. |
| Host start/restart control and host migration after leave | PDF V.2.1, p. 8; work split Teammate A assignment | Steps 3–4. |
| No joins after start until next round | PDF V.2.1, p. 8; work split Teammate A assignment | Steps 3–4. |
| One-player game; multiplayer last remaining player wins | PDF V.1, p. 7 and V.2.1, p. 8 | Step 4; solo top-out ambiguity recorded. |
| Multiple concurrent games | PDF V.2.1, p. 8; work split Teammate A assignment | Steps 2–3, 5–7 and integration tests. |
| Each player gets same pieces in same positions/coordinates, even at different times | PDF V.2, p. 7; work split Teammate A assignment | Steps 1, 2, 5. |
| Server handles game/player management and piece distribution | PDF V.2, p. 7 | Steps 2–5. |
| 10-column spectrum, names visible, real-time updates | PDF V.1, p. 7; server handles spectrum updates PDF V.2, p. 7 | Step 6 server relay; names/display and spectrum calculation remain B-owned. |
| Clearing n lines sends n−1 indestructible penalty lines to opponents | PDF V.1, p. 7; work split Teammate A assignment | Step 6 routes exact count; B applies rows. |
| No scoring system; no persistence required | PDF V.1, p. 7 and V.2, p. 7 | Mandatory scope exclusions; optional bonus is separate. |
| Coverage ≥70% statements/functions/lines and ≥50% branches | PDF IV, p. 5 and V.2.5, p. 10; work split quality gate | Step 8. |
| Do not commit credentials/environment variables; `.env` gitignored | PDF V.2.5, p. 10; work split Phase 0 | Step 0 and README documentation. |
| Teammate A bonus: score validation/persistence, leaderboard API, room mode configuration | work split “Bonus Part Division”; PDF VI, p. 11 says examples include scoring/persisting scores/modes and bonuses only after mandatory | Bonus A1–A3; optional post-Step-8 track with explicit contract, validation, persistence, API, mode propagation, and tests. |

## Unresolved decisions to settle before implementation

These details are not specified precisely enough by the PDF or the work split. Record the team's choice in the protocol or README rather than silently treating a suggestion as a requirement:

- No Step 0 setup issue is currently unresolved; its build/test baseline is recorded above, including coverage below threshold.
- Proposed Socket.IO event names, payloads, errors, room validation, and indexed piece-request behavior are written in `docs/protocol.md` but require Teammate B's review before implementation.
- Piece randomization strategy, seed/reset rules, initial orientation, and coordinate convention; the required outcome is shared identical pieces and spawn data, not any specific algorithm such as 7-bag.
- Deterministic host election order and behavior when a room becomes empty.
- Solo top-out/game-over behavior and whether disconnect during a running round counts as elimination.
- How/when a completed round becomes restartable/joinable and which players remain in the room.
- Whether the server validates client line-clear/top-out claims and the degree of idempotency/replay handling.
- Exact spectrum height value domain, update cadence, and malformed-value policy.
- If the optional bonus is pursued: score formula and validation, persistence lifetime/storage, leaderboard scope/order/ties, and room mode schema/default/reset semantics; the mandatory spec needs neither persistence nor scores.

No implementation code was changed as part of this planning deliverable.
