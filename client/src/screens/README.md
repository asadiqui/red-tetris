# Screens and routing

`main.tsx` wraps `App` in React Router's `BrowserRouter`. `App` has two routes:

- `/:room/:playerName` renders `RoomRoute`, which validates the two params and then renders `RoomScreen`. `RoomScreen` creates the room connection, joins on mount and disposes on unmount. Its key is the room and name, so a different address gets a fresh connection.
- `*` (any other path) renders `InvalidUrlScreen`.

## Address rules

Protocol section 1: two path segments, each percent-decoded once and trimmed, 1–64 characters, no control characters, room names case-sensitive.

React Router splits the path, sends anything without exactly two non-empty segments to `*`, and decodes each param once. `validateRouteParams` (`src/routing/validateRoute.ts`) does the rest: it trims each value, allows 1–64 characters and rejects control characters (U+0000–U+001F, U+007F). These limits match the server's `normalizeRoomValue`, so the client never sends a value the server would reject.

| Path                                       | Result                     |
| ------------------------------------------ | -------------------------- |
| `/red/alice`, `/Red/Alice`                 | ok, case kept              |
| `/red%20room/x`, `/%20red%20/x`            | `red room`; trimmed `red`  |
| `/%2520/x`                                 | `%20` (decoded once)       |
| `/a%2Fb/x`                                 | room `a/b`                 |
| `/red/alice/`                              | ok: the router ignores it  |
| `/`, `/red`, `//alice`, `/red//`, `/a/b/c` | wrong shape (`*` route)    |
| `/%20/alice`                               | empty after trimming       |
| 65 characters after trimming               | too long                   |
| `%00`–`%1F`, `%7F` after trimming          | control character          |
| malformed encoding (`/red/100%`)           | kept as typed: name `100%` |

Two rows are React Router's behavior, not ours: a trailing slash still matches, and a segment that is not valid percent-encoding is passed through undecoded instead of rejected. Both results are still values the server accepts.

Every rejection explains the problem and the expected `/<room>/<player_name>` shape.

## Which screen

| Route   | `session.phase`   | Screen                                                                                                                                                                                                       |
| ------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| invalid | any (no join)     | `InvalidUrlScreen`                                                                                                                                                                                           |
| valid   | `idle`, `joining` | `JoiningScreen`                                                                                                                                                                                              |
| valid   | `waiting`         | `LobbyScreen`: members, Start for the host only                                                                                                                                                              |
| valid   | `running`         | `PlayingScreen`: board, next piece, opponents; runs the game loop; "You are out" after top-out                                                                                                               |
| valid   | `over`            | `GameOverScreen`: winner or "No winner", reason, final board and spectrums, Restart (host only). With no reason (joined after the round ended), it says the round ended before you joined and shows no board |
| valid   | `locked`          | `GameInProgressScreen` (join refused with `ROOM_LOCKED`)                                                                                                                                                     |
| valid   | `error`           | `ErrorScreen` with `lastError.message`                                                                                                                                                                       |
| valid   | `disconnected`    | `DisconnectedScreen`: the connection was lost or never opened; reload to join again                                                                                                                          |

Start and Restart call the connection's `RoomCommands`, and `PlayingScreen` gets the connection's `pieceSource`. `RoomConnection` and `ConnectRoom` are in `src/game/roomCommands.ts`. `main.tsx` passes `createSocketRoom(openGameSocket)` from `src/net/`; tests use `createOfflineRoom(pieceSource)` or a fake connection. The lobby, playing and game-over screens show the last command the server refused (`CommandError`, from `session.lastError`).

## Components

- `Board`: 200 cells in a CSS Grid; the falling piece is merged onto a copy by `selectVisibleBoard`.
- `NextPiece`: the first buffered piece in its spawn rotation, in a 4×4 grid; empty while nothing is buffered.
- `Opponents`: every other member with ten Flexbox bars scaled to 20 rows, "(host)" and, during a round, "(out)". A `null` spectrum is already ten zeros in the store.

No `<table>`, `<canvas>` or SVG; tests check each screen.
