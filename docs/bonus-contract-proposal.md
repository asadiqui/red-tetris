# Red Tetris Bonus Contract Decisions

**Status: the original bonus rules were accepted by both teammates in PR #33. The image-scoring amendment dated 2026-12-25 is included in the current implementation PR for teammate review.** The wire contract is recorded in the bonus-only section of `docs/protocol.md`; this document retains the rationale and detailed fixtures. Mandatory protocol sections 1–8 remain unchanged. Implement bonus behavior only in its planned steps and keep classic defaults intact.

## Sources and boundaries

- The PDF's bonus section (VI, p. 11) suggests scoring, score persistence, and modes; it does not prescribe formulas, identity, storage, endpoints, or mode rules.
- The ownership split assigns score calculation/validation, persistence, leaderboard API, and room mode configuration to A. B owns score presentation and client gameplay/visual mode effects.
- The mandatory protocol remains the source for existing room, round, and line-clear behavior. Bonus additions must not change its default behavior.
- The existing server trusts validated client reports of line clears and top-outs because it does not simulate boards. A bonus score based on those reports is a casual game score, not a cheat-resistant ranking.

## Proposed decisions

### Score rules and trust

- Award line clears 40/100/300/1200 points for one/two/three/four lines, multiplied by level + 1. Each player gains one level for every 10 accepted lines in every mode. The awarded clear uses the level before that clear. A successful soft-drop cell awards 1 point without a level multiplier.
- The server calculates line-clear awards and running totals from validated `game:linesCleared` reports. The client reports one `game:softDrop` command only after a soft-drop input actually moves the piece down one cell. Gravity, blocked soft drops, locks, and hard drops award no soft-drop points. The client never submits a score total.
- The server follows the existing trust model: it validates soft-drop event membership, round, phase, active player, and event IDs, but does not simulate the board to prove the reported cell movement. Scores are casual and unverified.
- An accepted `eventId` awards points once. A retry with the same request/event ID replays the existing acknowledgement and does not award again. A new event ID is a new score event.
- Reset score and the per-player level line count to zero when a round starts or restarts. A line-clear acknowledgement preserves `penaltyCount` and adds `scoreAwarded` and `totalScore`; a soft-drop acknowledgement returns `scoreAwarded: 1` and `totalScore`. Both accepted event types emit `score:updated` to the room with `{ roundId, playerId, playerName, scoreAwarded, totalScore }`.
- Rejected events (wrong room/round/phase, inactive player, malformed payload, or invalid line count) do not change score or emit score notifications.

### Identity and persistence

- Store one result per player per completed round, keyed idempotently by `(roundId, playerId)`. Record zero-score results too. Keep the 50 highest individual results by the leaderboard order (score descending, then `completedAt`, `roundId`, and `playerId` ascending). A lower-ranked result may be dropped when the store is full. This bounds the JSON file and in-process store to the leaderboard's maximum limit.
- Do not treat the URL player name or server-generated in-memory `playerId` as an authenticated account. The leaderboard is an unverified, casual high-score board; a player can impersonate a displayed name or submit plausible game events under the mandatory protocol's trust model.
- Persist completed-round scores in one local JSON file, with the path configurable by `RED_TETRIS_SCORE_FILE` and a default under `server/data/`. Serialize writes in the single server process and replace the file atomically. Keep the data file ignored by Git. Do not add a database dependency or account system for this project-scale bonus. The file survives a process restart only when that path remains on the same durable filesystem; a fresh ephemeral container needs a mounted persistent volume if scores must survive container replacement.
- Enqueue every player's result when a round ends, including zero scores and results for players eliminated by top-out or disconnect. Do not await the write before emitting mandatory `game:over`. If persistence fails or stalls, keep the result in process memory, log failures, and do not claim that it was durably persisted; mandatory lifecycle behavior still completes immediately.
- Store completed runs, not a lifetime aggregate by name. This avoids pretending that an unauthenticated display name identifies one person across sessions.

### Leaderboard query

- Add `GET /leaderboard.json?limit=10`; default to 10 entries and accept integer limits from 1 through 50. Reject invalid values and repeated `limit` keys with HTTP 400 and a typed `{ "error": { "code": "BAD_REQUEST", "message": "..." } }` body; do not silently choose one duplicate value. This one-segment route cannot collide with valid game URLs, which have exactly two path segments. Return `{ "entries": [{ "playerName", "score", "completedAt", "mode" }] }` with HTTP 200, including `{ "entries": [] }` when empty.
- Sort by score descending, then completion time ascending (earlier achievement wins a tie), then `roundId` ascending and `playerId` ascending for deterministic ordering. Return only the requested leading entries.
- Invalid limits return HTTP 400 with `{ "error": { "code": "BAD_REQUEST", "message": "..." } }`. Storage read/parse failures return HTTP 500 with `{ "error": { "code": "INTERNAL_ERROR", "message": "Unable to read the leaderboard." } }`, without exposing filesystem paths or internal exception text. This endpoint is public and contains only player-entered display names and public score values.

### Round modes

- Support `classic` and `increased_gravity`; `classic` is always the default and behaves exactly as the mandatory game does today.
- The host selects the room mode with a host-only `room:setMode` command while the room is in `waiting` or `over`. The server acknowledges the selected mode and emits `room:modeChanged` to every room member. The current mode is included in `room:join` acknowledgement data so late lobby joiners see it. `game:start` and `game:restart` use the current room mode and include it in their acknowledgement and `game:started`/`game:restarted` notification. A newly created room defaults to `classic`; its setting remains while the room exists and disappears when the room is deleted.
- `increased_gravity` means a 250 ms drop interval instead of the current 500 ms interval. Board rules, score awards, penalty timing, and win conditions remain unchanged.
- Unknown mode values return `BAD_REQUEST` without changing room state or notifying peers. A non-host gets `HOST_ONLY`; setting a mode while a round is running gets `GAME_ALREADY_RUNNING`. Rejections do not change the current mode or notify peers. When these bonus decisions are added to the bonus-only protocol error table, describe `GAME_ALREADY_RUNNING` as covering both a start outside `waiting` and `room:setMode` during `running`.
- B owns the selection UI and applying the interval. A owns payload validation and relaying the same mode to every round participant. A does not implement board or gravity mechanics.

This makes the mode visible before the round starts, so players can see the host's choice in the lobby instead of learning about increased gravity only after gameplay begins.

## Proposed bonus wire additions

These shapes extend the frozen contract for bonus behavior. Existing mandatory payloads remain valid without a mode.

```ts
type BonusMode = 'classic' | 'increased_gravity'

interface RoomSetModePayload {
  requestId: string
  mode: BonusMode
}

interface RoomModeData {
  mode: BonusMode
}

interface BonusRoomJoinData extends RoomJoinData {
  mode: BonusMode
}

interface BonusGameRoundData {
  roundId: string
  players: PlayerSummary[]
  mode: BonusMode
}

interface BonusLinesClearedData extends LinesClearedData {
  scoreAwarded: number
  totalScore: number
}

interface ScoreUpdatedPayload {
  roundId: string
  playerId: string
  playerName: string
  scoreAwarded: number
  totalScore: number
}

interface LeaderboardResponse {
  entries: Array<{
    playerName: string
    score: number
    completedAt: string
    mode: BonusMode
  }>
}

interface LeaderboardErrorResponse {
  error: {
    code: 'BAD_REQUEST' | 'INTERNAL_ERROR'
    message: string
  }
}

interface LeaderboardQuery {
  /** Raw URL query text; repeated keys are represented as multiple values and rejected. */
  limit?: string | string[]
}
```

`shared/src/protocol.ts` exposes these additions through separate bonus event maps. The mandatory event maps remain unchanged. The score acknowledgement extension preserves `penaltyCount`, adds `scoreAwarded` and `totalScore`, and replays those original values for an idempotent retry. Positive and negative compile-time fixtures remain alongside the shared types.

### Example fixtures

For an accepted two-line clear with `roundId: "round-7"`, event `clear-2`, and current total 40, the command remains the existing `game:linesCleared` payload:

```json
{ "requestId": "clear-request-2", "eventId": "clear-2", "roundId": "round-7", "count": 2 }
```

Its proposed acknowledgement is:

```json
{ "ok": true, "data": { "penaltyCount": 1, "scoreAwarded": 100, "totalScore": 140 } }
```

Every room member, including the sender, receives:

```json
{ "roundId": "round-7", "playerId": "player-2", "playerName": "Bob", "scoreAwarded": 100, "totalScore": 140 }
```

One successful soft-drop cell uses the bonus-only `game:softDrop` command and receives one unscaled point:

```json
{ "requestId": "soft-request-1", "eventId": "soft-event-1", "roundId": "round-7" }
```

```json
{ "ok": true, "data": { "scoreAwarded": 1, "totalScore": 141 } }
```

The same accepted event ID and identical request replay the acknowledgement above and do not produce another score change. A `count: 5` payload keeps the mandatory `{ "ok": false, "error": { "code": "INVALID_LINE_COUNT", "message": "..." } }` envelope; it leaves scores unchanged and emits no score event.

A host may select a mode in the lobby:

```json
{ "requestId": "mode-8", "mode": "increased_gravity" }
```

The acknowledgement and room notification are `{ "ok": true, "data": { "mode": "increased_gravity" } }` and `{ "mode": "increased_gravity" }`. A subsequent `room:join` acknowledgement and `game:start` acknowledgement / `game:started` notification include the current mode. A new room starts in `classic`. An unknown mode returns a `BAD_REQUEST` acknowledgement and has no state or notification side effect.

The leaderboard returns a bounded ordered list, for example:

```json
{
  "entries": [
    { "playerName": "Bob", "score": 2400, "completedAt": "2026-12-20T20:00:00.000Z", "mode": "classic" },
    { "playerName": "Alice", "score": 2400, "completedAt": "2026-12-20T20:05:00.000Z", "mode": "increased_gravity" }
  ]
}
```

The earlier equal score ranks first. Two records may have the same `playerName`; their underlying run keys remain distinct.

Invalid limit examples are `0`, `51`, `-1`, `abc`, `1.5`, and the empty string. `?limit=1&limit=2` is also rejected with HTTP 400 `BAD_REQUEST`; the server must not silently use the first or last value. Storage failures return HTTP 500 `INTERNAL_ERROR` with the generic message `Unable to read the leaderboard.`

The compile-time examples are in `shared/fixtures/bonus.fixtures.ts`; rejected type shapes are in `shared/fixtures/bonus.negative.ts`. Together they cover mode selection and room relay shapes, mode in join/start data, line-clear and soft-drop score payloads, preservation/replay of the penalty and score acknowledgement fields, score notifications, malformed line-count rejection, leaderboard empty/sorted results, and query limit boundaries. Runtime validations (including query parsing, numeric ranges, host/phase authorization, idempotency, persistence and room isolation) remain implementation tests.

## Agreed contract fixtures

1. **Scoring:** at level 0, clear counts 1, 2, 3, and 4 award 40, 100, 300, and 1200 respectively; in every mode, each player's line-clear level multiplies awards by level + 1, using the level before the clear; each successfully soft-dropped cell awards 1 unscaled point. Existing line-clear penalties are unchanged.
2. **Invalid clear and duplicate:** malformed/out-of-range counts change no score; repeating an accepted event ID leaves the score unchanged and replays its original result.
3. **Two separate players with the same display name:** separate `(roundId, playerId)` records are written; both show the name as an unverified label.
4. **Leaderboard:** `GET /leaderboard.json` with an empty store returns an empty list; equal scores sort by earlier completion then stable IDs; `limit` values `0`, `51`, `-1`, `abc`, `1.5`, and empty reject; repeated `limit` values reject instead of selecting one; requested limits are bounded; storage read failure returns a typed generic server error; the one-segment route does not consume a valid game URL.
5. **Mode default and selection:** new room starts `classic`; host-selected `increased_gravity` reaches existing room members through `room:modeChanged` and later joiners in `room:join`; start/restart acknowledgements and notifications carry the current mode; unknown mode, running-phase selection, or non-host selection is rejected without changing the selected mode or partially transitioning the round.
6. **Mandatory compatibility:** with no mode selected and with scoring UI unused, mandatory room, piece, penalty, and game-over fixtures continue to behave unchanged.

## Decisions recorded after review

- The earlier 100/300/500/800 table was superseded by the image scoring system on 2026-12-25: 40/100/300/1200 multiplied by each player's level + 1 in every mode, plus 1 point per successfully soft-dropped cell. Soft-drop reports use the same client-report trust boundary as line clears.
- Teammate B agreed to the score acknowledgement retaining `penaltyCount` and adding `scoreAwarded` and `totalScore`, with `score:updated` sent to every room member. The leaderboard order is score descending, `completedAt` ascending, `roundId` ascending, then `playerId` ascending; `limit` is 1–50, default 10.
- Teammate B agreed to `increased_gravity` at 250 ms as the only first bonus mode, with `classic` as default.
- Teammate B agreed to local JSON persistence with no authentication or multi-process guarantees. It survives a process restart only when the configured file remains on the same durable filesystem. It will not survive replacement by a fresh ephemeral container unless deployment mounts persistent storage at the configured path; this project does not assume such a volume exists.
- During PR #41 review, both teammates agreed to retain at most 50 results using the leaderboard's own ordering. Zero-score results are recorded but can be evicted when they rank below the top 50.
- `/leaderboard.json` and lobby-visible host mode selection are the accepted choices. Concrete shared types and compile-time fixtures are available in `shared/`; implementation is staged across the bonus steps.

Do not resolve these by changing the frozen mandatory protocol. Record any accepted alternative here and update all types, fixtures, and both implementation plans together.
