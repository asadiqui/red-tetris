# Red Tetris

Red Tetris is a two-person project to build a browser-based multiplayer Tetris game with JavaScript, Node.js, HTTP, and Socket.IO. The [official specification](en.subject.pdf) defines the requirements, and [docs/work-split.md](docs/work-split.md) records ownership.

## Project status

The project is not yet a playable game. The client remains a placeholder. The server now supports room join/leave, membership notifications, host assignment/migration, and the sample `server/ping` event, but start/restart Socket.IO commands, game-over orchestration, piece generation/distribution, spectrum relay, and penalties remain unimplemented. Its HTTP handler still serves the bundle or falls back to `index.html` for other paths. The shared client/server contract in [docs/protocol.md](docs/protocol.md) is frozen by team agreement. Teammate A's sequenced work is tracked in [docs/teammate-a-implementation-plan.md](docs/teammate-a-implementation-plan.md).

## Repository layout

- `src/server/` — Node HTTP/Socket.IO server and server domain classes.
- `src/client/` — React/Redux browser entry and client code.
- `test/` — Mocha unit and integration tests.
- `package.json`, `package-lock.json`, and root config files — shared app scripts and build/test configuration.
- `index.html`, `webpack.config.js`, and `build/` — browser entry and SPA bundle output.
- `params.js` — local server host and port configuration.
- `docs/` — project protocol, work split, and Teammate A implementation plan.
- `en.subject.pdf` — authoritative project specification.

## Setup and development

Install the locked dependencies from the repository root:

```sh
npm ci
```

Run the server and client development processes in separate terminals:

```sh
npm run srv-dev
npm run client-dev
```

The server defaults to `http://0.0.0.0:3004`; the webpack development client uses port `8080`.

For production-style builds, run:

```sh
npm run srv-dist
npm run client-dist
node dist/server/main.js
```

The client bundle is written to `build/bundle.js`; the server transpilation is written to `dist/`.

## Tests, coverage, and lint

Run from the repository root:

```sh
npm test
npm run coverage
npm run eslint
```

From the consolidated root, a clean `npm ci` succeeds, all 21 tests pass, and both production-style builds succeed. Coverage across `src/` is 98.33% statements, 82.93% functions, 98.33% lines, and 88.70% branches. The server room registry/event modules and domain modules have 100% statements, functions, and lines. ESLint exits with no errors and 66 inherited starter warnings; the new room modules add no warnings. The compiled server smoke check returned 200 for `/`, `/bundle.js`, and `/red/alice`; `/missing.png` still incorrectly receives the SPA HTML with 200.

The Step 0 starter baseline was also verified before domain tests were added: dependency installation, both production-style builds, the development server, and four starter tests worked. Initial coverage was 66.67% statements, 61.9% functions, 66.67% lines, and 50% branches. The HTTP smoke check confirmed that `/missing.png` incorrectly receives `index.html` with status 200; static asset routing still needs the planned server work. The original dependency installation reported 263 advisories; the legacy dependency tree has been kept close to the starter pending compatibility needs.

## Server domain API

Import the classes by name from `src/server/domain`:

- `new Player({ playerId, playerName, socketId })` validates identity and tracks room, connection, host, active-round, and spectrum state.
- `new Piece({ roundId, index, type, origin, rotation })` represents an immutable protocol descriptor. It accepts the seven original Tetrimino types and uses the agreed spawn origin `(3, 0)` and rotation `0`. `toJSON()` returns the wire descriptor.
- `new Game(room)` owns one room's membership, host, lifecycle, winner, and ordered piece descriptors. Its methods manage membership and rounds and append the next descriptor. The `players` and `pieces` getters return defensive array copies.
- Import `RoomRegistry` from `src/server/room-registry`. It maps case-sensitive room names to separate `Game` instances and tracks each socket's one room/player membership. `join`, `leave`, and `disconnect` manage room membership and delete empty rooms; `assertHost(socketId)` checks the current host for host-only server commands.

The `room:join` and `room:leave` Socket.IO commands use the frozen acknowledgement/error envelope and emit room-scoped membership/host notifications. The domain model does not calculate boards, choose piece types, generate a sequence, or handle Socket.IO requests. Those responsibilities are implemented in later server steps or belong to Teammate B as defined by the frozen protocol.

## Ownership and configuration

Teammate A owns the OOP server, room/lifecycle orchestration, shared piece distribution, spectrum relay, penalty routing, and server tests. Teammate B owns the browser SPA, pure board and piece mechanics, spectrum calculation, penalty-row application, and UI.

`.env` and `.env.*` are ignored; `.env.example` is allowed for a non-secret template. Do not commit credentials, API keys, or real environment values. The `package-lock.json` is tracked to keep dependency installation reproducible.
