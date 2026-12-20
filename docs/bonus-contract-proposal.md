# Red Tetris Bonus Contract Proposal

**Status: proposal for joint review.** This document does not change the frozen mandatory protocol. Teammate A and Teammate B must agree to the choices below before Bonus A2–A4 begin. Once accepted, move the accepted wire additions into a clearly marked bonus section of `docs/protocol.md`, update `shared/` types and fixtures, and link back here for the rationale. Keep all bonus behavior disabled by default.

PR #33 also carries a separate mandatory room-capacity amendment requested during review: at most five connected players per joinable room, enforced by the server with shared `ROOM_FULL` and shown clearly by the client. It is documented as a proposal in `docs/protocol.md` until Teammate B reviews it; it is independent of the bonus features below.

## Sources and boundaries

- The PDF's bonus section (VI, p. 11) suggests scoring, score persistence, and modes; it does not prescribe formulas, identity, storage, endpoints, or mode rules.
- The ownership split assigns score calculation/validation, persistence, leaderboard API, and room mode configuration to A. B owns score presentation and client gameplay/visual mode effects.
- The mandatory protocol remains the source for existing room, round, and line-clear behavior. Bonus additions must not change its default behavior.
- The existing server trusts validated client reports of line clears and top-outs because it does not simulate boards. A bonus score based on those reports is a casual game score, not a cheat-resistant ranking.

## Proposed decisions

### Score rules and trust

- Award points for each accepted line-clear event: 1 line = 100, 2 = 300, 3 = 500, and 4 = 800. Do not add level, combo, survival-time, or mode multipliers in this first version.
- The server calculates the award and running round total from the existing validated `game:linesCleared` count. The client never submits a score total. Invalid counts keep the existing `INVALID_LINE_COUNT` rejection and do not change score or emit score events.
- An accepted `eventId` awards points once. A retry with the same request/event ID replays the existing acknowledgement and does not award again. A new event ID is a new clear.
- Reset score to zero when a round starts or restarts. On each accepted clear, acknowledge the sender with the existing `penaltyCount` plus `scoreAwarded` and `totalScore`; emit `score:updated` to the room with `{ roundId, playerId, playerName, scoreAwarded, totalScore }` so all clients can update the scoreboard.
- Do not score a clear rejected because the round ended, the player is inactive, the payload is invalid, or the event ID was already accepted.

### Identity and persistence

- Store one result per player per completed round, keyed idempotently by `(roundId, playerId)`. Keep `playerName` as the displayed label. Duplicate names remain separate records.
- Do not treat the URL player name or server-generated in-memory `playerId` as an authenticated account. The leaderboard is an unverified, casual high-score board; a player can impersonate a displayed name or submit plausible game events under the mandatory protocol's trust model.
- Persist completed-round scores in one local JSON file, with the path configurable by `RED_TETRIS_SCORE_FILE` and a default under `server/data/`. Serialize writes in the single server process and replace the file atomically. Keep the data file ignored by Git. Do not add a database dependency or account system for this project-scale bonus.
- Save a player's result once when the room emits `game:over`, including zero scores and results for players eliminated by top-out or disconnect. If persistence fails, keep the in-memory round result, log the failure, and do not claim that it was persisted; mandatory game-over behavior still completes.
- Store completed runs, not a lifetime aggregate by name. This avoids pretending that an unauthenticated display name identifies one person across sessions.

### Leaderboard query

- Add `GET /api/leaderboard?limit=10`; default to 10 entries and accept integer limits from 1 through 50. Return `{ "entries": [{ "playerName", "score", "completedAt", "mode" }] }` with HTTP 200, including `{ "entries": [] }` when empty.
- Sort by score descending, then completion time ascending (earlier achievement wins a tie), then `roundId` ascending and `playerId` ascending for deterministic ordering. Return only the requested leading entries.
- Invalid limits return HTTP 400 with a small JSON error body. Storage read/parse failures return HTTP 500 without exposing filesystem paths or internal exception text. This endpoint is public and contains only player-entered display names and public score values.

### Round modes

- Support `classic` and `increased_gravity`; omit mode from start/restart to select `classic`. `classic` is always the default and behaves exactly as the mandatory game does today.
- The host selects the mode in the `game:start` or `game:restart` payload. The server validates it and includes the selected `mode` in the matching acknowledgement and `game:started`/`game:restarted` notification. Selection is per round, so no room setting is retained after game over.
- `increased_gravity` means a 250 ms drop interval instead of the current 500 ms interval. Board rules, score awards, penalty timing, and win conditions remain unchanged.
- Unknown mode values return `BAD_REQUEST` without changing room state or notifying peers. Existing host and phase errors retain their existing meanings.
- B owns the selection UI and applying the interval. A owns payload validation and relaying the same mode to every round participant. A does not implement board or gravity mechanics.

## Proposed bonus wire additions

These shapes are proposals only. Existing mandatory payloads remain valid without a mode.

```ts
type BonusMode = 'classic' | 'increased_gravity'

interface BonusGameStartPayload {
  requestId: string
  mode?: BonusMode
}

interface BonusGameRoundData {
  roundId: string
  players: PlayerSummary[]
  mode: BonusMode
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
```

The accepted versions should be added to `shared/src/protocol.ts`, positive/negative fixtures, and `docs/protocol.md` in a bonus-only section. The score acknowledgement extension should preserve the existing `penaltyCount` field. Add explicit behavior for the response on idempotent line-clear retries when updating the shared types.

### Example fixtures

For an accepted two-line clear with `roundId: "round-7"`, event `clear-2`, and current total 100, the command remains the existing `game:linesCleared` payload:

```json
{ "requestId": "clear-request-2", "eventId": "clear-2", "roundId": "round-7", "count": 2 }
```

Its proposed acknowledgement is:

```json
{ "ok": true, "data": { "penaltyCount": 1, "scoreAwarded": 300, "totalScore": 400 } }
```

Every room member, including the sender, receives:

```json
{ "roundId": "round-7", "playerId": "player-2", "playerName": "Bob", "scoreAwarded": 300, "totalScore": 400 }
```

The same accepted event ID and identical request replay the acknowledgement above and do not produce another score change. A `count: 5` payload keeps the mandatory `{ "ok": false, "error": { "code": "INVALID_LINE_COUNT", "message": "..." } }` envelope; it leaves scores unchanged and emits no score event.

A host may select a mode on round start:

```json
{ "requestId": "start-8", "mode": "increased_gravity" }
```

The acknowledgement and `game:started` notification both include `{ "roundId": "round-8", "players": [ ... ], "mode": "increased_gravity" }`. Omitting `mode` returns `mode: "classic"`. An unknown mode returns a `BAD_REQUEST` acknowledgement and has no lifecycle side effect.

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

## Contract fixtures required before implementation

1. **Completed multiplayer round:** clear counts 1, 2, 3, and 4 award 100, 300, 500, and 800 respectively; the same events route mandatory penalties as before; each player receives the correct running score, and completed results persist.
2. **Invalid clear and duplicate:** malformed/out-of-range counts change no score; repeating an accepted event ID leaves the score unchanged and replays its original result.
3. **Two separate players with the same display name:** separate `(roundId, playerId)` records are written; both show the name as an unverified label.
4. **Leaderboard:** empty store returns an empty list; equal scores sort by earlier completion then stable IDs; invalid limits reject; requested limits are bounded; storage read failure returns a generic server error.
5. **Mode default and selection:** omitted mode starts `classic`; host-selected `increased_gravity` reaches every player in start/restart acknowledgement and notifications; unknown mode or non-host selection is rejected without a partial round transition.
6. **Mandatory compatibility:** with no mode selected and with scoring UI unused, mandatory room, piece, penalty, and game-over fixtures continue to behave unchanged.

## Open points for teammate review

- Does B agree to the proposed point table and to displaying an unverified completed-run leaderboard?
- Does B agree that only `increased_gravity` is in the first bonus mode set, at exactly 250 ms, with `classic` as default?
- Does B agree to the proposed score event/ack and HTTP leaderboard contract, including tie order and the 1–50 query limit?
- Does B agree to local JSON persistence for a single-process school project, with no authentication or multi-process guarantees?

Do not resolve these by changing the frozen mandatory protocol. Record any accepted alternative here and update all types, fixtures, and both implementation plans together.
