# Proposal: game modes with their own rules

**Status: proposed, not agreed.** Nothing here is in force until both teammates accept it. It would change the bonus contract in `docs/protocol.md` section 9. Sections 1–8 (mandatory) stay as they are.

## In short

1. Each mode has its own rules: fall speed, points and how the winner is chosen.
2. A new mode, **Score Rush**, speeds up as you clear lines, and the highest score wins.
3. Every mode uses the classic Nintendo (NES) points.
4. The leaderboard is kept per mode.

## The modes

| Name in the game         | Mode on the wire    | Fall speed               | Winner               |
| ------------------------ | ------------------- | ------------------------ | -------------------- |
| **Last Stand** (default) | `classic`           | constant, 500 ms per row | last player standing |
| **Overdrive**            | `increased_gravity` | constant, 250 ms per row | last player standing |
| **Score Rush**           | `score_rush` (new)  | faster every 10 lines    | highest score        |

Last Stand is the subject's game, and new rooms start in it. The subject asks for a constant speed (V.1.1) and says the last remaining player wins (V.1), so neither changes there. It also suggests new modes as a bonus (VI), which is where Score Rush fits.

The first two names only replace "Classic" and "Fast" on screen. Their wire values stay, so existing messages still work.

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
- There are no points for soft drops. The server does not know about them, and a new message is not worth it for a few points.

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
- The highest score wins. On a tie, the player who survived longer wins.
- Leaving the room or losing the connection gives up the win.

The server decides this after every top-out, departure and accepted clear:

| Players still playing | Situation                                                           | Result                                                       |
| --------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------ |
| 2 or more             | any                                                                 | the round goes on                                            |
| 1                     | their score is below the best score of the others still in the room | the round goes on                                            |
| 1                     | their score equals or beats it, or nobody else is in the room       | the round ends and they win                                  |
| 0                     | at least one player is still in the room                            | the round ends; highest score wins, then who survived longer |

A solo round ends at the top-out with no winner, as it does today (`solo_top_out`).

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
- `GET /leaderboard.json` accepts `mode` and returns that mode's scores. Without it, the mode is `classic`. An unknown or repeated `mode` gets HTTP 400 `BAD_REQUEST`, like a bad `limit`.
- The server keeps the best 50 scores **per mode**. Score Rush scores will be much higher and would otherwise push the other modes off the list.
- No new commands or notifications. Client and server each count lines from the same accepted clears, so the level is not sent. Repeating an `eventId` still replays the first answer and counts nothing twice.

## Who does what

**Abdellah (server)**

- The rules table, lines per player, the new points and the order of eliminations.
- Round end and winner for Score Rush, including the winner check in `Game.finishRound`.
- Scores per mode in the store and the endpoint, and the reset of old scores.

**Adil (client)**

- The new names, the Score Rush card and tag, and the level next to the score.
- Fall speed per level.
- During the chase: "Alice leads with 4,300. You need 800 more." After a top-out: "You are out. Your score still counts."
- Game over: the reason in words, and a Winner tag in the score list.
- One leaderboard tab per mode.

**Both:** `shared/` types and fixtures, `docs/protocol.md`.

**Merge order:** adding the mode to `shared/` makes the client's typecheck fail until the client handles it, and today's client rejects the whole leaderboard if one entry has an unknown mode. So the client support should go in with the `shared/` change, or before the server accepts `score_rush`.

## Questions for Abdellah

1. **Do you agree that the highest score wins in Score Rush?** It is the biggest change, and most of it is on the server.
2. **Reset the saved scores?** Old scores used other points, so they are not comparable. I suggest resetting. One way is to move the score file to `version: 2` and keep the old file as a backup; today the store reports an error for any other version.
3. **Is one level per player fine?** The alternative is one shared level per room, but then one player's clears would speed up everyone.
4. **Are the names good?**

## Tests to agree on

| Case                                                                 | Expected                                                     |
| -------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1, 2, 3 and 4 lines in Last Stand and Overdrive, also after 10 lines | 40, 100, 300 and 1200                                        |
| Last Stand and Overdrive: one player left with fewer points          | They win, `last_player`                                      |
| Score Rush: 9 lines cleared, then a 2-line clear                     | 100 points, then level 1                                     |
| Score Rush: 10 lines cleared, then a 1-line clear                    | 80 points                                                    |
| Score Rush: one player left, behind on points                        | The round goes on                                            |
| Score Rush: that player reaches the best score                       | `score:updated`, then `game:over`; they win, `highest_score` |
| Score Rush: that player tops out while behind                        | The player with the highest score wins                       |
| Score Rush: the leader is out and leaves the room                    | The check runs again without them                            |
| Score Rush: the last player still playing leaves                     | The highest score among those still in the room wins         |
| Score Rush: solo top-out                                             | No winner, `solo_top_out`                                    |
| Same `eventId` sent twice                                            | Same answer; points and lines counted once                   |
| Restart                                                              | Level 0, score 0                                             |
| Leaderboard: 50 high Score Rush scores, then one Last Stand score    | Both are kept, each under its own mode                       |
