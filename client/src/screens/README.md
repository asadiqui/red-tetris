# Screens and routing

`main.tsx` wraps `App` in React Router's `BrowserRouter`. `App` has three routes, each wrapped in `Page`, which puts `GameHeader` above the screen and passes it the route's room (or `null`):

- `/` renders `LandingScreen`: two forms, Create game and Join game, each with its own name field. Both only build a room address with `roomPath` (`src/routing/roomPath.ts`) and navigate to it; the address stays the only way into a room. Create makes a 4-character code from an alphabet without 0/O or 1/I. Join takes the code as typed (trimmed, case kept). The fields use the same `validateRouteValue` as the address check, and also refuses `.` and `..`, which browsers drop from paths. The name of the last join (`session.lastPlayerName`, memory only) fills both name fields; after that they change independently.
- `/:room/:playerName` renders `RoomRoute`, which validates the two params and then renders `RoomScreen`. `RoomScreen` creates the room connection, joins on mount and disposes on unmount. Its key is the room and name, so a different address gets a fresh connection.
- `*` (any other path) renders `InvalidUrlScreen`, with a Go to home link.

## Header

`GameHeader` has no logo (the landing page shows the logo and wordmark); its only heading is a visually hidden `<h1>Red Tetris</h1>` (the landing page shows the visible wordmark). The left side says where you are: on room pages Leave, then the room name, Copy (hidden in the waiting room, which has its own, and during a round, when nobody can join) and the connection, a green dot spelled out only when it is not live. The right side holds what you can open (`HeaderMenu`), or Pause during a round. Below `md` the three panels fold into a Menu button, so the bar stays on one line. "In a round" means a room page with `session.phase === 'running'`; the session keeps its last phase after leaving, so the landing page never counts.

| Where                 | Leaderboard, How to play, Settings | Leave                                                                                          |
| --------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| Landing, invalid page | shown                              | not shown                                                                                      |
| Room, outside a round | shown                              | one click                                                                                      |
| Room, in a round      | hidden; an open panel closes       | two clicks within 3 s ("Leave and forfeit?") while you still play; one click after you top out |

The three panels are modal dialogs and share `useModalKeys` (`src/components/useModalKeys.ts`): focus moves in on open, Tab stays inside, Escape closes, and focus returns to the opener.

Leaderboard (`LeaderboardPanel`) is a side panel that slides in from the right and out again before it is removed; with reduced motion, or when a round starts, it goes at once. It has one tab per mode in `MODES` (`ModeTabs`; Left, Right, Home and End switch too) and opens on the room's mode, or on Classic outside a room. A tab loads its top 50 when first opened and on Refresh, and keeps them until the panel closes; leaving a tab cancels its load, which starts again on return. A spinner shows while scores load; it stays still with reduced motion. Each tab shows 10 scores, and Show more reveals 10 more at a time. A failed load shows an error and "Try again" on that tab, and keeps any scores already shown. Names are not accounts, so no row is marked as yours.

Pause (`PauseButton`) is shown only while a solo round is running; the P key does the same. `PlayingScreen` hides the board while paused, so a pause gives no time to plan. The server is not told, because it has no clock for a round.

Settings offers the piece colours as three tiles, a radio group. `PalettePreview` draws the same small pile in each palette, with one of every piece, and only the chosen palette's description is visible.

The sound switch and the volume are in Settings. Settings is hidden during a round, so the M key (`SoundShortcut`, mounted once in `App`) turns the sound on or off at any time and shows a short message. It ignores M in a text field, with Ctrl, Cmd or Alt, and while held. Space is the hard drop, so Pause (`useKeepSpaceForGame`) drops focus after a mouse click and ignores Space while you play. Keyboard users keep their focus and can press it with Enter.

Leave navigates to `/`, which unmounts `RoomScreen`; its cleanup disposes the connection, and the server treats the closed socket as leaving. The first click of a forfeit drops focus, so a Space press for hard drop cannot confirm it.

## Address rules

Protocol section 1: two path segments, each percent-decoded once and trimmed, 1–64 characters, no control characters, room names case-sensitive.

React Router splits the path, sends anything without exactly two non-empty segments to `*`, and decodes each param once. `validateRouteParams` (`src/routing/validateRoute.ts`) does the rest: it trims each value, allows 1–64 characters and rejects control characters (U+0000–U+001F, U+007F). These limits match the server's `normalizeRoomValue`, so the client never sends a value the server would reject.

| Path                                                                   | Result                                     |
| ---------------------------------------------------------------------- | ------------------------------------------ |
| `/red/alice`, `/Red/Alice`                                             | ok, case kept                              |
| `/red%20room/x`, `/%20red%20/x`                                        | `red room`; trimmed `red`                  |
| `/%2520/x`                                                             | `%20` (decoded once)                       |
| `/a%2Fb/x`                                                             | room `a/b`                                 |
| `/red/alice/`                                                          | ok: the router ignores it                  |
| `/`, `/red`, `//alice`, `/red//`, `/a/b/c`                             | wrong shape (`*` route)                    |
| `/%20/alice`                                                           | empty after trimming                       |
| 65 characters after trimming                                           | too long                                   |
| `%00`–`%1F`, `%7F` after trimming                                      | control character                          |
| malformed encoding (`/red/100%`)                                       | kept as typed: name `100%`                 |
| name ending in a server file extension (`/red/bob.png`, `/red/bob.JS`) | refused: the server would answer 404 (#37) |
| room ending in one (`/red.png/bob`)                                    | ok: only the name ends the address         |

`validatePlayerName` refuses a name whose text from the last dot on is in `SERVER_FILE_EXTENSIONS`, the extensions the game server serves as files; the landing page's name fields use the same check. `net/serverIntegration.test.ts` asks the real server about 33 extensions (the 14 it serves as files today and 19 common others), so an extension added or removed on either side fails a test.

Two rows are React Router's behavior, not ours: a trailing slash still matches, and a segment that is not valid percent-encoding is passed through undecoded instead of rejected. Both results are still values the server accepts.

Every rejection explains the problem and the expected `/<room>/<player_name>` shape.

## Which screen

| Route   | `session.phase`   | Screen                                                                                                                                                                                                                                                                              |
| ------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| invalid | any (no join)     | `InvalidUrlScreen`                                                                                                                                                                                                                                                                  |
| valid   | `idle`, `joining` | `JoiningScreen`                                                                                                                                                                                                                                                                     |
| valid   | `waiting`         | `LobbyScreen` (waiting room): room code with Copy code, five player slots, mode tiles; Play solo or Start with n players for the host only, others see the same tiles and whom they wait for                                                                                        |
| valid   | `running`         | `PlayingScreen`: board, next piece, your score, a mode tag outside `classic`, your level in `score_rush`, opponents with their scores; runs the game loop; "You are out" after top-out                                                                                              |
| valid   | `over`            | `GameOverScreen`: winner or "No winner", reason, final scores ranked, final board and spectrums, mode switch and Restart (host only); others see the next round's mode. With no reason (joined after the round ended), it says the round ended before you joined and shows no board |
| valid   | `locked`          | `GameInProgressScreen` (join refused with `ROOM_LOCKED`)                                                                                                                                                                                                                            |
| valid   | `error`           | `ErrorScreen` with `lastError.message`                                                                                                                                                                                                                                              |
| valid   | `disconnected`    | `DisconnectedScreen`: the connection was lost or never opened; reload to join again                                                                                                                                                                                                 |

Start, Restart and the mode selector call the connection's `RoomCommands`, and `PlayingScreen` gets the connection's `pieceSource`. `RoomConnection` and `ConnectRoom` are in `src/game/roomCommands.ts`. `main.tsx` passes `createSocketRoom(openGameSocket)` from `src/net/`; tests use `createOfflineRoom(pieceSource)` or a fake connection. The lobby, playing and game-over screens show the last command the server refused (`CommandError`, from `session.lastError`).

## Components

- `Board`: 200 square cells in a CSS Grid inside a `CyberFrame`; the falling piece is merged onto a copy by `selectVisibleBoard`. Its width shrinks with the window height so all 20 rows fit, and from `md` with the window width so the side panels fit. Piece and penalty cells use the bevelled `.cell-block` style from `index.css`. A hard drop shows a 150 ms trail and a small bump of the frame, in CSS only: the piece has already locked, and reduced motion turns both off. A line clear shows a 300 ms bright bar over each cleared row in the same way: the rows are already gone from the board, so the animation never delays play. With reduced motion the bar only fades, without moving.
- `CyberFrame`: a panel with cut corners and a glowing red edge (`.cyber-frame` in `index.css`); `size="small"` cuts smaller corners. Used by the landing card, the board and the side panels.
- `NextPiece`: the first buffered piece in its spawn rotation, in a 4×4 grid whose empty cells are transparent; empty while nothing is buffered.
- `PlayerSlots`: the waiting room's five places. Free ones are dashed from `sm`; below that the players are a list and one line says how many places are left.
- `ModeSelector`: the host's tiles, Classic, Fast (`increased_gravity`) and Score Rush, a radio group showing the mode the server confirmed; `compact` leaves out the descriptions. `ModeDisplay` shows other players the same tiles without controls, and announces a change to screen readers. `ModeTag` marks a Fast or Score Rush round on the playing screen. `MODES` in `modeText.ts` lists the modes offered as tiles and leaderboard tabs, with their names.
- `CopyButton`: copies text; says Copied or Copy failed (no clipboard API on plain http, or a refused write) for 1.5 s and announces it in a polite live region.
- `StarLink`: the landing page's link to star `belmqadem/red-tetris` on GitHub, opened in a new tab. It is only on the landing page, so it cannot take a player out of a round.
- `HowToPlay`: modal with controls (`controls.ts`, each checked against `game/keys.ts`), rules and invites. Escape, the backdrop or Close closes it; focus returns to the opener.
- `AnimatedBackground`: decorative CSS 3D scene; still when the player prefers reduced motion.
- `Arena`: lays out the board, the next-piece panel and the opponents for `PlayingScreen` and `GameOverScreen`. From `md` the opponents flank the board, alternating in join order (1st left, 2nd right, ...), so the left side takes the odd one and the right side also holds the next piece. With the five-player cap a side holds at most two cards, so nothing overflows. From `sm` they sit in two columns under the board; below that everything stacks. A solo round shows no opponent card, and the empty left column keeps the board centred. `splitOpponents` (`components/opponentSides.ts`) does the split; a player who tops out stays on their side.
- `OpponentList`: one side's compact cards, each in its own small frame and about 115 px tall: a status dot (green while playing, grey when out), the name (cut short with the full name on hover), a "Host" tag and, during a round, an "Out" tag, the score, then ten Flexbox bars scaled to 20 rows. A `null` spectrum is already ten zeros in the store.
- `RoundStatus`: the message above the board. In Score Rush a player who is out is told that the score still counts, and once one player is left, `selectChase` gives the points they still need. That line keeps its height in Score Rush, so a message never moves the board during play.
- `LevelPanel`: your Score Rush level and lines left to the next one. The number flashes on a new level, except with reduced motion.
- `ScorePanel`: your running score under the next piece, with thousands grouped (`12,500`) and announced politely to screen readers. `Scoreboard`: the game-over list of every member ranked by final score, equal scores in join order, your row highlighted and the winner tagged. In Classic and Fast the winner is the last player standing, so it can differ from the top score; in Score Rush the winner comes first among equal scores. Scores come from the server (bonus A2): `score:updated` for everyone and your own line-clear acknowledgement.

No `<table>`, `<canvas>` or SVG; tests check each screen. Shared panel, button and input classes live in `src/theme/ui.ts`.
