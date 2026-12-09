The project is split along the client/server responsibility boundary. Teammate A owns the Node.js server and real-time room orchestration. Teammate B owns the React browser client, pure game engine, and interface. The client and server packages use TypeScript, which compiles to JavaScript; server classes must retain prototype-based OOP behavior, while client game logic remains functional and does not use this except in custom Error subclasses. The shared package mirrors the frozen event contract with protocol types maintained jointly.

---

## Phase 0: Shared Setup & Contract (Do Together First)

The application is being restarted as three packages: client/ for React and TypeScript, server/ for Node.js and TypeScript, and shared/ for protocol types. Each package has its own package manifest. The root package, if used, coordinates package installation and scripts. Keep credentials and environment values out of Git.

The event contract is already frozen in docs/protocol.md. Do not rewrite its event names or payloads as part of the setup. Build shared TypeScript types from that document so the client and server use the same compile-time shapes. The server must still validate untrusted network payloads at runtime. Coordinate package linking and build order before either side imports shared types.

## Mandatory Part Division

| Area | Teammate A (OOP Server & Protocol) | Teammate B (Functional Client & UI) |
| --- | --- | --- |
| **Core Paradigm** | Prototypes / ES6 classes (`Player`, `Piece`, `Game`) | Pure functions, zero `this` keyword (except `Error` subclasses) |
| **Runtime & Stack** | Node.js and TypeScript; HTTP static server; Socket.IO | React and TypeScript; Redux plus asynchronous state handling |
| **Game Mechanics** | Deterministic piece sequence generator, penalty routing (`n - 1`), win detection | 10×20 grid logic, collision, Tetrimino rotation, frame-delayed locking, soft/hard drop |
| **Multiplayer & State** | Concurrent rooms, host assignment & migration, mid-game join lock, spectrum relay | URL routing (`/<room>/<player_name>`), local board state, opponent spectrum rendering |
| **UI & Constraints** | Serves `index.html`, `bundle.js`, static assets | CSS Grid / Flexbox layout (no `<table>`, `<canvas>`, `<svg>`, or jQuery) |
| **Quality Gate** | Server unit tests (≥70% stmts/funcs/lines, ≥50% branches) | Client & pure-logic unit tests (≥70% stmts/funcs/lines, ≥50% branches) |

### Teammate A: OOP Server, Room Lifecycle & Transport

Teammate A builds the Node.js HTTP server in server/ to serve the compiled SPA (index.html, bundle.js, and assets) alongside the asynchronous Socket.IO event loop. At the domain level, implement at least the Player, Piece, and Game classes using TypeScript classes that compile to prototype-backed JavaScript. Game manages isolated concurrent rooms, prevents new players from entering a running round, supports solo play, and ends multiplayer when one active player remains.

A critical responsibility for Teammate A is deterministic synchronization and resilience. Every player in one room receives the same Tetrimino sequence and spawn coordinates even when they request at different speeds. Game maintains a shared per-round sequence extended on demand. Teammate A also implements host migration, real-time spectrum relay, and routing n - 1 indestructible penalty lines to opponents. Teammate B owns board simulation, spectrum calculation, and penalty-row application.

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


3. **Milestone 3 (Coverage Audit):** Run the package test and combined coverage commands to confirm statements, functions, and lines exceed 70% and branches exceed 50% before merging any bonus branches.
