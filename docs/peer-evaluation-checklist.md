# Peer-evaluation checklist

Every requirement in `en.subject.pdf` (v5.2), chapters IV, V and VII, with how it was checked and the result. Chapter VII itself only asks that the repository holds the project and that "the game must be fully functional", so the checklist is built from the requirement chapters.

Checked on 2026-12-21 on Node 26.14.0 and npm 11.21.3. The quality gate first ran from a fresh `git worktree` of `401b030` (main `57f77e4` plus PR #36), then again on this branch with this step's changes; the numbers below are from the second run.

## Quality gate

| Command | Result |
| --- | --- |
| `npm ci` | passed |
| `npm run typecheck` | passed |
| `npm run lint` | passed |
| `npm run format:check --workspace=client` | passed |
| `npm run build` | passed |
| `npm test` | client 592 tests, server 48 tests, all passed |
| `npm run coverage --workspace=client` | 99.74% statements, 99.3% branches, 100% functions, 100% lines |
| `npm run coverage` (combined client and server) | 97.33% statements, 96.28% branches, 98.78% functions, 98.22% lines |
| `npm audit --omit=dev` | 0 vulnerabilities in runtime dependencies |

Thresholds are 70% statements, functions and lines and 50% branches, for the client alone and for the combined report.

### Client lines still uncovered

None of them is required behavior:

| Where | What | Why it stays |
| --- | --- | --- |
| `components/HowToPlay.tsx:54` | Nothing had focus when the panel opened, so there is no element to return focus to | Defensive; a click on "?" always focuses the button |
| `game/offlineRoom.ts:24` | Top-out for a round other than the current one | The offline room is a test stand-in; the app uses the socket room |
| `net/socketRoom.ts:143` | A join answer for a socket that is no longer current | Unreachable: closing a socket rejects its waiting commands first. Kept as a guard |

## Requirements

| # | Requirement (PDF section) | How it was checked | Result |
| --- | --- | --- | --- |
| 1 | Latest JavaScript; TypeScript allowed (IV) | TypeScript `strict`, target ES2023 | Pass |
| 2 | No `this` in client code, except custom `Error` subclasses (IV) | ESLint rule `no-restricted-syntax` on all client code, with only `src/**/errors.ts` exempt; a search finds `this` only in `net/errors.ts` | Pass |
| 3 | Board and piece logic as pure functions (IV) | `client/src/engine/` imports only types from `shared/`; no randomness, timers, I/O or mutation; tests in `engine/*.test.ts` | Pass |
| 4 | Server: object-oriented with prototypes; at least `Player`, `Piece`, `Game` (IV) | `server/src/domain/` defines `Player`, `Piece` and `Game` with `class`, which JavaScript builds on prototypes. Server side, owned by Teammate A | Pass (classes exist) |
| 5 | Modern framework (IV) | React 19, Redux Toolkit, React Router 8 | Pass |
| 6 | No `<table>`; layout with grid or flexbox (IV) | ESLint `noForbiddenElements`; every screen test asserts no `table`, `canvas` or `svg`; layouts use Tailwind `grid` and `flex` | Pass |
| 7 | No jQuery, canvas or SVG (IV) | No jQuery dependency; no `<canvas>` or `<svg>` in source; `src/noSvgAssets.test.ts` checks `public/`, `src/`, `index.html` and the global stylesheet. **Fixed in this step:** the build shipped Vite's default `favicon.svg`; it is now `favicon.png` | Pass (after fix) |
| 8 | Unit test coverage ≥ 70% / 50% (IV, V.2.5) | Quality gate above | Pass |
| 9 | 10×20 field (V.1) | `BOARD_WIDTH = 10`, `BOARD_HEIGHT = 20`; `Board` renders 200 cells | Pass |
| 10 | Same piece sequence for every player (V.1, V.2) | `net/serverIntegration.test.ts` fixture 2: same descriptors whoever asks first, same falling piece and queue | Pass |
| 11 | Clearing n lines sends n − 1 indestructible lines (V.1) | Fixture 3 (2 lines → 1 row at the opponent's next spawn, none to the clearer); `engine/board.test.ts` ("never clears a penalty row") | Pass |
| 12 | Opponents' names and real-time spectrum (V.1) | Fixture 3 (spectrum after each lock); manual: Bob saw Alice's heights after her drops | Pass |
| 13 | Original tetromino shapes and rotations (V.1) | `engine/shapes.ts` follows the subject's figure (4×4 frames, four clockwise states); `engine/shapes.test.ts` checks four cells per state, the frame bounds and that each state is the previous one turned clockwise | Pass |
| 14 | No scoring; last player standing wins (V.1) | No score code; fixture 7 (`last_player`) | Pass |
| 15 | Solo and multiplayer (V.1, V.2.1) | Fixture 1 (solo top-out ends with no winner); fixtures 2–8 | Pass |
| 16 | Constant fall speed (V.1.1) | One row per 500 ms tick (`TICK_INTERVAL_MS`) | Pass |
| 17 | A piece locks one frame after touching the pile (V.1.1) | `store/play.test.ts` ("grounds a resting piece, then locks it on the next tick"); `game/useGameLoop.test.tsx` (sliding off a ledge, soft drop locking a grounded piece) | Pass |
| 18 | Left/Right move, Up rotate, Down soft drop, Space hard drop (V.1.1) | `game/keys.ts` and its tests | Pass |
| 19 | Client/server over HTTP and Socket.IO (V.2) | `net/openSocket.ts`; server on Node | Pass |
| 20 | Same pieces in the same positions and coordinates, even at different times (V.2) | Fixture 2: origin `{x:3, y:0}`, rotation 0, identical descriptors on later requests | Pass |
| 21 | No persistence (V.2) | No `localStorage`, `sessionStorage`, IndexedDB or cookies in the client; the last name is kept in memory only | Pass |
| 22 | Single Page Application (V.2, V.2.3) | One `index.html` in the build; production server returns it for `/` and `/red/alice` (smoke test below) | Pass |
| 23 | URL `/<room>/<player_name>`, with a router (V.2.1) | `BrowserRouter`; `routing/*.test.ts`; `/red/alice` joins | Pass, with one open item below |
| 24 | First player is host and starts or restarts (V.2.1) | Fixtures 1 and 7; lobby tests (Start for the host only) | Pass |
| 25 | Host leaves → another player becomes host (V.2.1) | Fixture 4 | Pass |
| 26 | No joining a started round until the next one (V.2.1) | Fixtures 5 and 7 (`ROOM_LOCKED`, "Game in progress" screen); manual: reload mid-round showed that screen | Pass |
| 27 | Game ends when one player remains (V.2.1) | Fixture 7 | Pass |
| 28 | Several games at once (V.2.1) | Fixture 6 (two rooms, no cross-talk) | Pass |
| 29 | Server serves `index.html`, the bundle and static assets over HTTP (V.2.2, V.2.3) | Smoke test of the production build on port 3010: `/` and `/red/alice` 200 `text/html`; `/favicon.png` 200 `image/png`; the page loads `/assets/index-<hash>.js` and one CSS file. The bundle has a hashed name rather than `bundle.js` | Pass |
| 30 | Avoid outdated libraries (V.2.3) | Current major versions (React 19, Vite 8, Socket.IO 4.8); `npm audit` clean | Pass |
| 31 | No credentials, keys or env variables in the repository; `.env` ignored (V.2.5) | No tracked `.env`, key or credential files, now or in history; history search for API keys, tokens and passwords found none; `.gitignore` ignores `.env` and `.env.*` except `.env.example`. **Added in this step:** `client/.env.example` (the local `client/.env` holds only `VITE_SERVER_URL`) | Pass |
| 32 | The game is fully functional (VII) | Fixtures 1–8 against the real server; manual multi-tab passes (Steps 6, 7 and the landing-page work) | Pass |

## Open item

**A player name ending in a file extension cannot be opened directly** ([#37](https://github.com/asadiqui/red-tetris/issues/37)). The server treats a path whose last segment ends in a known asset extension (`.png`, `.js`, `.css`, `.map`, …, in any case) as a file request, so loading `/red/bob.png` returns 404 instead of the app. A room name with an extension (`/red.png/bob`) works. The client accepts such names, and navigating from the landing page works because it does not reload the page, but a refresh or a shared link fails. Fixing it needs a decision between both teammates: either the client refuses those names, or the server serves the app for two-segment paths. Tracked in #37, not changed here.
