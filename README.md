# Red Tetris

Red Tetris is a two-person project to build a browser-based multiplayer Tetris game using JavaScript, Node.js, HTTP, and Socket.IO. The official requirements are in [en.subject.pdf](en.subject.pdf); the assigned responsibilities are in [docs/work-split.md](docs/work-split.md).

## Project status

The repository currently contains the supplied React/Redux and Node/Socket.IO boilerplate, not a playable game. The browser still shows a placeholder, and the server only responds to the sample `server/ping` event. Teammate A has drafted the client/server contract in [docs/protocol.md](docs/protocol.md); it is pending Teammate B's review and is not frozen yet. Teammate A's implementation plan is in [docs/teammate-a-implementation-plan.md](docs/teammate-a-implementation-plan.md).

## Repository layout

- `en.subject.pdf` — authoritative project specification.
- `docs/work-split.md` — responsibilities and integration milestones.
- `docs/protocol.md` — proposed Socket.IO event contract; review pending.
- `docs/teammate-a-implementation-plan.md` — sequenced backend and transport plan.
- `red_tetris_boilerplate/` — starter application, dependencies, scripts, and starter-specific documentation.
- `backend/` — reserved but currently empty; server code remains in the starter's `src/server/` directory for now.

## Setup and development

Use Node.js and npm, then run commands from the boilerplate directory:

```sh
cd red_tetris_boilerplate
npm ci
```

Start the server and development client in separate terminals:

```sh
npm run srv-dev
```

```sh
npm run client-dev
```

The starter server defaults to `http://0.0.0.0:3004`; the webpack development server uses port `8080`. The initial client is only a placeholder. More detail about the supplied scripts and the starter's current limitations is in [red_tetris_boilerplate/README.md](red_tetris_boilerplate/README.md).

For the production-style build, run `npm run srv-dist` and `npm run client-dist`, then start the compiled server with `node dist/server/main.js` from `red_tetris_boilerplate/`.

## Tests and coverage

From `red_tetris_boilerplate/`, run:

```sh
npm test
npm run coverage
npm run eslint
```

The official thresholds are at least 70% statements, functions, and lines, and at least 50% branches. The starter baseline passes its four sample tests, but reports 66.67% statements, 61.9% functions, 66.67% lines, and 50% branches, so the project does not yet meet the full thresholds.

## Ownership boundary

Teammate A owns the object-oriented Node.js server, HTTP/Socket.IO orchestration, rooms and lifecycle, shared piece distribution, spectrum relay, penalty routing, and server tests. Teammate B owns the browser SPA, functional board and piece logic, spectrum calculation, penalty-row application, and UI. Both sides must agree on [the protocol](docs/protocol.md) before implementing against it.

## Configuration and secrets

The current scaffold uses `red_tetris_boilerplate/params.js` for its local server host and port. No credentials are required for the baseline. Root and boilerplate ignore rules exclude `.env` and `.env.*`; `.env.example` is allowed for non-secret templates. Never commit credentials, API keys, or real environment values.
