The cleanest way to split **Red Tetris** between two developers is along the project's built-in paradigm boundary: **Teammate A owns the Object-Oriented Backend & Real-Time Orchestration**, while **Teammate B owns the Functional Frontend, Pure Game Engine & UI**. Because the specification enforces prototype/class-based OOP on the Node.js server and strict `this`-free functional programming on the browser client, dividing along this seam prevents paradigm leakage and minimizes Git merge conflicts. Both developers should treat the `socket.io` event contract as a strict API boundary so client and server work can proceed in parallel from day one.

---

## Phase 0: Shared Setup & Contract (Do Together First)

Before writing feature code, spend the first session locking down the repository skeleton and the network interface. The supplied `red_tetris_boilerplate` starter has been integrated into the repository root; verify the build and coverage scripts there and establish a gitignored `.env` template immediately so credentials or configuration variables are never committed to Git.

Next, co-author a single `protocol.md` (or shared TypeScript types file, since TypeScript is permitted) defining every `socket.io` event name and payload shape. Agree upfront on exact schemas for joining a room (`room`, `playerName`), receiving the piece sequence (`pieces` array or batch index), broadcasting board spectrums (an array of 10 column heights), sending penalty lines (`count = clearedLines - 1`), and triggering game lifecycle transitions (`start`, `restart`, `gameOver`, `hostChanged`). Once this contract is frozen, Teammate B can stub incoming socket events in Redux while Teammate A builds the live server.

---

## Mandatory Part Division

| Area | Teammate A (OOP Server & Protocol) | Teammate B (Functional Client & UI) |
| --- | --- | --- |
| **Core Paradigm** | Prototypes / ES6 classes (`Player`, `Piece`, `Game`) | Pure functions, zero `this` keyword (except `Error` subclasses) |
| **Runtime & Stack** | Node.js, HTTP static server, `socket.io` | React (functional components/hooks) or Vue, Redux + async middleware |
| **Game Mechanics** | Deterministic piece sequence generator, penalty routing (`n - 1`), win detection | 10×20 grid logic, collision, Tetrimino rotation, frame-delayed locking, soft/hard drop |
| **Multiplayer & State** | Concurrent rooms, host assignment & migration, mid-game join lock, spectrum relay | URL routing (`/<room>/<player_name>`), local board state, opponent spectrum rendering |
| **UI & Constraints** | Serves `index.html`, `bundle.js`, static assets | CSS Grid / Flexbox layout (no `<table>`, `<canvas>`, `<svg>`, or jQuery) |
| **Quality Gate** | Server unit tests (≥70% stmts/funcs/lines, ≥50% branches) | Client & pure-logic unit tests (≥70% stmts/funcs/lines, ≥50% branches) |

### Teammate A: OOP Server, Room Lifecycle & Transport

Teammate A builds the Node.js HTTP server to serve the compiled SPA (`index.html`, `bundle.js`, and assets) alongside the asynchronous `socket.io` event loop. At the domain level, this means implementing at least the `Player`, `Piece`, and `Game` classes using OOP prototypes. `Game` must manage isolated, concurrent rooms, enforce that no new players enter once a match starts, and support both solo play and multiplayer elimination (ending the match when only one survivor remains).

A critical responsibility for Teammate A is deterministic synchronization and resilience. Every player in the same room must receive the exact same sequence of Tetriminos in identical starting positions and coordinates—even if they advance through the queue at different speeds—so `Game` should maintain a shared piece generator (such as a 7-bag queue) that appends pieces on demand. Teammate A must also implement automatic host migration when the current host disconnects so another active player inherits start/restart permissions, relay real-time 10-column spectrum updates across the room, and broadcast `n - 1` indestructible penalty lines to opponents whenever a player clears `n` lines.

### Teammate B: Pure Functional Engine, Redux State & SPA UI

Teammate B owns the entire browser Single Page Application without ever using the `this` keyword (outside custom `Error` subclasses). The heart of this side is a library of pure functions (optionally backed by `ramda`, `lodash`, or ES spread patterns) handling the 10×20 board matrix, the seven original Tetrimino shapes and rotation rules, boundary/pile collision checks, line clearing, bottom-row penalty insertion, and 10-column spectrum extraction. The movement loop must drop pieces at a constant speed while delaying lock-in until the frame *after* a piece touches the pile, preserving last-moment lateral or rotational adjustments for Left, Right, Up, Down, and Spacebar inputs.

For architecture and presentation, Teammate B configures URL routing (`BrowserRouter` or `MemoryRouter`) to parse `/<room>/<player_name>` and wires Redux with `redux-thunk` or `redux-promise` (or custom socket middleware) to handle asynchronous server events. The view layer must render the active grid, next-piece preview, host controls, and opponent names with live spectrum bars using strictly HTML and CSS Grid or Flexbox—completely avoiding `<table>`, `<canvas>`, `<svg>`, and direct DOM libraries.

---

## Bonus Part Division

Because bonus features are only evaluated if every mandatory requirement is complete and functional, keep all bonus work on separate feature branches until the mandatory build passes peer-evaluation scenarios and meets the 70%/50% test thresholds.

* **Teammate A — Persistence, Leaderboard API & Mode Configuration:** Implement backend score calculation validation and persistent storage (such as SQLite, PostgreSQL, or Redis) to track player scores across sessions, plus socket/HTTP endpoints to serve high-score leaderboards and propagate room-level game mode settings (like gravity curve multipliers or mode flags) at match start.


* **Teammate B — Scoring UX, Game Modes & FRP Exploration:** Add client-side score counters and a leaderboard UI, implement visual and loop-level game mode modifiers (such as **invisible pieces**, where locked blocks stop rendering until line clear or flash briefly, and **increased gravity**, which tightens the drop interval over time), and optionally refactor the input/timer event streams using **Functional Reactive Programming (`flyd`)**.



---

## Integration & Execution Order

1. **Milestone 1 (Core Isolation):** Teammate A gets solo room creation, piece queue generation, and host migration passing unit tests; Teammate B gets pure board transformations, rotations, and frame-delayed locking running locally in Redux with keyboard controls.


2. **Milestone 2 (Live Multiplayer):** Connect the Redux socket middleware to the live `socket.io` server, verifying concurrent rooms, spectrum syncing, and `n - 1` penalty line injection end-to-end.


3. **Milestone 3 (Coverage Audit):** Run the boilerplate coverage pipeline across both directories to confirm statements, functions, and lines exceed 70% and branches exceed 50% before merging any bonus branches.
