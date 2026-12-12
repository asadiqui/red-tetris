# Red Tetris

Red Tetris is a two-person, browser-based multiplayer Tetris project. The official specification in en.subject.pdf is authoritative. TypeScript is the chosen source language for both application packages; it compiles to JavaScript for Node.js and modern browsers.

## Current state

The project is being restarted from a clean TypeScript package layout. The previous JavaScript application scaffold, tests, build outputs, and installed dependencies have been removed. The client, server, and shared directories currently contain only placeholders; package manifests and implementation will be added in the ordered steps in docs/teammate-a-implementation-plan.md.

The frozen client/server event contract remains in docs/protocol.md. It was preserved without changes during the reset.

## Architecture

- client/ — Teammate B's React and TypeScript browser application, including the pure game engine, state management, and UI.
- server/ — Teammate A's Node.js and TypeScript server, room orchestration, transport handlers, and server tests.
- shared/ — TypeScript types for the frozen protocol, maintained jointly and kept consistent with docs/protocol.md.
- docs/ — official project context, ownership split, frozen protocol, and implementation plan.
- en.subject.pdf — official project specification.

Each application directory will be its own npm package. A root package, if used, will coordinate package installation and scripts; application dependencies belong to their respective packages. The plan's bootstrap step will establish the exact package-manager and build commands before they are documented as usable.

## Shared protocol types

`shared/src/protocol.ts` holds the compile-time shapes for docs/protocol.md; every type names the protocol section it mirrors. `shared/src/index.ts` is the entry point. `shared/fixtures/` has positive fixtures (the section 7 examples) and negative fixtures (`@ts-expect-error` lines that must not compile).

Verified command, run from `shared/` after `npm install`:

- `npm run typecheck` — typechecks the types and both fixture files. It fails if a negative fixture starts compiling.

How client and server link to `shared/` is not decided yet.

## Ownership and constraints

Teammate A owns server-side room and player management, host assignment and migration, lifecycle and winner state, shared piece distribution, spectrum relay, penalty routing, HTTP static serving, and server tests.

Teammate B owns the React client, browser URL routing, pure 10×20 board and piece logic, spectrum calculation, penalty-row application, and interface. Client code must not use this outside custom Error subclasses and must follow the specification's HTML/CSS layout restrictions.

TypeScript types help both sides share the protocol shape, but they do not replace server-side payload validation. Do not change the frozen event contract without agreement from both teammates.

## Start here

1. Read en.subject.pdf.
2. Review docs/work-split.md and the frozen docs/protocol.md.
3. Follow docs/teammate-a-implementation-plan.md for Teammate A's work.

The repository reset intentionally removed the old package scripts, so install, build, test, and coverage commands are not available yet. The bootstrap step will add and verify them using the team's declared Node.js and npm versions. The current development environment reports Node.js 26.14.0 and npm 11.21.3; the package requirements will be recorded and tested during bootstrap.
