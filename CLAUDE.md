# Red Tetris

Networked multiplayer Tetris, a two-person 42 school project. Full-stack TypeScript, three packages: `client/` (React, Teammate B), `server/` (Node, Teammate A) and `shared/` (protocol types, joint).

Teammate B (Adil) owns the client. Teammate A (Abdellah) owns the server. Changes to `shared/` and `docs/protocol.md` need both.

## Source of truth, in order

1. `en.subject.pdf` (v5.2), the official specification.
2. `docs/protocol.md`, the frozen wire contract. Do not change it without both teammates agreeing.
3. `docs/work-split.md`, ownership and milestones.
4. `docs/teammate-a-implementation-plan.md` and `docs/teammate-b-implementation-plan.md`, ordered steps per side.

If a lower item contradicts a higher one, the higher one wins. Do not present a plan or implementation choice as a subject requirement.

## Current state

The repo was restarted as TypeScript. `client/`, `server/` and `shared/` may hold only placeholders until Step 0 of each plan lands. No build, test or lint commands are verified yet. Never claim a command works until it has been run, and add commands to this file and the README only after verifying them.

## Commands

Verified from the repository root:

- `npm run format --workspace=client` rewrites client files with Prettier (config in `client/.prettierrc.json`).
- `npm run format:check --workspace=client` fails if any client file is not formatted. CI runs it.

## Hard rules from the subject

- Client code never uses `this` (custom `Error` subclasses excepted).
- Board and piece logic is pure functions: no mutation, no I/O, no timers, no randomness.
- UI is a single-page app. No `<table>`, `<canvas>`, SVG (including data-URI SVG backgrounds) or jQuery. Layout uses CSS Grid or Flexbox.
- Server uses prototype-style OOP with at least `Player`, `Piece` and `Game` classes.
- Board is 10x20. Last survivor wins. Solo play works. Same piece sequence for every player in a room.
- Clearing n lines sends n-1 indestructible rows to the others. A piece locks one frame after touching the pile.
- URL shape is `/<room>/<player_name>`. No joining a running round.
- No scoring or persistence in the mandatory part. Bonus work counts only after the mandatory part is complete, and goes on separate branches.
- Test coverage: at least 70% statements, functions and lines, and at least 50% branches.
- Secrets stay out of the repo. `.env` is ignored; commit only `.env.example`.

## Ownership split

- Client simulates everything about the board: shapes, rotation, collision, lock, line clear, penalty rows, top-out, spectrum.
- Server owns rooms, host, round lifecycle, the shared piece sequence, spectrum relay and penalty routing. It trusts client reports of clears and top-outs.

## Protocol essentials (see docs/protocol.md for the full contract)

- Transport is Socket.IO, every command acknowledged: `{ok:true,data}` or `{ok:false,error:{code,message}}`.
- Every command except `piece:request` carries a `requestId` (1-64 chars). Identity comes from the socket after join.
- Commands: `room:join`, `room:leave`, `game:start`, `game:restart` (host only), `piece:request`, `spectrum:update`, `game:linesCleared`, `player:topOut`.
- Notifications: `room:playerJoined`, `room:playerLeft`, `room:hostChanged`, `game:started`, `game:restarted`, `game:over`, `spectrum:updated`, `penalty:received`, `player:eliminated`.
- Phases: waiting, running, over. Joining during running returns `ROOM_LOCKED`.
- `piece:request` is `{roundId, fromIndex, count 1-16}` and returns `pieces[]`. There is no cursor.
- Piece descriptor: `{roundId, index, type, origin {x:3,y:0}, rotation 0}`. Board origin is top-left. Each piece uses a 4x4 frame with four clockwise rotation states.
- Spectrum is ten integers 0-20. A null spectrum renders as ten zeros and resets at round start.
- Penalty rows are queued and applied at the next spawn. Ignore penalties after local top-out or `game:over`, and ignore stale `roundId`.
- No reconnect. A refresh eliminates the player.
- Room keys are case-sensitive. The client parses two path segments, percent-decodes once, trims, and enforces 1-64 chars with no control characters.

## Working rules

- Before changing stateful, lifecycle, or validation behavior, read the exact requirements in the authoritative spec/protocol and confirm the ownership boundary. Separate explicit requirements from implementation choices; record unresolved behavior instead of treating an assumption as a requirement.
- For behavior that depends on state, write a small decision matrix before implementation: list each relevant state/input combination and its expected success result or exact error code. Include every lifecycle phase and meaningful invalid/boundary case.
- Derive expected outcomes from the source documents, not from the implementation. Add or update tests for every matrix row, including rejected transitions. Test `null` separately from malformed or unknown non-null IDs when both are possible.
- Implement only after the expected behavior is clear, then run the relevant package tests and quality commands on the exact branch/commit being changed. Recheck the matrix against the tests and diff; a passing coverage percentage alone does not prove that required cases are covered. Report local results separately from CI results.
- Before acting on PR feedback, fetch and inspect the current PR head and verify that each finding still applies. Preserve unrelated work and do not report a finding resolved until the relevant tests and checks pass.
- Read the relevant doc sections before changing code. Work one plan step at a time and finish its acceptance checks before moving on.
- Keep engine code in `client/src/engine/` free of React, Redux, timers and sockets.
- Import protocol types from `shared/`. Do not redeclare them in client or server.
- Add tests with every change. Do not lower coverage thresholds or exclude required code to pass them.
- Do not touch `server/` when working on the client, or the reverse, without saying so.
- Never commit secrets, `.env` files or credentials.
- Keep commits small and scoped to one step. Do not commit or push unless asked.

## History

The original JavaScript boilerplate is in git history at a81e718. The branch `chore/upgrade-toolchain` is obsolete.
