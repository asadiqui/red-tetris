# Engine

Pure TypeScript board and piece logic. No React, Redux, timers, sockets or randomness, and no mutation: every function returns new values.

## Coordinates

The board is 10 columns by 20 rows. `(0, 0)` is the top-left cell, x grows to the right and y grows down. A piece's `x` and `y` are the board position of the top-left corner of its 4×4 frame (docs/protocol.md section 5.3).

## Exports so far

- `types.ts`: `Cell`, `BoardGrid`, `CellOffset`, `ActivePiece`, `PIECE_TYPES`, and `PieceType`, `Rotation` and `PieceDescriptor` re-exported from `@red-tetris/shared`.
- `constants.ts`: `BOARD_WIDTH`, `BOARD_HEIGHT`, `EMPTY_CELL`, `PENALTY_CELL`, `SHAPE_FRAME_SIZE`, `SPAWN_ORIGIN` (3, 0) and `SPAWN_ROTATION` (0).
- `shapes.ts`: `shapeCells(type, rotation)` returns the four filled cells of a piece relative to its frame, and `rotateClockwise(rotation)` returns the next rotation.

## Shapes

The 28 shapes (7 pieces × 4 clockwise rotations) are copied from the figure in en.subject.pdf, chapter V.1. As in that figure, I turns inside a 4×4 box, J, L, S, T and Z turn inside a 3×3 box in the frame's top-left corner, and O never changes. Rotation 0 is the spawn state for every piece.
