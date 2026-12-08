# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

Red Tetris: a networked multiplayer Tetris for a 42 school project, built with full-stack JavaScript (React + Redux client, Node.js + Socket.IO server). Two teammates split the work along the client/server boundary.

The project is still a scaffold. `red_tetris_boilerplate/` is the supplied starter. Its 2016-era dependencies were upgraded on the `chore/upgrade-toolchain` branch to React 18, react-redux 9, Redux 5, Babel 7, Webpack 5, Mocha 10, Chai 4, Socket.IO 4 and nyc 15, so function components and Hooks are available. The browser only shows a placeholder alert, and the server only answers `server/ping` with `pong`. Nothing of the game is implemented yet.

## Source of truth, in priority order

1. `en.subject.pdf`: the official requirements. If anything conflicts with it, the PDF wins.
2. `docs/protocol.md`: the client/server Socket.IO contract. **Frozen**, agreed by both teammates. Do not change event names, payloads or error codes on your own. A protocol change must update `docs/protocol.md` and both implementations together, and needs both teammates' agreement.
3. `docs/work-split.md`: who owns what, plus milestones.
4. `docs/teammate-a-implementation-plan.md`: the server plan. Its Step 5 still describes per-player piece cursors, which the frozen protocol removed. Follow the protocol.

## Commands

Run everything from `red_tetris_boilerplate/`.

```sh
npm ci                # install from the lockfile
npm run srv-dev       # server on http://0.0.0.0:3004 (babel-watch, DEBUG=tetris:*)
npm run client-dev    # webpack-dev-server on port 8080
npm run srv-dist      # babel src -> dist
npm run client-dist   # webpack -> build/bundle.js
node dist/server/main.js   # production-style server (after both dist builds)
npm test              # mocha (reads test/mocha.opts)
npm run coverage      # nyc, text + lcov report in coverage/
```

Host and port come from `params.js` (`3004`). The dev client port is set in the `client-dev` script in `package.json`.

## Ownership and hard rules

Check which teammate the current user is before editing, and do not edit the other side's area without asking.

**Server (Teammate A):** `src/server/`. Object-oriented with prototypes/classes, with at least `Player`, `Piece` and `Game` classes. Owns rooms, host assignment and migration, round lifecycle, the shared piece sequence, spectrum relay, penalty routing and winner selection. Does not simulate the board.

**Client (Teammate B):** `src/client/`. Owns the SPA, URL routing for `/<room>/<player_name>`, Redux state and socket middleware, the pure game engine (10×20 board, the 7 tetrominoes and rotations, collision, line clearing, penalty rows, spectrum heights) and the UI.

Client constraints from the subject, which are graded:
- **No `this` keyword** anywhere in client code. The only exception is custom `Error` subclasses.
- Board and piece logic must be **pure functions** (no mutation, no side effects). Use spread/`Object.assign`, or lodash/ramda if wanted.
- No `<table>`, no `<canvas>`, no SVG, no jQuery or other DOM libraries. Layout with CSS Grid or Flexbox.
- Single-page app, one `index.html` plus `bundle.js`.

(`params.js` uses `this` in a getter. That is boilerplate server config, not client code.)

## Protocol essentials

The full contract is `docs/protocol.md`. Points that are easy to get wrong:

- Do **not** use the boilerplate's generic `action` socket event for game messages. The test helper `test/helpers/server.js` and the ping test still use it, so socket tests for the real protocol need their own helper.
- Commands are Socket.IO events with an ack callback returning `{ ok: true, data }` or `{ ok: false, error: { code, message } }`. Every command except `piece:request` carries a `requestId`.
- After `room:join`, the server takes room and player identity from the socket. Never trust `room`, `playerId`, `host`, `penaltyCount` or `winner` from a payload.
- `piece:request` is `{ roundId, fromIndex, count }` (count 1 to 16) and returns a `pieces` array. There is no per-player cursor. The client asks ahead because it needs the next piece for the preview.
- `game:linesCleared` count must be 1 to 4. The server sends `max(0, count - 1)` penalty rows to other active players only. The client applies received penalty rows at the next piece spawn.
- `spectrum:update` carries exactly ten integers from 0 to 20. The client sends it when a piece locks, after a clear, and after penalty insertion. A `null` spectrum renders as ten zeros, and spectrums reset at round start.
- No reconnect. A refresh is a disconnect: during a running round the player is eliminated and rejoining gets `ROOM_LOCKED`. On `game:over` every client stops its loop.
- Board is 10 columns by 20 rows, origin top-left, x right, y down. Each piece uses a 4×4 frame. Spawn is origin `(3,0)`, rotation 0. Rotation is a clockwise quarter-turn count of 0 to 3.

## Testing

- Tests live in `test/` and run with Mocha 10 + Chai 4, transpiled by `@babel/register`, with `jsdom-global` for React tests (Testing Library). `.mocharc.json` sets `no-experimental-detect-module` (without it Node 22 loads test files as native ESM and chokes on JSX) and `exit: true` (the socket test otherwise keeps the process alive).
- Required coverage: **at least 70% statements, functions and lines, and at least 50% branches**. The starter baseline is below this (66.67% / 61.9% / 66.67% / 50%). Never lower the thresholds or exclude required code to make numbers pass.
- `test/server1.js` starts a real server on port 3004. Stop `srv-dev` before running `npm test`.
- Write tests alongside each feature, not at the end. The pure engine functions should be easy to cover.
- Run `npm test` and `npm run coverage` before saying a task is done, and report the real output.

## Known gaps in the starter

- The HTTP handler serves `build/bundle.js` for `/bundle.js` and `index.html` for every other path, with no content types. Missing assets return the SPA HTML with status 200. The server work must fix this while keeping `/<room>/<player_name>` loading the SPA.
- ESLint is not configured any more: the old `.eslintrc` and `.eslintignore` target ESLint 2 and `babel-eslint`, and the `eslint` script was removed in the toolchain upgrade. Adding a modern ESLint config is open work.
- `socket.io-client` is declared in `dependencies` for the client's runtime use. Keep it there.
- Babel config is `.babelrc` (preset-env for the current Node, automatic React runtime, and the istanbul plugin when `NODE_ENV=test`). Webpack's loader sets its own presets with `babelrc: false`.
- `test/mocha.opts` is obsolete (Mocha 10 ignores it) and should be removed.
- `README.md` and `red_tetris_boilerplate/README.md` still describe the protocol as pending review and list the old scripts and versions. Update them when you touch those files.

## Git and secrets

- Never commit credentials, API keys or real environment values. `.env` and `.env.*` are gitignored, and `.env.example` may be committed. Exposing a secret fails the project.
- Only the repository contents are evaluated. Keep file and folder names correct.
- Keep bonus work (scores, persistence, extra modes, `flyd`) on separate branches. Bonus is graded only once the mandatory part is complete and functional.
