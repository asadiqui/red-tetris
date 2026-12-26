# Red Tetris — Teammate A Implementation Plan

This plan covers Teammate A's TypeScript server, room orchestration, HTTP/Socket.IO transport, and server tests. The official specification in en.subject.pdf is authoritative. docs/work-split.md defines ownership. docs/protocol.md is frozen and defines the shared wire contract. This plan may choose implementation details only where those sources leave them open; it must not turn an implementation choice into an alleged specification requirement.

## Reset baseline

On 2026-12-09, the team chose to restart on main with TypeScript on both sides and a client/server/shared package layout. The prior JavaScript scaffold and its application source, tests, dependency manifests, build output, and installed modules were removed. Since then, the shared protocol package and Teammate B's initial React/Vite client have landed. Step 0 now bootstraps the root workspace and minimal server runner; game behavior remains for later steps.

The frozen docs/protocol.md was not edited. The former JavaScript implementation and its passing-test records are historical and do not describe the current TypeScript packages. Shared protocol types exist; server game behavior remains unimplemented.

Current intended ownership:

- Teammate A: server/.
- Teammate B: client/.
- Both teammates: shared/ protocol types, derived from docs/protocol.md without changing its event contract.

The current development environment was verified as Node.js 26.14.0 and npm 11.21.3. The bootstrap step must record the supported runtime and package-manager versions in repository configuration and verify a clean install. Do not claim the new tree builds or tests until those commands exist and have been run.

## Architecture and boundaries

- client/ is a React and TypeScript package owned by B.
- server/ is a Node.js and TypeScript package owned by A.
- shared/ is a TypeScript package jointly maintained by A and B for protocol types.
- Each package has its own package manifest. A root workspace manifest may coordinate installs and scripts; application dependencies remain in the relevant package.
- docs/protocol.md remains the authoritative event and payload contract. Shared types model it; server runtime validation still checks untrusted socket payloads.
- TypeScript compiles to standard JavaScript. Server classes must use JavaScript prototype-based OOP at runtime. Client source remains free of this except custom Error subclasses and its game engine remains pure and functional.
- The server never computes or stores the board, piece rotations/collisions, line clears, penalty-row application, or spectrum. Those are client responsibilities.

Teammate A owns the asynchronous Node.js server loop, HTTP serving of the SPA and static files, Player/Piece/Game classes, isolated named rooms, host control and migration, lifecycle and winner state, shared per-round piece sequence, spectrum relay, penalty routing, and server tests. Teammate B owns SPA routing, React UI/state, the pure 10×20 game engine and mechanics, spectrum calculation, and client application of penalty rows.

Do not add persistence, scoring, or bonus modes to mandatory work. The PDF says persistence is unnecessary and there is no scoring system; optional bonus work is deferred until all mandatory requirements are complete.

## Ordered implementation steps

Complete each step and its acceptance checks before starting the next. For every implementation step: inspect the relevant package and docs, explain scope, make only that step's changes, add or update tests, run the relevant checks, fix regressions, update docs, and record actual results.

### Step 0 — Bootstrap the TypeScript packages and quality pipeline

**Why / dependency:** The reset intentionally removed the old Babel/Webpack/Mocha package setup. Every implementation step depends on a reproducible TypeScript build and test workflow. The project uses separate client, server, and shared packages.

**Work:**

- Create the package manifests for client, server, and shared, and only the minimal root package configuration needed to coordinate them.
- Choose the package-linking/build order for shared types, the server TypeScript execution/build method, and the client build integration with B. Prefer a small supported toolchain over a framework migration beyond the chosen architecture.
- Record supported Node.js/npm versions, enforce them through package metadata and a version file or equivalent, and create tracked lockfile(s). Use the currently verified Node 26/npm 11 environment as the starting point, but verify the selected versions against all chosen tools.
- Add package scripts for clean install, typecheck, development, production build, tests, and coverage. Keep client implementation owned by B.
- Preserve ignore rules for .env and secrets, generated dependencies, builds, and coverage. Do not ignore lockfiles.
- Create the minimum server package entry point and test harness needed to prove the pipeline; do not add game features in this step.

**Acceptance / verification:**

- A clean checkout installs with the documented Node.js/npm versions.
- TypeScript typechecks the server and shared packages; the client package has a compatible React/TypeScript build path that B can use.
- The server package builds and starts a minimal Node HTTP/Socket.IO process; its test command and coverage command run successfully.
- Lockfiles are tracked, .env and .env.* are ignored, and .env.example remains allowed.
- README commands and output paths match actual scripts and build results.

**Risks / documentation:** Avoid declaring scripts before verifying them. Document exact install, dev, build, test, and coverage commands in the root README. Record any environment-specific test permission needs. Do not perform application behavior work before this baseline passes.

**Execution record (branch `feat/step0-typescript-bootstrap`):** Node.js `v26.14.0` and npm `11.21.3` are declared (`.nvmrc`, root `engines`, and `packageManager`). A root npm workspace uses the root `package-lock.json`; package manifests remain in `client/`, `server/`, and `shared/`. Shared is built first to emit `shared/dist/` JS and declarations. Client's existing Vite build emits `client/dist/`; server build emits `server/dist/`.

Verified from the repository root after `npm ci --cache /tmp/red-tetris-npm-cache` on Node.js `v26.14.0` and npm `11.21.3`: `npm run typecheck`, `npm test`, `npm run lint`, `npm run coverage`, `npm run build`, and `npm run clean` all pass. Client tests: 5 passing; server tests: 3 passing. Client coverage: 94.73% statements, 100% functions, 93.33% lines, 50% branches. Server coverage: 100% statements, functions, lines, and branches. The server coverage excludes only the executable `src/main.ts` wiring; exported server behavior is covered. Server tests bind local TCP sockets. `engine-strict=true` rejects unsupported Node/npm versions. The `clean` command was verified to remove generated package builds and coverage. A combined cross-package coverage report is deferred to Step 8.

The follow-up review added npm `engine-strict=true` so the declared Node/npm ranges fail installation when unsupported, a shared port parser with readable invalid-port and listen-error handling, and cleanup of package `dist/` and `coverage/` outputs. The root `lint` command currently runs the existing client ESLint configuration only; server/shared lint configuration is not part of this bootstrap and is not implied by that command. Tests cover port bounds and `EADDRINUSE` reporting.

### Step 1 — Add shared TypeScript protocol types

**Why / dependency:** A and B need compile-time agreement on the frozen socket contract before implementing parallel server/client handlers. The protocol is already frozen, so this step creates types from the existing document rather than reopening it.

**Work:**

- Add types in shared/ for the command names, exact command payloads, acknowledgement success/error envelopes, server notifications, player/piece/spectrum summaries, and game phases/reasons described in docs/protocol.md.
- Keep room and player identity server-associated after join; types must not encourage clients to supply arbitrary room/player identity on later commands.
- Add type fixtures/examples for the documented solo, multiplayer, timing, penalties, host departure, isolation, and late-join cases.
- Share the exported type entry point with server and client packages. Coordinate the client import boundary with B.
- Keep runtime validation in server handlers; TypeScript types are erased and cannot validate incoming network data.

**Acceptance / tests:** The shared package builds/typechecks. Server and client stubs can import the same event and payload types. Fixtures compile, and negative compile fixtures or equivalent checks reject missing fields and invalid event payload shapes. No event name or payload in docs/protocol.md changes.

**Dependencies / risks:** Types can drift from the document if handwritten independently; review each exported type against the corresponding protocol section. Do not add an event solely because a type would be convenient.

**Documentation:** Add package entry-point and type-check commands to the README. Link the shared type definitions to the relevant protocol sections.

**Teammate A execution record (branch `feat/step1-server-protocol-types`):** PR #4 added the shared protocol types, positive examples, and negative compile fixtures. Step 0 connected `server/` to the shared workspace and arranged for shared declarations to build before the server. This step applies the shared `ClientToServerEvents` and `ServerToClientEvents` maps to the server's Socket.IO instance, so server event handlers and emissions will be checked against the shared contract. The client package is owned by Teammate B and was not changed; its import/integration remains B's responsibility. Runtime payload validation remains future server work and is not replaced by these compile-time types.

### Step 2 — Implement and unit-test the server domain classes

**Why / dependency:** The specification requires prototype-based server OOP and at least Player, Piece, and Game classes (PDF IV). These classes support membership and lifecycle orchestration.

**Work:**

- Implement the minimum Player state and room/connection/host/elimination status.
- Implement a Piece descriptor containing the agreed type, round/index, origin (3, 0), and rotation 0. Do not implement shape, rotation, collision, or board logic.
- Implement Game membership, host reference, phase, round ID, winner, and per-round sequence state.
- Keep domain logic independent of Socket.IO and HTTP. Avoid persistence and a generic game framework.

**Acceptance / tests:** Verify prototype-backed instances, identifier validation, duplicate membership rules, isolated state across two games, first host assignment, defensive member views, join order, allowed lifecycle transitions, restart reset behavior, winner validity, and piece descriptor serialization/validation. Test empty and invalid identifiers and documented error codes.

**Dependencies / risks:** Follow the exact descriptor and state rules in the frozen protocol. TypeScript class syntax must compile to normal prototype-backed JavaScript classes.

**Documentation:** Document the server domain exports and responsibilities in the root README or server package README.

**Execution record (branch `feat/step2-server-domain-classes`):** Added prototype-backed `Player`, `Piece`, and `Game` exports under `server/src/domain/`, with a small `DomainError` carrying shared protocol error codes. Tests cover normalized identifiers, duplicate membership, isolated rooms, first host and earliest-joined migration, lifecycle/host checks, winner validity including a multiplayer disconnect/top-out edge case, defensive views, round reset, and piece descriptor validation/serialization. `npm run typecheck`, `npm test --workspace=@red-tetris/server` (16 tests), `npm run coverage --workspace=@red-tetris/server`, and `npm run build` passed on Node.js 26.14.0/npm 11.21.3. Server coverage: 95.23% statements, 100% functions, 96.73% lines, 88.97% branches. The first restricted-sandbox run of existing TCP smoke tests failed with `listen EPERM`; the full server test and coverage commands passed when rerun with local TCP access enabled. No board mechanics, randomizer, persistence, or Socket.IO handlers were added.

### Step 3 — Add room membership, host assignment, and host migration

**Why / dependency:** The spec requires URL-addressed rooms, first-join host assignment, host migration, concurrent rooms, and a lock while a game is running (V.2.1).

**Work:**

- Map each accepted socket join to one named Game and server-assigned player identity.
- Assign the first connected player as host. On host departure, elect the earliest-joined remaining connected player.
- Reject joins during running; admit joins in waiting or over according to the frozen protocol.
- Keep socket membership maps and broadcasts room-scoped. Remove disconnected players and migrate host.
- Enforce host-only permissions on the server.

**Acceptance / tests:** Cover first and later join, same display name in separate rooms, host and non-host leave, multiple-survivor migration, last-player room cleanup, running-room admission rejection, join during over, one socket attempting cross-room membership, duplicate joins, and unauthorized host actions. Assert no cross-room membership/host event leakage.

**Dependencies / risks:** Follow frozen case/trim validation, duplicate-name, empty-room deletion, join-window, and disconnect behavior. Do not trust client-provided identity after join.

**Documentation:** Record the tested behavior and package test command; keep docs/protocol.md unchanged.

**Execution record (branch `feat/step3-room-membership`):** Added Socket.IO `room:join`/`room:leave` handlers and disconnect cleanup, backed by the existing `Game` and `Player` classes. The server assigns player IDs, normalizes room/name input, keeps rooms case-sensitive, returns the current roster, emits join/leave/host notifications only to the matching room, migrates the host to the earliest survivor, deletes empty rooms, and handles request retries by replaying identical acknowledgements or returning `REQUEST_ID_REUSED`. Socket.IO integration tests cover first and later joins, duplicate display names in separate rooms, room event isolation, host/non-host leave, host disconnect migration with multiple survivors, empty-room recreation, duplicate and cross-room joins, malformed room input, missing membership, and request retry/reuse behavior. Existing domain tests cover running-room join rejection, joining in `over`, and host-only start/restart authorization; transport lifecycle commands and running-disconnect winner resolution remain Step 4. `docs/protocol.md` was not changed. On Node.js v26.14.0/npm 11.21.3, `npm run typecheck`, `npm test` (193 tests total), `npm run coverage` (server: 91.88% statements, 90.44% branches, 100% functions, 93.38% lines), `npm run lint`, and `npm run build` passed. Server tests bind loopback TCP sockets, so the final test and coverage runs used local TCP access after the restricted sandbox rejected `listen` with `EPERM`.

### Step 4 — Implement game lifecycle, admission lock, and elimination

**Why / dependency:** Solo and multiplayer rounds, host controls, join locks, elimination, and last-survivor winner selection are required (V.1 and V.2.1).

**Work:**

- Implement waiting, running, and over transitions.
- Accept start only from the current host in waiting; accept restart only from the current host in over.
- Generate a fresh opaque round ID and reset round-scoped player/sequence state on each start or restart. Restart uses currently connected room members, including players admitted while over.
- Handle player:topOut idempotently for the current round. Treat disconnect as elimination during a running round.
- End a multiplayer round when one active player remains; use no_active_players when none remain. Apply the frozen solo_top_out behavior for the single-player case.
- Broadcast game:started, game:restarted, player:eliminated, and exactly one game:over with the frozen payloads.

**Behavior decision matrix (from protocol sections 4, 5.1, 5.2 and 5.6):**

| Command or event | Membership / phase / actor | Expected result |
|---|---|---|
| `game:start` | Not joined | `NOT_IN_ROOM`; no state change or broadcast. |
| `game:start` | Joined, `waiting`, non-host | `HOST_ONLY`; no state change or broadcast. |
| `game:start` | Joined, `waiting`, host | Start a fresh round, activate connected members, acknowledge `{roundId, players}`, and emit one room-scoped `game:started`. |
| `game:start` | Joined, `running` or `over` | `GAME_ALREADY_RUNNING`; no state change or broadcast. |
| `game:restart` | Not joined | `NOT_IN_ROOM`; no state change or broadcast. |
| `game:restart` | Joined, `waiting` or `running` | `GAME_NOT_OVER`; no state change or broadcast. |
| `game:restart` | Joined, `over`, non-host | `HOST_ONLY`; no state change or broadcast. |
| `game:restart` | Joined, `over`, host | Start a fresh round with all currently connected members active, acknowledge `{roundId, players}`, and emit one room-scoped `game:restarted`. |
| `player:topOut` | Not joined or malformed IDs | Return `NOT_IN_ROOM` or `BAD_REQUEST`; do not alter the current round. |
| `player:topOut` | A new event ID while the room is not running | `GAME_NOT_RUNNING`, including a waiting room with no current round ID. |
| `player:topOut` | A new event ID during a running round with a stale/unknown round ID | `ROUND_MISMATCH`; do not alter the current round. |
| `player:topOut` | Current round running, player active | Mark inactive; emit one `player:eliminated`; finish with `last_player` if one active member remains, `solo_top_out` for a solo top-out, or `no_active_players` if a multiplayer round has none. Otherwise keep running. |
| `player:topOut` | Same event ID already accepted in that round | Replay success without another elimination or game-over event, including after the round ends. |
| `player:topOut` | A new event ID for a player already inactive in that running round | `PLAYER_NOT_ACTIVE`; do not emit another elimination or game-over event. |
| `room:leave` or disconnect | `running` | Remove the member, emit membership/host changes, then finish with `last_player` if one active member remains or `no_active_players` if none remain. A departure is not a solo top-out. |
| `room:leave` or disconnect | `waiting` or `over` | Remove the member and apply host migration; do not emit `game:over`. |

For every command, retrying an identical `requestId` replays the original acknowledgement without repeating events; reusing it for different command data returns `REQUEST_ID_REUSED`.

**Acceptance / tests:** Test solo and multiplayer start, non-host/duplicate start rejection, running join rejection, join while over, host-only restart, fresh round IDs, active-state reset, repeated top-out, stale-round top-out rejection, disconnect and leave elimination, one-survivor winner, no-active-player result, solo top-out, and exactly one game:over per round. Game's existing domain tests verify sequence reset; spectrum relay counters are introduced and tested in Step 6, while the client resets its spectrum state on the start/restart events per the protocol.

**Dependencies / risks:** Use the frozen rules for roster, disconnect, winner reason, and solo top-out. Keep room membership after a top-out so eliminated players can spectate until game:over.

**Documentation:** Keep README lifecycle descriptions aligned with the tested state transitions and event names.

**Execution record (branch `feat/step4-game-lifecycle`):** Added the `game:start`, `game:restart`, and `player:topOut` Socket.IO commands with server-side membership, host, phase, round, and ID validation. Start/restart use injected opaque round IDs, reset connected players through the existing `Game` transitions, acknowledge the active roster, and emit room-scoped lifecycle events. Top-out acknowledgements are deduplicated by player and round: a repeated accepted `eventId` succeeds without another broadcast, while a new event ID from an inactive player returns `PLAYER_NOT_ACTIVE`. Waiting-phase top-out returns `GAME_NOT_RUNNING` before any round mismatch check. Round completion is decided synchronously when membership changes; graceful leave emits its completion event after the socket leaves and membership/host notifications are sent. `Game.roundPlayerCount` preserves the original round size when deciding whether a top-out was solo. Added protocol-derived tests for waiting-phase top-out, duplicate and new event IDs before and after game over, and the existing lifecycle cases. `docs/protocol.md`, shared types, and client code were not changed. On Node.js v26.14.0/npm 11.21.3, the room test file passed (11 tests), `npm run typecheck`, `npm run lint`, `npm run build`, and server coverage passed. Server coverage: 93.65% statements, 91.92% branches, 100% functions, and 94.73% lines. The first restricted-sandbox test attempt was blocked by `listen EPERM`; successful tests and coverage used loopback TCP access.

**Review follow-up:** Top-out now replays success only for an event ID already accepted in the same round; a new event ID from an inactive player returns `PLAYER_NOT_ACTIVE`. New top-out reports check the running phase before the round ID so a waiting room returns `GAME_NOT_RUNNING`. The round result is decided before awaiting `socket.leave()` and emitted afterward. These are server behavior clarifications covered by regression tests; the frozen protocol was not changed.

### Step 5 — Provide one room-scoped deterministic piece sequence

**Why / dependency:** All players in a room must receive the same pieces at the same positions and coordinates even when requests occur at different times (V.2.2).

**Work:**

- Generate and cache one sequence per Game round; do not maintain a queue cursor per player.
- Implement piece:request with roundId, fromIndex, and count exactly as specified by the frozen protocol.
- Extend the sequence as needed and return identical cached descriptors for repeated indices.
- Bound each room-round sequence to 4,096 pieces and expose an O(1) piece-count read so request validation does not copy the sequence.
- Reject a piece request from an eliminated player with `PLAYER_NOT_ACTIVE`.
- Start a fresh sequence on each round. Choose a minimal randomizer; the PDF does not require a 7-bag or cross-round seed.

**Acceptance / tests:** Cover requests from multiple players at different times and orders, partial/overlapping batches, sequence extension, invalid counts/indices/rounds, the 4,096-piece boundary, inactive-player rejection, sequence reset on restart, and isolation between rooms. Assert identical descriptors by index and that rejected requests do not extend the sequence.

| Input/state | Expected result |
|---|---|
| Socket has no room membership | `NOT_IN_ROOM`; no sequence is created. |
| Payload is not an object, `roundId` is empty/invalid, `fromIndex` is not a non-negative safe integer, or `count` is not an integer from 1 through 16 | `BAD_REQUEST`; no sequence is changed. |
| Valid request while the room is not `running` | `GAME_NOT_RUNNING`. |
| Valid request in a running room with a stale or unknown `roundId` | `ROUND_MISMATCH`; no sequence is changed. |
| Current round, inactive player | `PLAYER_NOT_ACTIVE`; no sequence is changed. |
| Current round, active player, valid range, and `fromIndex` no more than 64 beyond the current cached end, with end at or before index 4,095 | Extend through `fromIndex + count - 1` if needed; acknowledge exactly that range using cached descriptors. |
| Current round, active player, but `fromIndex` is more than 64 past the current cached end, arithmetic is unsafe, or requested end exceeds 4,096 pieces | `BAD_REQUEST`; no sequence is changed. |

The frozen protocol requires rejecting an “unreasonably far” index but does not set a numeric threshold. The 64-index lookahead and 4,096-piece per-round cap are server resource limits chosen for this implementation, not additional PDF requirements. A 4,096-piece cap gives a finite bound even when a client repeatedly requests at the permitted lookahead boundary.

**Dependencies / risks:** No board or random shape mechanics belong on the server. Do not impose cross-round deterministic seeding absent a shared decision.

**Documentation:** Explain the sequence service entry point and verified request examples; do not alter docs/protocol.md.

**Execution record (branch `feat/step5-piece-sequence`, stacked on Step 4):** Added `piece:request` with membership, phase, round, payload, lookahead, and absolute 4,096-piece limit validation. Inactive players receive `PLAYER_NOT_ACTIVE`. The handler extends the existing per-round `Piece` cache and returns the same immutable descriptor by index to every active room member. `Game.pieceCount` reads the cache length without a defensive array copy; the existing defensive `pieceSequence` view remains unchanged. Start/restart clear the cached sequence. Tests cover the protocol's two-player timing example, overlapping requests, the lookahead and absolute cap boundaries, inactive-player rejection, malformed/stale requests, room and round isolation, restart, and the #23 top-out regressions. The root README documents the request and implementation resource limits. `docs/protocol.md`, shared types, and client code were not changed. Verification on the stacked local branch: Node.js 26.14.0/npm 11.21.3; `npm run typecheck`, `npm run lint`, `npm test` (262 client and 32 server tests), `npm run build`, `npm run coverage`, and `git diff --check` passed. Client coverage: 100% statements/functions/lines/branches. Server coverage: 93.65% statements, 92.24% branches, 98.64% functions, and 95.11% lines. Integration tests and coverage used loopback TCP access after the sandboxed test attempt could not bind listeners.

### Step 6 — Relay spectra and route penalty lines

**Why / dependency:** The client displays a real-time 10-column opponent spectrum and sends line-clear events; the server relays spectra and routes n minus 1 indestructible lines to opponents (V.1 and V.2.2).

**Work:**

- Validate a spectrum as exactly ten integer heights from 0 through 20, with increasing per-player/per-round sequence numbers.
- Relay accepted spectrum updates to other room members, excluding the sender. Ignore stale sequence numbers and reset sequence state on each round.
- Validate opaque IDs as 1–64 characters, including `roundId` and top-out/line-clear `eventId`, and validate line-clear counts, round identity, and active sender.
- Retain at most 4,096 distinct line-clear event IDs per player per round; replay accepted IDs even at the limit, and reject new IDs after the cap. This aligns the cache bound with Step 5's piece cap and is an implementation safeguard, not a protocol limit.
- Bound the socket-connection request acknowledgement cache at 16,384 unique request IDs. Keep accepted entries for the lifetime of the socket so the frozen request-ID replay/reuse behavior remains intact; reject new IDs after the cap, and store a digest of the canonical payload rather than retaining the payload text. This connection quota is an implementation safeguard, not a protocol limit.
- Compute max(0, n - 1); a one-line clear emits no penalty event.
- Send penalty:received only to active opponents, never the sender or eliminated players. Deduplicate repeated clear IDs. The client owns row insertion.

**Acceptance / tests:** Cover valid and malformed spectra, stale and newer sequences, sender exclusion, room isolation, round resets, line counts 1–4, zero-penalty behavior, opponent targeting, eliminated recipients, stale rounds, invalid senders, 64-character ID boundaries, per-player line-event caps, duplicate-event replay at the cap, and the per-socket request-cache cap without evicting old request IDs. Verify that one player's line-event quota does not consume another player's quota and that new commands are rejected only after the socket cache fills.

| Event and state | Expected result |
|---|---|
| Either command from a socket without membership | `NOT_IN_ROOM`; no room state changes. |
| Missing/invalid `requestId`, `roundId`, `sequence`, or `eventId` | `BAD_REQUEST`; no state changes. |
| Spectrum has anything other than ten integer heights in 0–20 | `INVALID_SPECTRUM`; no update or relay. |
| Line-clear count is not an integer from 1 through 4 | `INVALID_LINE_COUNT`; no event is recorded or penalty sent. |
| Structurally valid event outside a running round | `GAME_NOT_RUNNING`. |
| Running round but stale/unknown `roundId` | `ROUND_MISMATCH`; no update or penalty. |
| Current-round spectrum sequence is equal to or below the player's last accepted sequence | Success `{ ignored: true }`; do not relay. |
| Current-round spectrum sequence is newer | Store sequence and relay payload to other room members, excluding sender; success data is empty because accepted-update data is unspecified by the protocol. |
| New current-round spectrum or line-clear event from an eliminated member | `PLAYER_NOT_ACTIVE`; no relay or penalty. |
| Current-round line-clear event ID was already accepted for this player | Return its original `{ penaltyCount }`; do not send another penalty, even if a retry uses a different request ID or arrives after elimination/game-over in that same round. |
| New line-clear count is 1 | Store event and return `{ penaltyCount: 0 }`; send no penalty event. |
| New line-clear count is 2–4 | Store event and return `{ penaltyCount: count - 1 }`; send that many indestructible rows to every other active room member, never sender/eliminated members. |

Both commands validate membership and required payload shape first. Spectrum updates then require a running phase, current round, and active player. Line clears validate count, then check phase, round, and active player; a previously accepted event ID in the current round returns its stored result before phase/active checks, including after that round ends. Count is validated before deduplication. This preserves retry behavior without repeating a penalty.

**Dependencies / risks:** The server accepts the client-reported line-clear/top-out facts according to the frozen protocol; it does not reproduce board state to adjudicate them. Do not calculate the spectrum or insert rows server-side.

The frozen contract requires request-ID replay for the socket connection but does not state a retention quota, opaque-ID maximum beyond `requestId`, or per-round line-event quota. The implementation limits (16,384 unique command IDs per socket and 4,096 line-clear IDs per player per round) preserve replay for all accepted IDs while bounding retained state. The existing `BAD_REQUEST` code reports limit exhaustion; no shared types or frozen protocol text are changed.

**Documentation:** Document only tested server relay behavior and link to the protocol payload sections.

**Execution record (branch `feat/step6-spectrum-penalties`, stacked on Steps 4–5):** Retained the lifecycle and bounded shared piece-sequence behavior while adding spectrum relay and `max(0, count - 1)` penalty routing. Server opaque identifiers accept 1–64 characters. The per-socket command replay cache is bounded at 16,384 distinct request IDs without evicting accepted IDs; stored fingerprints are SHA-256 digests rather than payload strings. Per-player/per-round line-clear event history is capped at 4,096 IDs, with accepted duplicate IDs replaying the original result even at capacity. New commands/events beyond these implementation limits receive `BAD_REQUEST`; the frozen protocol and shared types were not changed. Tests cover ID length, replay at each cap, cache overflow, per-player quota isolation, spectrum validation/relay, line counts and recipient targeting, inactive players, and inherited lifecycle/piece behavior. `README.md` and this plan document the limits as implementation choices. On Node.js 26.14.0/npm 11.21.3, `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test` (262 client and 39 server tests), `npm run build`, `npm run coverage`, and `git diff --check` passed. Client coverage: 100% statements, branches, functions, and lines. Server coverage: 94.87% statements, 93.8% branches, 98.73% functions, and 95.92% lines. Server integration tests and coverage used loopback TCP access.

### Step 7 — Connect Socket.IO to HTTP and serve the SPA

**Why / dependency:** The server must run an asynchronous Socket.IO event loop and serve index.html, bundle.js, and static assets over HTTP (V.2.2–V.2.3).

**Work:**

- Serve the built client entry and assets from the output path agreed with B.
- Return the SPA entry for root and non-static paths so the client can validate valid and invalid room/player URLs and support direct navigation and refresh.
- Serve real static assets with correct content types; return a genuine 404 for a missing file whose extension identifies a built asset instead of the SPA HTML.
- Register socket handlers that validate untrusted payloads and delegate to domain/services. Keep HTTP, transport, and domain responsibilities separate.
- Start and stop HTTP and Socket.IO cleanly; use the package's documented host/port configuration without committing secrets.

**Acceptance / tests:** Fetch root and nested room/player routes and verify the HTML references a real built bundle. Fetch bundle and an added static asset successfully; verify a missing asset with a recognized build-file extension returns 404. Confirm dotted names without a recognized asset extension, encoded slashes, malformed percent text, and invalid URL shapes receive the SPA entry so the client can render its route result. Exercise Socket.IO connect/join/leave/lifecycle with two isolated rooms. Check malformed commands receive the frozen error envelope and do not mutate or broadcast state. Verify the server starts/stops without hanging handles.

**Dependencies / risks:** Coordinate the exact client output directory with B. A missing path whose final segment has a recognized asset extension is treated as a missing asset; route values ending in those extensions therefore cannot use the SPA fallback. Do not serve source maps, environment files, dependency directories, or secrets unintentionally.

**Documentation:** Update root README with package commands, supported runtime, served paths, and route format after verifying them.

**Execution record (branch `server/step7-http-spa`, including PR review fixes):** Kept the existing typed Socket.IO room handlers attached to the same HTTP server and added serving for the Vite build in `client/dist/`, resolved relative to the server module in both source and compiled layouts. Root and non-static paths serve `index.html` so the client can validate route params and show its invalid-address screen; existing build files are served with extension-based content types, while missing files with known asset extensions return 404 and an absent build returns 503. Encoded slashes and malformed percent text are preserved for client route handling; no path value is used as a static path unless it resolves safely within the build directory. Only GET/HEAD are accepted. Static lookup refuses dotfiles, `node_modules`, and `.map` files. HTTP tests cover root/direct navigation, dotted names, a room named `assets`, encoded slashes, malformed percent text, wrong-shape and overlong URLs, JS/SVG assets, missing assets, blocked files, methods, and missing build output. Existing Socket.IO integration tests cover isolated rooms, lifecycle notifications, and malformed commands. Updated the root README with the production command and served paths. Final verification on this branch: `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test` (355 client and 46 server tests), `npm run build`, `npm run coverage`, and `git diff --check` all passed. Client coverage: 99.78% statements, 99.61% branches, 100% functions, and 100% lines; server coverage: 93.79% statements, 92.83% branches, 95.55% functions, and 95.75% lines. A production smoke check served `/health`, root and invalid/edge-case client paths (`/red/J.Doe`, `/assets/Alice`, `/a%2Fb/alice`, `/red/100%`, `/red`, `/one/two/three`), and the actual hashed JS/CSS files from `client/dist/` with HTTP 200; `/assets/missing.js` returned 404. The server process stopped after the check.

### Step 8 — Complete integration and coverage verification

**Why / dependency:** The PDF requires at least 70% statement, function, and line coverage and 50% branch coverage (IV and V.2.5). The work split assigns server tests to A and client tests to B.

**Work:**

- Run clean install, typecheck, builds, server/client tests, and the combined project coverage report.
- Add/fix server unit and integration tests for transport failures, malformed payloads, absent membership/room, repeated requests, stale rounds, unauthorized host actions, disconnects, duplicate identities, and room isolation.
- Exercise a two-room multiplayer fixture spanning membership, shared pieces, host migration, admission lock, spectra, penalties, elimination, and game-over. Exercise solo start/top-out/restart.
- Coordinate contract-level integration tests with B. Fix implementation mismatches without editing the frozen protocol unless both teammates agree to a change.
- Review uncovered branches that represent required behavior; do not exclude required code or weaken thresholds to inflate coverage.

**Acceptance / verification:** All documented install/typecheck/build/test commands pass from a clean checkout on the declared runtime. The combined project report meets the required thresholds. Record actual commands and metrics. No mandatory protocol scenario remains untested.

**Dependencies / risks:** Client/server package scripts may produce separate coverage reports; the project must also report a combined result that represents all application source. Keep the root README and this plan accurate.

**Documentation:** Record verified commands and final coverage in the README or CI output. Update this plan's execution log only after each check is actually run.

**Execution record (branch `server/step8-integration-coverage`):** Added a real Socket.IO client/server integration fixture covering two isolated rooms, first-host assignment, membership broadcasts, shared indexed pieces requested at different times, room-scoped spectrum relay, one-line/no-penalty and two-line/one-penalty behavior, late-join rejection, host migration on disconnect, top-out/elimination and winner notification, rejoining after game over, plus solo start/top-out/restart. The fixture uses deterministic IDs and piece types and does not change `docs/protocol.md`. Added JSON coverage summaries for client/server and a root script that combines source totals and fails below the official thresholds; CI continues to run the root coverage command. Updated the README's coverage description.

Verified after `npm ci` with Node.js `v26.14.0` and npm `11.21.3`: `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test`, `npm run coverage`, `npm run build`, and `git diff --check` all passed. Tests: 455 client and 48 server. Client coverage: 99.67% statements, 99.38% branches, 100% functions and lines. Server coverage: 93.79% statements, 92.83% branches, 95.55% functions, and 95.75% lines. Combined coverage: 96.96% statements (1117/1152), 98.53% functions (268/272), 97.97% lines (965/985), and 95.88% branches (675/704), above PDF V.2.5's thresholds. A source audit found the client uses `this` only in custom Error subclasses (the PDF IV exception) and found no table, canvas, or SVG elements in client source. The client is organized as a single React SPA per V.2.3. Automated suites and the real-socket fixture passed; a manual multi-browser peer-evaluation session was not run.

**PR #31 review follow-up:** Fixed the integration test's missing protocol type import, and `server` typecheck now also compiles `src/integration.test.ts` through `tsconfig.integration-test.json`. Moved the blue-room membership observer ahead of red-room joins so it can detect an actual cross-room broadcast, and replaced 2-second negative listeners with short observers that remove themselves. Removed assertions against known null/deterministic values; restart now compares against the active round ID, and elimination checks the actual eliminated player's ID. Re-ran the full CI sequence on the review branch: typecheck (including the integration test), lint, client format check, all 455 client and 48 server tests, coverage (combined 96.96/98.53/97.97/95.88%), build, and `git diff --check` all passed. Loopback tests required local TCP access after the restricted sandbox returned `EPERM`.

**Peer-evaluation record:** The earlier Step 8 execution note above predates Teammate B's completed [peer-evaluation checklist](peer-evaluation-checklist.md). That checklist records the PDF IV/V/VII requirements as passed, including the real-server multiplayer fixtures, manual two-tab spectrum and refresh checks, solo and concurrent-room scenarios, and the manual multi-tab functional pass. It was checked on 2026-12-21 and includes its own quality-gate commands and metrics. This supersedes the earlier “manual multi-browser peer-evaluation session was not run” note; it records Teammate B's check, not a new manual run by Teammate A.

## Requirement traceability

| Requirement | Official source | Teammate A coverage |
|---|---|---|
| Full-stack JavaScript, latest version; TypeScript permitted | PDF IV, p. 5 | Step 0 compiler/runtime target; all server source TypeScript compiling to JavaScript |
| Prototype-based server OOP; Player, Piece, Game | PDF IV, p. 5 | Step 2 and prototype/runtime tests |
| Browser client/server using HTTP and Socket.IO; asynchronous server | PDF V.2, pp. 7–8 | Steps 0 and 7 |
| Clear responsibilities and agreed network protocol | PDF V.2.2, p. 8; work split Phase 0 | Step 1 types derived from frozen protocol; Steps 3–7 |
| Serve index, bundle, and static assets | PDF V.2.2, p. 8 | Step 7 |
| URL room/player identity, host, migration, and no mid-round joins | PDF V.2.1, p. 8 | Steps 1, 3, and 4; client URL parsing is B-owned |
| Solo play; multiplayer last-survivor win; concurrent games | PDF V.1, p. 7 and V.2.1, p. 8 | Steps 2–4 and 8 |
| Same pieces and spawn coordinates for all players | PDF V.2, p. 7 | Steps 1, 2, and 5 |
| Server player/game management and piece distribution | PDF V.2, p. 7 | Steps 2–5 |
| Ten-column spectrum relay; spectrum calculation | PDF V.1, p. 7 and V.2.2, p. 8 | Step 6 relay by A; calculation/rendering by B |
| n cleared lines cause n minus 1 penalty rows to opponents | PDF V.1, p. 7 | Step 6 routes count; B inserts rows |
| No required scoring or persistence | PDF V.1–V.2, pp. 7–8 | Explicitly excluded from mandatory steps |
| Coverage thresholds | PDF IV, p. 5 and V.2.5, p. 10 | Steps 0 and 8; overall project gate |
| No committed credentials or environment secrets | PDF V.2.5, p. 10 | Step 0 and root .gitignore |
| A's optional score/persistence/leaderboard/mode assignment | Work split Bonus Part Division; PDF VI, p. 11 | Deferred until every mandatory step is complete |

## Decisions deliberately left open

- The PDF does not mandate a piece randomizer or cross-round seed. Step 5 chooses a minimal implementation that guarantees same-round index stability.
- TypeScript module format, build/watch tooling, test runner, and package-to-package linking must be selected in Step 0 after verifying compatibility with the chosen React/client toolchain and Node runtime.
- The frozen protocol already resolves wire event and payload ambiguities. Do not reopen those decisions during implementation.
- Scoring, persistence, leaderboards, and room modes are optional bonus work, not mandatory requirements.


## Deferred bonus track — Teammate A

These steps are optional and outside the mandatory delivery. Start them only after all mandatory client and server requirements work end to end, peer-evaluation scenarios pass, and required coverage thresholds are met. Keep bonus implementation on separate feature branches. The PDF (VI) suggests scoring, persistence, and modes such as invisible pieces or increased gravity; it does not prescribe formulas, storage technology, API shapes, or mode rules. The work split assigns backend score calculation/validation, persistence, leaderboard endpoints, and room-level mode configuration to A. B owns scoring UI and client-side mode behavior.

### Bonus A1 — Agree bonus rules and the client/server contract

**Why / dependency:** Scoring and modes cross the client/server boundary. The mandatory wire contract is frozen, so agree and document bonus behavior before implementing either side.

**Work:**

- With B, define the score formula, contributing gameplay facts, who computes each fact, and how A validates submitted or derived scores. Do not infer a formula from mandatory rules.
- Agree how a score is associated with a player and round, how duplicate or late submissions behave, and what identity can be trusted. A URL player name is not authentication.
- Define the leaderboard scope and response shape, including stable ordering for ties. Choose the smallest query surface the client needs.
- Agree supported mode identifiers/settings, defaults, bounds, selection permission and timing, and how selected settings reach B at round start. The PDF's examples are optional.
- Record bonus-only event or payload additions as a jointly reviewed protocol change and update shared types and fixtures with B. Do not change the frozen mandatory contract unilaterally.
- Choose persistence only after checking supported Node and deployment constraints. Do not add authentication or deployment infrastructure without a reason and agreement.

**Acceptance / tests:** Both teammates can implement compatible stubs from fixtures covering a completed round, invalid score, duplicate submission, equal-score ordering, empty leaderboard, invalid mode settings, and mode settings in the round-start message. Mandatory fixtures remain unchanged unless both approve a versioned extension.

**Dependencies / risks:** Requires Step 8 and B's participation. Formula, identity policy, endpoint, mode rules, and storage choice are open decisions, not official requirements. Do not start implementation while these or wire changes are unsettled.

**Documentation:** Record accepted bonus rules and protocol changes in jointly owned protocol/type docs, linked from this plan. Keep mandatory and bonus behavior distinct.

**Execution record (PR #33):** Teammate B reviewed and approved the score formula and trust model, completed-run identity, JSON storage, leaderboard query/order, and `classic`/`increased_gravity` mode decisions. The accepted bonus-only wire contract is frozen in section 9 of [docs/protocol.md](protocol.md), with the rationale in [docs/bonus-contract-proposal.md](bonus-contract-proposal.md) and types/positive/negative fixtures in `shared/`. Mandatory protocol sections 1–8 remain unchanged. This completes Bonus A1 and unblocks A2; A2 implements score calculation and persistence only, while leaderboard and mode runtime behavior remain for A3/A4.

### Bonus A2 — Calculate, validate, and persist round scores

**Why / dependency:** Implements A's assigned score handling and cross-session persistence after A1 settles scoring and submission rules.

**Work:** Calculate each accepted line-clear award and the running round score on the server from the validated 1–4 line count; the client never supplies a score total. Make accepted `eventId` retries replay the original score acknowledgement without awarding twice. When a round ends, enqueue one record for every player in the round, including zero-score and disconnected/top-out players, using the agreed local JSON file and `RED_TETRIS_SCORE_FILE` override. Do not await persistence before notifying clients that the round ended. Serialize writes and atomically replace the file. Retain at most the 50 highest individual results by the leaderboard order (score descending, then completion time, round ID, and player ID ascending); a lower-ranked result may be dropped when the store is full. The embeddable `createGameServer()` factory uses memory by default, while the production entry point explicitly uses JSON storage. Keep the storage boundary small and server-owned.

**Acceptance / tests:** Test all four awards and their `n - 1` penalties; malformed counts; duplicate event IDs with the original acknowledgement and no repeated event; stale rounds and inactive senders; round reset; duplicate display names; zero-score, top-out, and disconnect records; persistence across store instances/process restarts on the same filesystem; serialized writes and atomic replacement; top-50 retention by the leaderboard comparator, including a lower-score non-eviction and tie-breaking at the boundary; test-factory defaults that never write to the production file; a never-settling storage operation while mandatory `game:over` still arrives; and `score:updated` room isolation. Mandatory behavior remains unaffected when bonus scoring is unused.

**Dependencies / risks:** Bonus A1 and Step 8. Do not hard-code an unreviewed database or treat URL names as verified accounts.

**Documentation:** Document the score semantics, default and configured file path, filesystem durability limit, and non-authenticated identity model in the protocol rationale and root README. Keep the data file ignored and never commit secrets.

**Execution record (branch `server/bonus-a2-score-persistence`):** Froze the jointly accepted Bonus A1 choices in protocol section 9 and relabeled the proposal rationale as accepted; sections 1–8 remain unchanged. Added server-side 100/300/500/800 score awards from validated line-clear counts, room-wide `score:updated`, full original acknowledgements on idempotent clear retries, per-round reset, and atomic serialized JSON persistence for every player's result, including zero-score/disconnected/top-out players. JSON storage retains the top 50 results by leaderboard order; `createGameServer()` defaults to in-memory storage while production startup explicitly uses the ignored `server/data/scores.json` or `RED_TETRIS_SCORE_FILE`. Round-end notifications do not await storage. Added regression coverage for a never-settling store, default test-store isolation, room-scoped score updates, and top-50 retention/pruning. Updated README, protocol rationale, and the shared A2 transport types.

Verified on Node.js `v26.14.0` and npm `11.21.3`: `npm ci` (previously, with an unchanged lockfile), `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test`, `npm run coverage`, `npm run build`, and `git diff --check` passed. Tests: 665 client and 63 server. Client coverage: 99.74% statements, 99.31% branches, 100% functions and lines. Server coverage: 93.62% statements, 91.64% branches, 95.72% functions, and 95.49% lines. Combined coverage: 96.98% statements, 95.41% branches, 98.61% functions, and 97.91% lines; all exceed the required thresholds. The required peer-evaluation scenarios are recorded as passed in `docs/peer-evaluation-checklist.md`: fixtures 1–8 against the real server, multi-tab manual checks for the listed room/game flows, and a manual reload-during-round check. This is Teammate B's documented 2026-12-21 run; no new peer session was conducted for Bonus A2.

### Bonus A3 — Expose a persistent leaderboard

**Why / dependency:** Delivers A's assigned query surface using records from A2.

**Work:** Implement the agreed public `GET /leaderboard.json?limit=10` route using the injected `ScoreStore`. Accept one decimal integer `limit` from 1 through 50, defaulting to 10; reject missing-value, malformed, out-of-range, fractional, or repeated `limit` values with the agreed typed HTTP 400 body. Sort using the A2 leaderboard comparator (score descending, then completion time, round ID, and player ID ascending), return no more than the requested number, and expose only player name, score, completion time, and mode. Return an empty list for an empty store and the agreed generic typed HTTP 500 body on read failure. Keep the route independent of room membership and ahead of SPA/static fallback handling. No leaderboard UI work belongs here; client display remains B-owned.

**Acceptance / tests:** Test empty storage and default limit; ordering and every tie-breaker; valid limits 1 and 50 and a store with more than 50 rows; malformed, empty, zero, negative, fractional, out-of-range, and repeated limits; persisted results after constructing a new score-store/service instance; and read failures that do not leak storage paths or exception text. Check status, JSON content type, exact response fields, and bodies. Check that `HEAD` returns the route status and content type without a body, and that `/leaderboard.json` takes precedence over a same-named built static file. Re-run mandatory score/game tests to protect A2 behavior.

**Dependencies / risks:** Bonus A1 and A2. Use the jointly agreed transport, scope, tie order, and bounds.

**Documentation:** Add endpoint/event and request/response examples to agreed API/protocol docs and the root README.

**Execution record (branch `server/bonus-a3-leaderboard`):** Added public `GET /leaderboard.json` handling ahead of static-file/SPA fallback, using the injected A2 `ScoreStore` and existing shared leaderboard response types. The route defaults to 10 entries; accepts one integer limit from 1 through 50; rejects malformed, empty, out-of-range, fractional, and repeated values; uses the shared score/time/round/player comparator; returns only the agreed public fields; and hides storage errors behind the frozen generic 500 response. Added tests for empty results, static-route precedence, ordering and ties, default/1/50 limits, an over-50 store result, invalid queries, JSON persistence through a newly created store instance, read failures, and `HEAD`. Documented the endpoint and response in the root README; section 9.3 of the frozen protocol and shared types were already complete, so neither changed.

Verified on Node.js `v26.14.0` and npm `11.21.3`: `npm ci` passed (283 packages, 0 vulnerabilities; npm printed an install-script allowlist warning for esbuild, but typecheck/tests/build all ran successfully); `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test`, `npm run coverage`, `npm run build`, and `git diff --check` passed. Tests: 685 client and 72 server. Client coverage: 99.75% statements, 99.32% branches, 100% functions and lines. Server coverage: 93.71% statements, 91.73% branches, 95.83% functions, and 95.51% lines. Combined coverage: 96.98% statements, 95.41% branches, 98.63% functions, and 97.89% lines.

### Bonus A4 — Configure and propagate room game modes

**Why / dependency:** A owns room-level configuration; B owns visual and gameplay effects. Both need one shared mode description.

**Work:** Implement server validation and the agreed permission/lifecycle rules; freeze settings at the agreed point and include them in the round-start notification; put mode identifiers/settings in jointly maintained shared types; reject unknown or invalid settings; retain mandatory default behavior when no mode is selected. Do not implement board mechanics on the server.

**Acceptance / tests:** Test defaults, supported modes and bounds, unknown/invalid values, unauthorized or mistimed changes, identical settings for room members, room isolation, and default behavior. Coordinate an integration fixture with B that confirms the client receives and applies the setting.

**Dependencies / risks:** Bonus A1 and Step 8. Invisible pieces and increased gravity are PDF examples, not required features. Any protocol change needs both teammates' agreement.

**Documentation:** Document modes, defaults, validation, selection timing, and shared payload. Client effects belong in B's plan/docs.

**Execution record (branch `server/bonus-a4-room-modes`):** Implemented server-side `Game.mode`, defaulting each room to `classic`, and host-only mode selection in `waiting` or `over`. Runtime mode payloads are checked against the frozen `classic`/`increased_gravity` union; rejected requests preserve room state and emit no broadcast. Room join acknowledgements, mode-change broadcasts, start/restart acknowledgements and notifications carry the selected mode. The round score snapshot retains that mode for the existing leaderboard record. Shared bonus types and protocol section 9.4 were already frozen, so neither changed. Server integration tests cover default mode, supported mode selection, late joins, host rejection, invalid values, running-phase rejection, room isolation, restart behavior, score persistence, and no mutation/broadcast on rejected changes. Updated the root README. The client still owns and must separately implement/apply the 250 ms interval; this server PR does not claim client-side mode integration is complete.

**Execution record (issue #62):** Extended the server mode validator to accept the already-frozen `score_rush` mode. The server tracks each player's line count and scores from the pre-clear level, ignores repeated clear event IDs, and resets score/level state on restart. Multiplayer Score Rush evaluates the remaining active player's score after every top-out, departure, and accepted clear; top-out players remain eligible, while leavers are excluded. When no players remain active but connected members remain, the highest score wins with the last-eliminated tie-breaker. A solo round still ends with `solo_top_out`. `Game.finishRound` accepts `highest_score` only for a multiplayer Score Rush round and a member winner. Shared types and protocol section 9.5 were already frozen, so neither changed. Added domain and Socket.IO tests for level boundaries, duplicate clear IDs, chase continuation, score-update-before-game-over ordering, a topped-out winner, departure forfeiture, and restart reset. Updated the README with the server-side lifecycle behavior.

Verified on Node.js `v26.14.0` and npm `11.21.3`: `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm test`, `npm run coverage`, `npm run build`, and `git diff --check` passed. Tests: 685 client and 76 server. Client coverage: 99.75% statements, 99.32% branches, 100% functions, and 100% lines. Server coverage: 93.73% statements, 91.66% branches, 95.96% functions, and 95.63% lines. Combined coverage: 96.95% statements, 95.34% branches, 98.65% functions, and 97.92% lines. Server tests print the expected failure log from the existing storage-failure test while the suite passes.

### Bonus A5 — Verify bonus integration without weakening the mandatory gate

**Why / dependency:** Bonus features must not regress mandatory behavior or lower its quality bar.

**Work:** Run mandatory install, typecheck, lint, test, build, integration, and coverage checks with bonus checks; exercise score-to-storage-to-leaderboard and mode-selection-to-round-start flows; test storage outage, malformed messages, retries, room isolation, and rounds ending before score recording; keep bonus changes on their feature branch until the mandatory gate passes.

**Acceptance / verification:** Mandatory and bonus checks pass on the declared runtime, required coverage thresholds remain met, cross-package fixtures pass, and the default game is unchanged when bonus features are unused. Record actual commands and results before proposing merge.

**Dependencies / risks:** A2–A4 and B's matching client work. Bonus-only tests do not prove mandatory scenarios still pass.

**Documentation:** Record verified bonus setup, commands, and coverage without replacing or weakening the mandatory execution record.
