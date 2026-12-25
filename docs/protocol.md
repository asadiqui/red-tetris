# Red Tetris Client/Server Protocol

**Status: frozen. Mandatory contract reviewed and agreed on 2026-12-08; amended with the five-member room-capacity rule on 2026-12-21; bonus contract jointly accepted on 2026-12-22.** This document chooses concrete event names and payloads to let both sides implement compatible stubs. Those choices fill gaps left open by the official specification; they are not additional requirements from the PDF. If a decision changes, update this document and both implementations together.

## 1. Source requirements and scope

The official project specification requires HTTP plus Socket.IO communication, a named room and player name from `/<room>/<player_name>`, host-controlled start/restart, host migration, no joins during a running round, solo and multiplayer play, concurrent games, shared pieces at identical positions/coordinates, real-time 10-column spectra, and `n - 1` indestructible penalty lines sent to opponents when a player clears `n` lines (PDF V.1–V.2.2, pp. 6–8). It does not specify event names, payload schemas, a randomizer, retry rules, host election order, or solo top-out presentation.

This contract assigns the browser board and game calculations to Teammate B. The server owns room membership, host/lifecycle state, shared piece ordering and distribution, spectrum relay, penalty routing, and winner selection. The server does not reproduce the browser's board simulation.

## 2. Wire conventions

- Use Socket.IO events with the names and JSON-compatible payloads below. Do not use the boilerplate's generic `action` event for new game messages.
- A command is a client-to-server event with a Socket.IO acknowledgement callback. Its response is `{ "ok": true, "data": ... }` or `{ "ok": false, "error": { "code": "...", "message": "..." } }`.
- Every command except `piece:request` includes a client-generated `requestId` string (1–64 characters). `piece:request` is a pure read by index and is already idempotent, so it carries no `requestId`. Request IDs are scoped to a socket connection. Retrying the same command with the same `requestId` and identical payload returns the original acknowledgement and does not repeat side effects. Reusing the ID with a different payload returns `REQUEST_ID_REUSED`.
- Server notifications are server-to-client events and have no acknowledgement. The server sends room notifications only to the relevant Socket.IO room. For a player-originated update that is relayed to opponents, exclude the sender.
- The server associates each socket with its joined room and server-assigned `playerId`. After join, commands do not accept a room or player ID from the client; identity and room scope come from the socket membership. `roundId` is required for round-scoped commands.
- Room keys are case-sensitive. The client parses exactly two non-empty path segments after the leading slash, percent-decodes each once, trims surrounding whitespace, and passes the resulting `room` and `playerName`. The proposed validation limit is 1–64 characters after trimming; reject control characters. The client also rejects a `playerName` whose text from the last `.` on, ignoring case, is one of the HTTP server's static file extensions (`.css`, `.gif`, `.html`, `.ico`, `.jpeg`, `.jpg`, `.js`, `.json`, `.map`, `.png`, `.svg`, `.webp`, `.woff`, `.woff2`): the server answers a path ending that way with 404, so the address could never be opened or reloaded (amendment for #37, 2026-12-22). Room names are not affected, because only the last segment is checked. Duplicate display names are allowed because `playerId` is the identity.
- Payloads with missing fields, wrong types, out-of-range values, or unexpected room/game state are rejected with a defined error acknowledgement. A malformed event must not mutate state or broadcast to another room.

## 3. Client/server responsibilities

| Concern | Owner and contract |
|---|---|
| URL parsing and sending `room:join` | Client parses `/<room>/<player_name>`; server validates the values and associates the socket. |
| Board, piece shapes/rotations, movement, collision, line clearing, penalty-row insertion, and top-out detection | Client pure functions (Teammate B). The server does not calculate or store a player's 10×20 board. |
| Piece order and spawn descriptor | Server stores one sequence per room round and returns the same descriptor at a given index to every player. |
| Spectrum calculation | Client derives the ten column heights from its board. Server validates and relays the array. |
| Line-clear detection/count | Client reports a completed clear. Server validates the count, computes `max(0, n - 1)`, and routes the penalty notification. It does not independently adjudicate the board. |
| Top-out detection | Client detects that a piece cannot enter the field and reports it once. Server marks the player eliminated and decides whether the room has a winner/game-over state. |
| Host, room lifecycle, active-player count, and winner | Server is authoritative and enforces host-only operations. |

## 4. Room and round state

The proposed server room phases are `waiting`, `running`, and `over`.

- The first connected player becomes host. When a host leaves, the earliest-joined remaining connected player becomes host; notify the room. If no players remain, delete the room and its in-memory state.
- A solo room may start. A host can start only from `waiting`; `game:start` changes the phase to `running` and creates a new `roundId`.
- Reject joins while the phase is `running` with `ROOM_LOCKED`. A completed `over` room accepts joins for its next round. A host's `game:restart` from `over` immediately creates a new `roundId`, resets round-scoped state and starts a new round with all currently connected room members.
- A room accepts at most five connected members in `waiting` or `over`. A sixth join is rejected with `ROOM_FULL` and does not change membership or emit a join event. A leave or disconnect frees a slot; an eliminated player who remains connected still occupies one. During `running`, `ROOM_LOCKED` takes precedence even if the room already has five members.
- A disconnect removes the player. If the round is running, that player is treated as eliminated. Host migration is sent after membership changes. The running round ends when one active player remains; that player wins. If no active player remains, there is no winner.
- A solo top-out ends the round with `winner: null` and reason `solo_top_out`. This is a proposed resolution of a behavior the PDF does not specify. A host disconnect does not stop the round if other active players remain.
- `game:started` and `game:restarted` are sent to all room members. `game:over` is emitted once per round. Joiners admitted during `over` are part of the roster when the host restarts.
- **Refresh and reconnect.** There is no reconnect or rejoin mechanism. A browser refresh or a closed tab is a Socket.IO disconnect and is handled exactly like any other disconnect above. If the round is running, the player is eliminated and cannot return to it: opening the same `/<room>/<player_name>` URL sends a new `room:join`, which returns `ROOM_LOCKED`, and the client shows a "game in progress" screen until the round ends. In `waiting` or `over`, the same URL joins as a new player with a new `playerId`. A rejoin token that restores a running player is out of scope for the mandatory part.
- **After `game:over`.** Every client stops its game loop and input handling when it receives `game:over`, including the winner's client. Eliminated players stay in the room and keep receiving `spectrum:updated` for the remaining players until `game:over`, so they can keep watching.

## 5. Events and payloads

### 5.1 Join and leave

**Client → server command: `room:join`** (only before joining a room)

```json
{
  "requestId": "join-1",
  "room": "red",
  "playerName": "Alice"
}
```

Success acknowledgement:

```json
{
  "ok": true,
  "data": {
    "room": "red",
    "player": { "playerId": "server-id-1", "playerName": "Alice", "host": true, "active": true },
    "phase": "waiting",
    "roundId": null,
    "players": [{ "playerId": "server-id-1", "playerName": "Alice", "host": true, "active": true, "spectrum": null }]
  }
}
```

Notify existing room members with `room:playerJoined` carrying `{ "player": { "playerId", "playerName", "host", "active" } }`. When the first member becomes host, also emit `room:hostChanged` with `{ "playerId", "playerName" }` to the room. The joiner's acknowledgement is its own join notification.

**Client → server command: `room:leave`**

```json
{ "requestId": "leave-1" }
```

Success acknowledgement data is `{ "room": "red" }`. Notify the other members with `room:playerLeft` carrying `{ "playerId", "playerName", "reason": "leave" }`. A Socket.IO disconnect performs the same membership removal with reason `disconnect`; clients need not send `room:leave` when the socket is already closed.

After removal, emit `room:hostChanged` if host identity changed. Destroy an empty room. For a running round, also process the departing player as eliminated before deciding whether to emit `game:over`.

### 5.2 Start, restart, and game over

**Client → server commands:** `game:start` and `game:restart`. Both carry `{ "requestId": "..." }`; room/player identity is taken from the socket.

`game:start` is host-only and valid only in `waiting`. `game:restart` is host-only and valid only in `over`. Success data is `{ "roundId": "round-opaque-id", "players": [ ...active player summaries... ] }`. Emit respectively:

- `game:started`: `{ "roundId", "players" }`
- `game:restarted`: `{ "roundId", "players" }`

The player summary is `{ "playerId", "playerName" }`. A start or restart is valid with one player or more. Duplicate or invalid transitions return `GAME_ALREADY_RUNNING`, `GAME_NOT_OVER`, or `HOST_ONLY` as appropriate.

**Server → room notification: `game:over`**

```json
{
  "roundId": "round-opaque-id",
  "winner": { "playerId": "server-id-2", "playerName": "Bob" },
  "reason": "last_player"
}
```

For no remaining player or solo top-out, `winner` is `null`; use reason `no_active_players` or `solo_top_out`. `game:over` is emitted once only. A later round uses a new `roundId`.

### 5.3 Shared piece sequence

**Client → server command: `piece:request`**

```json
{ "roundId": "round-opaque-id", "fromIndex": 0, "count": 5 }
```

The room has one shared sequence per round, indexed from zero. The server keeps no per-player cursor: a request returns the descriptors at indices `fromIndex` through `fromIndex + count - 1`, in order, and a player's timing or request order never changes what any index contains. If the sequence is not yet long enough, the server extends it, caches the new descriptors, and returns them. Any later request for the same index, from any player, returns the exact cached descriptor. `fromIndex` is a non-negative integer and `count` is an integer from 1 to 16. Values outside those ranges, a non-integer value, or an index unreasonably far past the end of the sequence returns `BAD_REQUEST`. Repeating a request is safe because it has no side effect beyond extending the cached sequence.

The client should request ahead of the piece it is playing, because it needs the next piece for the preview. A suggested pattern is to ask for the first five pieces when `game:started` or `game:restarted` arrives, then ask for another batch when fewer than two unplayed pieces are buffered. This avoids waiting on a network round trip at each spawn.

Success data contains `pieces`:

```json
{
  "pieces": [
    { "roundId": "round-opaque-id", "index": 0, "type": "O", "origin": { "x": 3, "y": 0 }, "rotation": 0 },
    { "roundId": "round-opaque-id", "index": 1, "type": "I", "origin": { "x": 3, "y": 0 }, "rotation": 0 }
  ]
}
```

`type` is one of `I`, `J`, `L`, `O`, `S`, `T`, or `Z`. The proposed client coordinate convention is a 10-column by 20-row board with `(0,0)` at its top-left, x increasing right and y increasing down. A piece uses a canonical 4×4 shape frame; `origin` is the frame's top-left board coordinate. `rotation` is a clockwise quarter-turn count `0`–`3` from the client's canonical original shape. The proposed spawn descriptor for every type is origin `(3,0)` and rotation `0`.

The exact randomizer and cross-round seed behavior remain implementation choices; the server must create/cache each round's sequence once and preserve each indexed descriptor within that round. The contract does not require a 7-bag or repeatability between rounds.

### 5.4 Spectrum

**Client → server command: `spectrum:update`**

```json
{
  "requestId": "spectrum-alice-4",
  "roundId": "round-opaque-id",
  "sequence": 4,
  "heights": [0, 2, 5, 8, 10, 7, 3, 1, 0, 0]
}
```

`sequence` is a monotonically increasing integer per player per round, starting at 1. `heights` must contain exactly ten integers from 0 to 20 inclusive. The server accepts only newer sequences and relays `spectrum:updated` to the other room members with `{ "roundId", "playerId", "playerName", "sequence", "heights" }`. Duplicate/older sequences receive success data `{ "ignored": true }` and are not rebroadcast. No numeric latency or update interval is specified. The stack only changes when a piece locks, when lines clear, and when penalty rows are inserted, so the client should publish a spectrum on those three events and not on every frame.

A spectrum of `null` (as in the `room:join` acknowledgement) means no spectrum has been published yet. Clients render it as ten zeros. At `game:started` and `game:restarted`, every client resets all stored opponent spectrums to ten zeros and restarts its own `sequence` at 1.

### 5.5 Line clears and penalty lines

**Client → server command: `game:linesCleared`**

```json
{
  "requestId": "clear-alice-1",
  "roundId": "round-opaque-id",
  "eventId": "alice-clear-1",
  "count": 2
}
```

`count` must be an integer from 1 to 4, because a single locked piece can clear at most four rows. Any other value returns `INVALID_LINE_COUNT`. The client emits this after its pure engine clears the lines. The server computes `penaltyCount = max(0, count - 1)`. Success data is `{ "penaltyCount": 1 }`. For a positive penalty, emit `penalty:received` to every other active player in the room, never to the sender:

```json
{
  "roundId": "round-opaque-id",
  "fromPlayerId": "server-id-1",
  "count": 1,
  "indestructible": true
}
```

One cleared line yields zero penalty and no `penalty:received` event. `eventId` values are scoped to the sending player, event type, and round. Repeating a line-clear `eventId` returns the original acknowledgement without broadcasting another penalty. The recipient's client inserts the indestructible rows at the bottom of its own board; only active opponents receive the event, so target their sockets rather than eliminated clients who remain connected to the room.

**Penalties and elimination.** The server never sends `penalty:received` to a player it has already marked eliminated, and it drops a penalty whose `roundId` is no longer current. A penalty can still reach a player who has topped out locally but whose `player:topOut` the server has not processed yet. That is harmless: the client ignores any `penalty:received` once it has reported its own top-out or has received `game:over`.

**When the client applies penalty rows.** The client queues received penalty rows and inserts them when the next piece spawns, not while a piece is falling. If several arrive before that spawn, their counts are added together. Insertion pushes the existing stack up. If that pushes blocks above the top of the field, or the next piece then cannot enter, the client reports `player:topOut` as in section 5.6. This is a client-side choice and does not change any message.

### 5.6 Top-out and elimination

**Client → server command: `player:topOut`**

```json
{
  "requestId": "topout-alice-1",
  "roundId": "round-opaque-id",
  "eventId": "alice-topout-1"
}
```

The client sends this once when its engine cannot place a newly supplied piece in the field. The server marks that socket's player inactive and emits `player:eliminated` to the room with `{ "roundId", "playerId", "playerName", "reason": "top_out" }`. Repeated top-out event IDs are idempotent. The server then applies the lifecycle rules in section 4 and emits `game:over` if appropriate. Top-out messages for a stale round or already over game return an error/no-op acknowledgement and do not change a later round.

## 6. Error codes

All command errors use the acknowledgement error envelope. At minimum implement these codes:

| Code | Meaning |
|---|---|
| `BAD_REQUEST` | Missing field, wrong type, invalid string, or invalid range. |
| `ALREADY_JOINED` | Socket already belongs to a room. |
| `NOT_IN_ROOM` | Command requires a room membership. |
| `ROOM_LOCKED` | Join attempted during a running round. |
| `ROOM_FULL` | Join attempted in `waiting` or `over` when the room already has five connected members. |
| `HOST_ONLY` | Non-host attempted a start/restart operation. |
| `GAME_ALREADY_RUNNING` | Start attempted outside `waiting`. |
| `GAME_NOT_OVER` | Restart attempted before `over`. |
| `GAME_NOT_RUNNING` | Piece, spectrum, clear, or top-out command outside a running round. |
| `PLAYER_NOT_ACTIVE` | Player has already been eliminated from this round. |
| `ROUND_MISMATCH` | Command carries a stale or unknown `roundId`. |
| `INVALID_SPECTRUM` | Spectrum length or values violate section 5.4. |
| `INVALID_LINE_COUNT` | Clear count is not an integer from 1 to 4. |
| `REQUEST_ID_REUSED` | A request ID was reused with different command data. |

An implementation may add specific error codes, but must preserve the envelope and room isolation. Never trust a payload `room`, `playerId`, `host`, `penaltyCount`, or `winner` supplied by the client; those values are derived from the socket and server state.

## 7. Contract fixtures for integration

These examples are normative for the proposed contract and should be implemented as shared fixtures once Teammate B approves it.

1. **Solo:** Alice joins `solo` and is host; host starts; Alice requests piece index 0; Alice reports top-out; server emits `game:over` with `winner: null`, `reason: "solo_top_out"`.
2. **Different request timing, same pieces:** Alice and Bob join `duo` and start the same `roundId`. Alice requests `fromIndex: 0, count: 2` first. Later Bob sends the same request. For this fixture, both receive `{type:"O", origin:{x:3,y:0}, rotation:0}` at index 0 and `{type:"I", origin:{x:3,y:0}, rotation:0}` at index 1. Alice's earlier request does not change what Bob receives, and Bob can also ask for a single index such as `fromIndex: 1, count: 1` and get the same cached descriptor.
3. **Penalty counts:** Alice reports `count: 1`; acknowledgement says `penaltyCount: 0` and no opponent event occurs. Alice then reports a new event with `count: 2`; acknowledgement says `penaltyCount: 1`, Bob receives one indestructible line, and Alice receives no penalty event.
4. **Host migration:** Alice is host in `duo`; Alice disconnects; Bob receives `room:playerLeft` and `room:hostChanged` and becomes the host. If the round was running, Bob's round continues.
5. **Late join:** Alice starts room `red`; Charlie's `room:join` for `red` is rejected with `ROOM_LOCKED`. Charlie can join a different room `blue` while `red` is running.
6. **Room isolation:** Alice in `red` publishes a spectrum or causes a penalty. Members of `blue` receive neither notification. In `red`, spectrum and penalty notifications go only to peers, never back to the sender.
7. **Refresh during a running round:** Alice and Bob are playing in `duo`. Alice refreshes her tab. Bob receives `room:playerLeft` with reason `disconnect` and, as the last active player, `game:over` with Bob as winner and reason `last_player`. Alice's new socket sends `room:join` for `duo` and gets `ROOM_LOCKED` if a new round has started, or joins as a new player if the room is in `over` or `waiting`.
8. **Penalty after top-out:** Alice tops out and Bob clears 2 lines before the server has processed Alice's `player:topOut`. If Alice's client receives `penalty:received`, it ignores it. Once the server has marked Alice eliminated it sends her no further penalties.
9. **Room capacity:** Five players can join `red`; a sixth is rejected with `ROOM_FULL` and no `room:playerJoined` event is emitted. The sixth player can join `blue`. After one member leaves `red`, the sixth player can join it. If `red` is running, the rejection is `ROOM_LOCKED` even when five players are already members.

## 8. Agreed decisions

The PDF and work split do not determine the following details. Both teammates reviewed and agreed them: `room:join` path validation limit and case behavior; first-joined host migration policy; `waiting`/`running`/`over` transitions and join window after game over; disconnect-as-elimination and solo-top-out behavior; 4×4 canonical frame and `(3,0)` spawn; batched index-based piece requests (no per-player cursor, no `requestId`, count of 1–16); spectrum sequence/value validation and publish timing; the 1–4 line-clear limit; no reconnect (a refresh during a running round eliminates the player); clients stopping on `game:over`; penalty handling after elimination; penalty rows applied at the next spawn; and client-reported line-clear/top-out authority. Both teammates also agreed on 2026-12-21 to cap a room at five connected players while joinable (`waiting`/`over`) and return `ROOM_FULL` for a sixth join. `ROOM_LOCKED` takes precedence during a running round.

No application handlers are implemented by this document. Step 2 onward can implement against this contract. Any later change needs both teammates' agreement and an update to this document and both implementations.

## 9. Agreed bonus contract

Both teammates accepted these bonus-only decisions on 2026-12-22 after review of PR #33. They do not change mandatory gameplay when bonus behavior is unused. The detailed rationale and examples remain in [`docs/bonus-contract-proposal.md`](bonus-contract-proposal.md). Shared TypeScript definitions and positive/negative compile-time fixtures are in `shared/`.

Revised on 2026-12-24 with the decisions from the PR #53 review: Nintendo points (9.1), scores kept per mode and the old score file archived (9.2, 9.3), and the Score Rush mode (9.4, 9.5). The 2026-12-25 scoring amendment adds successful soft-drop points and applies the per-player level multiplier in every mode; it is included in the current implementation PR for teammate review. Where this section and `docs/bonus-contract-proposal.md` differ, this section wins.

### 9.1 Scoring and score notifications

The server awards points for each accepted `game:linesCleared` command using the validated clear count: 1 line = 40 points, 2 = 100, 3 = 300, and 4 = 1200, multiplied by the player's level plus one. Each player's level starts at 0 and increases by one per 10 lines accepted in that round, in every mode. The award uses the level before that clear. Each accepted `game:softDrop` command awards 1 point for one grid cell that the client moved down using the soft-drop control. Soft-drop points are not multiplied by level. The client sends no score total. The server trusts these client reports in the same way it trusts line-clear reports; this is a casual score, not cheat-resistant. `penaltyCount` remains `max(0, count - 1)` and is returned alongside the line-clear score fields.

**Client → server command: `game:softDrop`**

```json
{ "requestId": "soft-7", "roundId": "round-opaque-id", "eventId": "soft-7" }
```

One command represents exactly one successfully moved grid cell caused by the player's soft-drop input. Do not report gravity ticks, a blocked soft drop, a hard drop, or a piece-lock tick. The server validates room membership, current round, running phase, active player, and opaque IDs. Missing membership returns `NOT_IN_ROOM`, malformed IDs return `BAD_REQUEST`, a wrong round returns `ROUND_MISMATCH`, a non-running round returns `GAME_NOT_RUNNING`, and an eliminated sender returns `PLAYER_NOT_ACTIVE`. Repeating an accepted `eventId` for that player and round replays its original acknowledgement without awarding again. Rejected commands do not change the score. The acknowledgement is `{ "ok": true, "data": { "scoreAwarded": 1, "totalScore": 141 } }`; each accepted command also emits `score:updated` to the room using the existing payload shape.

An accepted event is identified by the sending player and `eventId` within its round. Repeating an accepted event ID replays its original acknowledgement, including `penaltyCount`, `scoreAwarded`, and `totalScore`, and emits no additional penalty or score notification. A new event ID represents a new clear. Invalid counts, stale rounds, ended rounds, inactive players, or malformed payloads do not change the score.

The acknowledgement for an accepted clear is:

```json
{ "ok": true, "data": { "penaltyCount": 1, "scoreAwarded": 100, "totalScore": 140 } }
```

After each accepted clear or soft-drop cell, the server emits `score:updated` to every member of that room, including the sender:

```json
{
  "roundId": "round-opaque-id",
  "playerId": "server-id-1",
  "playerName": "Alice",
  "scoreAwarded": 100,
  "totalScore": 140
}
```

Each round starts with zero scores, including a restart. These values describe the current in-memory round score; the acknowledgement does not claim that the completed result has been persisted.

### 9.2 Completed-round persistence

Persist one result per player per completed round, keyed by `(roundId, playerId)`. Record zero-score results too. To bound memory and file growth, retain the 50 highest individual results **of each mode** by the leaderboard order in section 9.3: score descending, then `completedAt`, `roundId`, and `playerId` ascending. When a mode is full, a lower-ranked result of that mode may be dropped; a new result displaces an existing one only when it ranks higher in the same mode. The cap matches the leaderboard's maximum `limit` of 50.

Both teammates agreed during PR #41 review to retain the top 50 results using the leaderboard order, and during PR #53 review to do so per mode.

The score file uses `version: 2`. A `version: 1` file holds results from the earlier points, which are not comparable, so it is archived rather than loaded. The server does this once, when it first loads the file:

| Score file found | Server behavior |
| --- | --- |
| none | start with an empty leaderboard |
| `version: 1` | rename it to a backup in the same directory (`scores.json` becomes `scores.v1.json`), log it, and start an empty `version: 2` leaderboard |
| `version: 1`, backup name taken | use another free name; never overwrite an existing backup |
| `version: 1`, rename fails | leave the file untouched, log the error, and keep new results in process memory only |
| `version: 2` | load it |
| anything else | treat it as a storage read failure (section 9.3) and do not overwrite the file |

Keep the player-entered `playerName` as a display label; duplicate names are distinct players. The URL name and in-memory player ID are not authenticated identities. The leaderboard is a casual, unverified high-score board under the existing client-report trust model.

Use one local JSON file, configured by `RED_TETRIS_SCORE_FILE` and defaulting to `server/data/scores.json`. Serialize writes in the single server process and replace the file atomically. No database, account system, or multi-process guarantee is part of this contract. Persistence survives a process restart only if the configured path remains on the same durable filesystem; replacing an ephemeral container requires a mounted persistent volume, which this project does not assume.

When a round ends, enqueue a record for every player who was in it, including players who scored zero or were removed after top-out/disconnect. Recording is idempotent. Do not wait for persistence before emitting mandatory `game:over`. If storage fails, retain the result in process memory and log the failure; do not claim that the result was persisted. A failed or stalled write must not alter the winner, delay acknowledgements, or suppress lifecycle notifications.

### 9.3 Leaderboard HTTP contract

`GET /leaderboard.json?mode=classic&limit=10` returns `{ "entries": [...] }` with HTTP 200, holding only results of that mode. `mode` is one of the section 9.4 modes and defaults to `classic`. Reject an unknown, empty, or repeated `mode` with HTTP 400 and the `BAD_REQUEST` body below. The default limit is 10; accept integer values 1 through 50. Reject malformed, empty, out-of-range, fractional, or repeated `limit` values with HTTP 400 and `{ "error": { "code": "BAD_REQUEST", "message": "..." } }`. A mode without results returns `{ "entries": [] }`.

Each entry is `{ "playerName", "score", "completedAt", "mode" }`. Sort by score descending, then `completedAt` ascending, then `roundId` ascending, then `playerId` ascending for stable ties. Return at most the requested number of entries. A storage read or parse failure returns HTTP 500 with `{ "error": { "code": "INTERNAL_ERROR", "message": "Unable to read the leaderboard." } }`; do not expose paths or exception text. The route has one path segment and does not consume a valid two-segment game URL.

### 9.4 Room modes

New rooms default to `classic`, which preserves mandatory gameplay.

| Mode | Fall speed | Round end and winner |
| --- | --- | --- |
| `classic` | 500 ms per row | last player standing (section 5.2) |
| `increased_gravity` | 250 ms per row | last player standing (section 5.2) |
| `score_rush` | by the player's level (section 9.5) | highest score (section 9.5) |

The host can send `room:setMode` with `{ "requestId", "mode" }` in `waiting` or `over`. Success acknowledges `{ "mode" }` and emits `room:modeChanged` with the same data to all room members. A non-host receives `HOST_ONLY`; a request during `running` receives `GAME_ALREADY_RUNNING`; an unknown mode receives `BAD_REQUEST`. Rejections do not change the mode or broadcast.

The current mode is included in bonus `room:join` acknowledgement data, and in `game:start`/`game:restart` acknowledgement data and `game:started`/`game:restarted` notifications. A new room is `classic`; its selection remains while the room exists and is removed with the room. Board rules, the piece sequence, and penalties are the same in every mode. The client owns the selection UI and applies the interval; the server validates, stores, and relays the selected mode.

The bonus `GAME_ALREADY_RUNNING` use is specifically a `room:setMode` attempt during `running`; section 6's mandatory start/restart meanings remain unchanged. All bonus commands use the existing acknowledgement envelope and must preserve room isolation.

### 9.5 Score Rush

This section applies only to rounds played in `score_rush`.

**Levels.** The level rule in section 9.1 applies in every mode. Score Rush additionally uses each player's level for fall speed. Client and server count lines from the same accepted clears, so level is not sent. Replaying an accepted `eventId` adds neither points nor lines.

The client sets the fall speed from the player's level:

| Level | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 and up |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ms per row | 800 | 715 | 630 | 550 | 465 | 385 | 300 | 215 | 135 | 100 |

The speed stops changing at level 9; the level and its points keep growing.

**Round end.** A player who tops out is eliminated as in section 5.6 but keeps their score and can still win. A player who leaves or disconnects forfeits, whatever their score. In a round that started with two or more players, the server checks after every top-out, departure, and accepted clear:

| Active players | Situation | Result |
| --- | --- | --- |
| 2 or more | any | the round goes on |
| 1 | their score is below the best score of the other members still in the room | the round goes on |
| 1 | their score equals or beats it, or there is no other member | the round ends and they win |
| 0 | at least one member of the round is still in the room | the round ends; the highest score among those members wins, and on a tie the one eliminated last |
| 0 | the room is empty | no winner; the room is removed, there is nobody to notify, and the results are still recorded |

The server then emits `game:over` with a winner and the reason `highest_score`, which only this mode uses:

```json
{
  "roundId": "round-opaque-id",
  "winner": { "playerId": "server-id-1", "playerName": "Alice" },
  "reason": "highest_score"
}
```

When a clear ends the round, `score:updated` is emitted before `game:over`. A round that started with one player ends at the top-out with `solo_top_out` and no winner, as in section 4.
