# Proposal: game modes with their own rules

**Status: decisions agreed in the PR #53 review, contract not changed yet.** Nothing here is in force until `docs/protocol.md` and `shared/` are updated and both teammates approve that. It changes the bonus contract in `docs/protocol.md` section 9. Sections 1–8 (mandatory) stay as they are.

## In short

1. Each mode has its own rules: fall speed, points and how the winner is chosen.
2. A new mode, **Score Rush**, speeds up as you clear lines, and the highest score wins.
3. Every mode uses the classic Nintendo (NES) points.
4. The leaderboard is kept per mode.

## The modes

| Name in the game      | Mode on the wire    | Fall speed               | Winner               |
| --------------------- | ------------------- | ------------------------ | -------------------- |
| **Classic** (default) | `classic`           | constant, 500 ms per row | last player standing |
| **Fast**              | `increased_gravity` | constant, 250 ms per row | last player standing |
| **Score Rush**        | `score_rush` (new)  | faster every 10 lines    | highest score        |

Classic is the subject's game, and new rooms start in it. The subject asks for a constant speed (V.1.1) and says the last remaining player wins (V.1), so neither changes there. It also suggests new modes as a bonus (VI), which is where Score Rush fits.

Classic and Fast keep their current names and wire values.

## Points

Points for one accepted clear = base points × (level + 1).

| Lines cleared at once | Base points | At level 1 | At level 9 |
| --------------------- | ----------- | ---------- | ---------- |
| 1                     | 40          | 80         | 400        |
| 2                     | 100         | 200        | 1,000      |
| 3                     | 300         | 600        | 3,000      |
| 4                     | 1,200       | 2,400      | 12,000     |

- Levels exist only in Score Rush. In the other modes the level is always 0, so players get the base points.
- A clear is scored at the player's level **before** that clear. Example: a player with 9 lines clears 2. They get 100 points (level 0), and are then at level 1.
- **Soft drop points are not included.** This is a deliberate difference from the NES rules. The server cannot verify how far a client says a piece was dropped, and a new message is not worth it for a few points.

## Score Rush

### Levels

- Each player has their own level: `floor(lines cleared this round / 10)`. It starts at 0 every round.
- The client sets the fall speed from the player's level, based on the NES speeds:

| Level      | 0   | 1   | 2   | 3   | 4   | 5   | 6   | 7   | 8   | 9 and up |
| ---------- | --- | --- | --- | --- | --- | --- | --- | --- | --- | -------- |
| ms per row | 800 | 715 | 630 | 550 | 465 | 385 | 300 | 215 | 135 | 100      |

- The speed stops at level 9, because a piece locks one tick after it lands and a shorter tick leaves no time to move it. The level and the points keep going up.
- Everyone still gets the same pieces in the same order, and penalty rows work as in the other modes.

### Winning

- A player who tops out stops playing but **keeps their score** and can still win.
- When one player is left, they play on until they reach the best score or top out. The end of the round is a chase.
- The highest score wins. If several players share it, the last of them to be eliminated wins. A player who is still playing counts as eliminated last.
- Leaving the room or losing the connection forfeits: that player can no longer win, whatever their score.
- If nobody remains in the room, there is no winner.

The server decides this after every top-out, departure and accepted clear:

| Players still playing | Situation                                                           | Result                                                                                                |
| --------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 2 or more             | any                                                                 | the round goes on                                                                                     |
| 1                     | their score is below the best score of the others still in the room | the round goes on                                                                                     |
| 1                     | their score equals or beats it, or nobody else is in the room       | the round ends and they win                                                                           |
| 0                     | at least one player is still in the room                            | the round ends; highest score wins, then the last one eliminated                                      |
| 0                     | nobody is left in the room                                          | no winner; the room is removed and there is nobody to send `game:over` to. The scores are still saved |

A solo round ends at the top-out with no winner, as it does today (`solo_top_out`).

## Old scores

Scores saved so far used other points, so they do not go into the new rankings. They are archived, not deleted. The score file moves from `version: 1` to `version: 2`, and the server handles the switch once, when it first loads the file:

| Score file found                            | What the server does                                                                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| none                                        | starts with an empty leaderboard                                                                                                         |
| `version: 1`                                | renames it to a backup next to it (`scores.json` becomes `scores.v1.json`), logs that, and starts with an empty `version: 2` leaderboard |
| `version: 1`, and that backup name is taken | picks another free name; an existing backup is never overwritten                                                                         |
| `version: 1`, but the rename fails          | leaves the file untouched, logs the error and keeps new scores in memory only                                                            |
| `version: 2`                                | loads it                                                                                                                                 |
| anything else                               | reports the error, as today, and does not overwrite the file                                                                             |

## Architecture

Each side keeps its rules in one table, instead of checking the mode in many places:

```text
server: mode -> level rule   (always 0, or lines / 10)
             -> round end    (one player left, or nobody can catch up)
             -> winner       (last standing, or highest score)
             -> reason sent in game:over

client: mode -> name and description
             -> fall speed   (constant, or from the level)
```

The server decides when a round ends and who won. The client shows it. A later mode is mostly one new entry in each table.

## Contract changes

- `BonusMode` becomes `'classic' | 'increased_gravity' | 'score_rush'` wherever it is used: `room:setMode`, `room:modeChanged`, join, start and restart data, and leaderboard entries.
- `game:over` gets one new reason, `highest_score`, always with a winner. Only Score Rush rounds that started with two or more players use it.
- When a clear ends the round, `score:updated` is sent before `game:over`.
- `GET /leaderboard.json` accepts `mode` and returns that mode's scores. Without it, the mode is `classic`. An unknown, empty or repeated `mode` gets HTTP 400 `BAD_REQUEST`, like a bad `limit`.
- The server keeps the best 50 scores **per mode**. Score Rush scores will be much higher and would otherwise push the other modes off the list.
- No new commands or notifications. Client and server each count lines from the same accepted clears, so the level is not sent. Repeating an `eventId` still replays the first answer and counts nothing twice.

## Who does what

**Abdellah (server)**

- The rules table, lines per player, the new points and the order of eliminations.
- Round end and winner for Score Rush, including the winner check in `Game.finishRound`.
- Scores per mode in the store and the endpoint, and archiving the old score file.

**Adil (client)**

- The Score Rush card and tag, and the level next to the score.
- Fall speed per level.
- During the chase: "Alice leads with 4,300. You need 800 more." After a top-out: "You are out. Your score still counts."
- Game over: the reason in words, and a Winner tag in the score list.
- One leaderboard tab per mode.

**Both:** `shared/` types and fixtures, `docs/protocol.md`.

**Merge order:** adding the mode to `shared/` makes the client's typecheck fail until the client handles it, and today's client rejects the whole leaderboard if one entry has an unknown mode. So the client support should go in with the `shared/` change, or before the server accepts `score_rush`.

## Decisions

Agreed in the PR #53 review:

1. The highest score wins in Score Rush only. The other modes keep the last-standing rule.
2. The new points start a fresh leaderboard, and the old score file is kept as a backup.
3. Each player has their own level, so one player's clears never speed up another player's board.
4. Classic and Fast keep their names. The new mode is Score Rush.
5. Soft drop points are left out.

## Tests to agree on

| Case                                                                                        | Expected                                                     |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1, 2, 3 and 4 lines in Classic and Fast, also after 10 lines                                | 40, 100, 300 and 1200                                        |
| Classic and Fast: one player left with fewer points                                         | They win, `last_player`                                      |
| Score Rush: 9 lines cleared, then a 2-line clear                                            | 100 points, then level 1                                     |
| Score Rush: 10 lines cleared, then a 1-line clear                                           | 80 points                                                    |
| Score Rush at 90, 100 and 110 lines                                                         | Level 9, 10 and 11; 100 ms per row at all three              |
| Score Rush: a 1-line clear at level 9, then at level 10                                     | 400, then 440 points                                         |
| Score Rush: one player left, behind on points                                               | The round goes on                                            |
| Score Rush: that player reaches the best score                                              | `score:updated`, then `game:over`; they win, `highest_score` |
| Score Rush: that player tops out while behind                                               | The player with the highest score wins                       |
| Score Rush: the leader is out and leaves the room                                           | The check runs again without them                            |
| Score Rush: the last player still playing leaves                                            | The highest score among those still in the room wins         |
| Score Rush: two players out with the same best score, and the last player tops out below it | The one of the two eliminated later wins                     |
| Score Rush: the last player tops out level with the best score                              | Cannot happen: the round ended when they reached it          |
| Score Rush: two players share the best score, and the one eliminated later leaves           | The other one wins                                           |
| Score Rush: every other player leaves                                                       | The one still playing wins, whatever the scores              |
| Score Rush: everyone leaves                                                                 | No winner; the scores are saved                              |
| Score Rush: solo top-out                                                                    | No winner, `solo_top_out`                                    |
| Same `eventId` sent twice                                                                   | Same answer; points and lines counted once                   |
| Restart                                                                                     | Level 0, score 0                                             |
| Leaderboard: 50 high Score Rush scores, then one Classic score                              | Both are kept, each under its own mode                       |
| Leaderboard: no `mode`                                                                      | Classic scores                                               |
| Leaderboard: `mode=classic`, `increased_gravity` or `score_rush`                            | Only that mode's scores                                      |
| Leaderboard: unknown, empty or repeated `mode`                                              | HTTP 400 `BAD_REQUEST`                                       |
| Score file: each row of the table in "Old scores"                                           | As listed there; no old score is lost                        |
