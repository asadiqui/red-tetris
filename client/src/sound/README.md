# Sound effects

All effects are synthesized with Web Audio; there are no audio files and no music. `main.tsx` attaches them to the store, outside React.

- `soundEvents.ts`: `soundsFor(before, after)`, a pure function that says what one state change sounds like.
- `recipes.ts`: the notes of each sound.
- `player.ts`: `createSoundPlayer(openContext)` plays a recipe at a volume from 0 to 100.
- `attachSound.ts`: connects the store and button clicks to the player and unlocks audio on the first click or key.

| Change                               | Sound                                         |
| ------------------------------------ | --------------------------------------------- |
| Move, rotate                         | `move`, `rotate`; nothing if refused          |
| Piece falls (tick or soft drop)      | none                                          |
| Lock on a tick, hard drop            | `lock`, `hardDrop`                            |
| 1 to 4 lines cleared                 | `clear1` to `clear4`, in place of the landing |
| New level in Score Rush              | `levelUp`, right after the clear              |
| Penalty rows received                | `penalty`                                     |
| You top out                          | `topOut`                                      |
| Round starts or restarts             | `roundStart`                                  |
| Game over                            | `win` if you won; otherwise none              |
| Button or link clicked               | `click`; nothing if disabled                  |
| Room mode changed                    | `modeChange`, for everyone in the room        |
| Volume changed, sound turned back on | `rotate`, as a sample                         |
| Anything while muted                 | none                                          |

Browsers block audio until the player clicks or presses a key on the page. Sounds before that are dropped, not queued. If the browser has no audio, the game logs one warning and stays silent.
