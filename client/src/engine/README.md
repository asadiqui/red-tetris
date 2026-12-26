# Engine

Pure TypeScript board and piece logic. No React, Redux, timers, sockets or randomness, and no mutation: every function returns new values.

## Coordinates

The board is 10 columns by 20 rows. `(0, 0)` is the top-left cell, x grows to the right and y grows down. A piece's `x` and `y` are the board position of the top-left corner of its 4×4 frame (docs/protocol.md section 5.3).

## Exports

- `types.ts`: `Cell`, `BoardGrid`, `CellOffset`, `ActivePiece`, `PIECE_TYPES`, and `PieceType`, `Rotation` and `PieceDescriptor` re-exported from `@red-tetris/shared`.
- `constants.ts`: `BOARD_WIDTH`, `BOARD_HEIGHT`, `EMPTY_CELL`, `PENALTY_CELL`, `SHAPE_FRAME_SIZE`, `SPAWN_ORIGIN` (3, 0) and `SPAWN_ROTATION` (0).
- `shapes.ts`: `shapeCells(type, rotation)` returns the four filled cells of a piece relative to its frame, and `rotateClockwise(rotation)` returns the next rotation.
- `board.ts`: `createBoard`, `pieceCells`, `collides`, `lockPiece`, `clearLines` (returns `{ board, cleared, clearedRows }`), `addPenaltyRows` (returns `{ board, overflow }`) and `spectrum` (ten heights, 0 to 20).
- `piece.ts`: `spawnPiece`, `canSpawn`, `tryMove`, `tryRotate`, `isResting`, `groundedAfterMove`, `tick` and `hardDrop`. A move or rotation that would collide returns `null`.

## Rules

- **Collision:** only a piece's filled cells count. The empty part of its 4×4 frame may hang outside the field.
- **Rotation:** clockwise only, with no wall kick. A rotation that would collide is refused. The subject does not specify wall kicks.
- **Lock:** a piece locks one tick after it touches the floor or the pile. `tick(board, piece, grounded)` moves a free piece down and clears `grounded`. A resting piece that is not yet grounded becomes grounded and waits one tick. A resting piece that is already grounded locks, and full rows clear. After a successful move or rotation, `groundedAfterMove` keeps `grounded` only while the piece is still resting, so a last-moment slide or rotation off a ledge lets it fall again.
- **Hard drop:** moves the piece to its lowest legal position and locks it at once. The result's `trail` lists, for each column of the piece, the cells it passed through; it is empty if the piece was already resting.
- **Line clear:** a row clears only when every cell holds a piece. Penalty rows are indestructible and never clear. `clearedRows` lists the rows that cleared, by their `y` before the rows above dropped.
- **Penalty rows:** full rows added at the bottom that push the stack up. `overflow` is true when a filled cell is pushed above the top. Applying queued penalties at the next spawn is the caller's job (Step 3).
- **Spectrum:** each column's height is measured from its highest filled cell, penalty rows included. Gaps below that cell are ignored.
- **Top-out:** `canSpawn` returns false when the next piece cannot enter the field.

## Shapes

The 28 shapes (7 pieces × 4 clockwise rotations) are copied from the figure in en.subject.pdf, chapter V.1. As in that figure, I turns inside a 4×4 box, J, L, S, T and Z turn inside a 3×3 box in the frame's top-left corner, and O never changes. Rotation 0 is the spawn state for every piece.
