# Red Tetris

Red Tetris is a two-person, browser-based multiplayer Tetris project. The official specification in en.subject.pdf is authoritative. TypeScript is the chosen source language for both application packages; it compiles to JavaScript for Node.js and modern browsers.

## Play online

The game runs at https://red-tetris-ve9b.onrender.com/. Create a room and share its code, or open `https://red-tetris-ve9b.onrender.com/<room>/<player_name>` directly.

It is hosted on Render's free plan, using the root `Dockerfile`. The server sleeps after 15 minutes without traffic, so the first visit afterwards can take about a minute to load. Each sleep, restart or new deploy ends any running round and clears the leaderboard.

## Run with Docker

Only Docker is needed. From the repository root:

```bash
docker build -t red-tetris .
docker run --rm --name red-tetris -p 3004:3004 red-tetris
```

Open http://localhost:3004, and stop the game with `docker stop red-tetris`. If port 3004 is in use, pass `-p 8080:3004` and open http://localhost:8080 instead. The leaderboard is lost when the container stops.

The game image has no test tools. Build the Dockerfile's `build` stage to run the tests and checks:

```bash
docker build --target build -t red-tetris-tests .
docker run --rm red-tetris-tests npm test
docker run --rm red-tetris-tests npm run coverage
docker run --rm red-tetris-tests npm run lint
```

Run them one at a time: each test run already uses several CPU cores.

## Current state

The repository uses npm workspaces for the client, server, and shared protocol package. The React/Vite client is owned by Teammate B. The Node server serves the production SPA and its built static assets, provides a health endpoint, and handles Socket.IO room, lifecycle, piece, spectrum, and penalty events.

The frozen client/server event contract is in docs/protocol.md. Mandatory behavior is in sections 1–8; the jointly accepted bonus contract is in section 9.

## Architecture

- client/ — Teammate B's React and TypeScript browser application, including the pure game engine, state management, and UI.
- server/ — Teammate A's Node.js and TypeScript server, room orchestration, transport handlers, and server tests.
- shared/ — TypeScript types for the frozen protocol, maintained jointly and kept consistent with docs/protocol.md.
- docs/ — official project context, ownership split, frozen protocol, and implementation plan.
- en.subject.pdf — official project specification.

Each directory is an npm package. The root workspace coordinates one tracked lockfile; application dependencies remain in their packages. Shared is built before server and client so both consume the same emitted types.

## Shared protocol types

`shared/src/protocol.ts` holds the compile-time shapes for docs/protocol.md; every type names the protocol section it mirrors. `shared/src/index.ts` is the entry point. `shared/fixtures/` has positive fixtures (the section 7 examples) and negative fixtures (`@ts-expect-error` lines that must not compile).

From the repository root:

- `npm ci` — clean install using the tracked workspace lockfile.
- `npm run typecheck` — checks all packages.
- `npm run build` — builds shared, server, then client. Server output is `server/dist/`; the server serves the client build from `client/dist/`.
- `npm test` — runs package tests.
- `npm run coverage` — runs client and server coverage, then prints and enforces the combined project totals (70% statements/functions/lines, 50% branches).
- `npm run lint` — currently runs the client ESLint configuration; server/shared lint scripts have not been added.
- `npm run format --workspace=client` — rewrites client files with Prettier (config in `client/.prettierrc.json`).
- `npm run format:check --workspace=client` — reports client files that are not formatted, without changing them.
- `npm run clean` — removes each package's generated `dist/` and `coverage/` directories.
- `npm run dev:server` and `npm run dev:client` — start the server and Vite client.

## Server piece sequence

The `piece:request` Socket.IO handler in `server/src/rooms.ts` reads from the requesting socket's room and the active round. Send `{ "roundId": "round-id", "fromIndex": 0, "count": 2 }`; the acknowledgement is `{ "ok": true, "data": { "pieces": [ ... ] } }`. Each round caches descriptors by zero-based index, so overlapping or later requests from another room member return the same descriptor at a given index. No request ID is sent for this read, as specified in `docs/protocol.md` section 2. Only active players may request pieces. The server validates the range and does not calculate shape rotations or board state. Requests may begin at most 64 indices beyond the current sequence end, and each round is capped at 4,096 pieces. These are server resource limits chosen for section 5.3's unspecified “unreasonably far past” limit; they are not additional PDF requirements.

## Server request and event limits

Opaque server identifiers are limited to 1–64 characters. To preserve the protocol's connection-scoped request-ID replay behavior without retaining an unbounded cache, each socket can use at most 16,384 distinct acknowledged command IDs; existing IDs continue to replay their result, and later new IDs receive `BAD_REQUEST`. Line-clear event IDs are retained up to 4,096 per player per round; accepted duplicates continue to replay their original result, while new events beyond the limit receive `BAD_REQUEST`. These are server resource bounds, not changes to `docs/protocol.md`.

## Server spectrum and penalties

The server validates ten spectrum heights in the 0–20 range and relays only newer per-player, per-round updates to the sender's room peers. It trusts the client's board and spectrum calculations. For `game:linesCleared`, it computes `max(0, count - 1)` and sends `penalty:received` only to active opponents; the client applies those rows. The frozen payloads and error rules are in `docs/protocol.md` sections 5.4–5.5.

## Bonus score persistence

Bonus scoring and completed-round JSON persistence follow section 9 of `docs/protocol.md`. Accepted line clears award 40, 100, 300, or 1200 points for one through four lines; Score Rush multiplies these awards by level + 1, while Classic and Fast stay at level 0. `score:updated` is room-scoped. The server validates client-reported line clears but does not simulate boards, so scores are casual rather than cheat-resistant. At round end, the server queues one result per player, including zero-score and disconnected/eliminated players, without delaying `game:over` for storage. It retains the 50 highest individual results per mode by leaderboard order; lower-ranked results in that mode can be dropped when the store is full. Display names are not authenticated identities, so these results are casual high scores rather than verified rankings.

The production server stores scores in the ignored `server/data/scores.json` file. Set `RED_TETRIS_SCORE_FILE` in the server process environment to use another path. A legacy version 1 file is moved once to `scores.v1.json` (or the next unused backup name) and is not mixed with the current version 2 scores. Writes are serialized and atomically replace the file in the single server process. Keeping scores across restarts requires the path to remain on the same durable filesystem; a replaceable container needs a mounted volume. The embeddable `createGameServer()` factory defaults to in-memory storage so tests and integrations do not write to the production score file.

### Leaderboard API

`GET /leaderboard.json` returns up to ten Classic results by default. Use `?mode=classic`, `?mode=increased_gravity`, or `?mode=score_rush` to select a mode, and `?limit=1` through `?limit=50` to choose another page size. Only results for the selected mode are returned; each mode retains its own top 50. Results sort by score descending, then completion time, round ID, and player ID ascending; ties are stable even though IDs are not included in the response. The JSON response contains only `playerName`, `score`, `completedAt`, and `mode` for each entry. A mode with no results returns `{ "entries": [] }`. Invalid or repeated `mode` or `limit` values return HTTP 400 with a `BAD_REQUEST` error; a storage read failure returns HTTP 500 with a generic `INTERNAL_ERROR` message.

Example response:

```json
{
  "entries": [
    {
      "playerName": "Alice",
      "score": 2400,
      "completedAt": "2026-12-22T20:00:00.000Z",
      "mode": "classic"
    }
  ]
}
```

### Bonus room modes

Rooms default to `classic`. The host can select `classic`, `increased_gravity`, or `score_rush` with `room:setMode` while the room is waiting or over; members receive `room:modeChanged`, and later joiners and round start/restart payloads receive the selected mode. The server validates host permission and phase, retains the selection for the room, and stores the mode with completed scores. Under the agreed contract, `increased_gravity` means a 250 ms drop interval instead of the classic 500 ms; applying that interval is client work. In Score Rush, the server scores accepted clears at the player's pre-clear level and ends multiplayer rounds by score after top-outs, departures, and clears; solo rounds retain the solo top-out rule. See sections 9.4–9.5 of [`docs/protocol.md`](docs/protocol.md).

GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check --workspace=client`, `npm run coverage` and `npm run build` on every pull request and on pushes to `main`, using the Node version in `.nvmrc`. A coverage result below the thresholds fails the run.

The supported toolchain is Node.js 26.x and npm 11.x (`.nvmrc` pins Node 26.14.0). For production, build the packages with `npm run build`, then start the server with `npm run start --workspace=@red-tetris/server`. The server listens on `PORT` (default 3004), serves `client/dist/index.html` at `/` and as the fallback for non-static paths, and serves static files from that build directory. Missing files with known asset extensions return 404, so the client can display its invalid-address screen for other paths; route values ending in a recognized asset extension are treated as asset requests. If the client build is absent, SPA requests return 503. Dotfiles, dependency directories, and source maps are not served. `/health` returns a minimal readiness response. During development, `npm run dev:server` and `npm run dev:client` run separately; Vite proxies Socket.IO at `/socket.io` to `VITE_SERVER_URL` (default `http://localhost:3004`).

The server applies a 120-command-per-second limit per socket, a 50-connection limit per client address, and a 500-room process limit. For Render, the per-address key uses a validated `CF-Connecting-IP` header; when it is missing or invalid, the server falls back to the socket address. The server ignores `X-Forwarded-For` because clients can supply that header. A rejected connection is disconnected, and a new room over capacity receives a `BAD_REQUEST` acknowledgement. HTTP responses include a Content Security Policy, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.

## Ownership and constraints

Teammate A owns server-side room and player management, host assignment and migration, lifecycle and winner state, shared piece distribution, spectrum relay, penalty routing, HTTP static serving, and server tests.

Teammate B owns the React client, browser URL routing, pure 10×20 board and piece logic, spectrum calculation, penalty-row application, and interface. Client code must not use this outside custom Error subclasses and must follow the specification's HTML/CSS layout restrictions.

TypeScript types help both sides share the protocol shape, but they do not replace server-side payload validation. Do not change the frozen event contract without agreement from both teammates.

## Start here

1. Read en.subject.pdf.
2. Review docs/work-split.md and the frozen docs/protocol.md.
3. Follow docs/teammate-a-implementation-plan.md for Teammate A's work.

Step 0's package, build, test, and coverage commands were verified under Node.js 26.14.0 and npm 11.21.3. Step 8's integration fixture and combined coverage gate are recorded in docs/teammate-a-implementation-plan.md.
