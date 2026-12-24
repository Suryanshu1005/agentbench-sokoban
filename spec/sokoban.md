# Sokoban: shared specification

This document is the only description of the game that both agents receive. The Builder implements it; the Tester writes black-box tests from it. If something is not stated here, it is not required and must not be tested.

Types live in `game/contract/types.ts` and bundled levels in `game/contract/levels.ts`. Both are read-only. Tests import the API from `game/src/index.ts`, types from `game/contract/types.ts` and levels from `game/contract/levels.ts`.

## 1. Rules

A grid contains walls, floor, goals, boxes and one player. The player moves one square at a time (up, down, left, right). Moving into a square holding a box pushes the box one square in the same direction. The level is won when every box is on a goal.

- The player cannot enter a wall or leave the grid.
- A box can only be pushed into a free square (floor or goal, no wall, no other box, inside the grid). Boxes cannot be pulled.
- Only one box can be pushed at a time. Pushing a box into another box is blocked.
- A **blocked** move changes nothing.

Coordinates are `{ row, col }`, with row 0 at the top and col 0 at the left. `up` is `row - 1`, `down` is `row + 1`, `left` is `col - 1`, `right` is `col + 1`.

## 2. XSB level format

| Char | Meaning        |
| ---- | -------------- |
| `#`  | wall           |
| ` `  | floor          |
| `@`  | player         |
| `+`  | player on goal |
| `$`  | box            |
| `*`  | box on goal    |
| `.`  | goal           |

Parsing rules:

- Row 0 is the first line. Leading spaces on a line are significant. `\r\n` and `\n` are both accepted.
- A line is **blank** if it is empty or contains only spaces. Leading and trailing blank lines are ignored. A blank line between two non-blank lines is a row of floor.
- Rows shorter than the longest row are padded on the right with floor. `width` is the longest row length, `height` the number of rows.
- `parseLevel` throws an `Error` whose `name` is `"LevelError"` when: the input is empty or only whitespace; a character is not in the table; there is not exactly one player; there are zero boxes; the number of boxes differs from the number of goals. Tests check `error.name === "LevelError"`, not `instanceof`.
- A level may already be solved (for example every box starts as `*`). That is valid.

## 3. Public API

Exported from `game/src/index.ts`:

```ts
parseLevel(xsb: string): GameState
step(state: GameState, dir: Direction): GameState
isWon(state: GameState): boolean
undo(state: GameState): GameState
reset(state: GameState): GameState
```

`GameState`, `Snapshot`, `Position` and `Direction` are defined in `game/contract/types.ts`.

General rules:

- **Pure.** No function mutates its arguments. `GameState` is plain JSON data; tests compare states with deep equality, never identity. A function may return the same object for a no-op.
- `parseLevel` returns `moves = 0`, `pushes = 0`, `history = []`, `initial` equal to `{player, boxes, moves: 0, pushes: 0}`.
- `walls`, `goals` and `boxes` are sorted row-major (by `row`, then `col`), so that two equal positions always have equal states. Floor squares are not listed.
- `step` on a legal walk or push returns a new state with the player moved, boxes updated, `moves + 1`, `pushes + 1` only for a push, and the previous snapshot (`player`, `boxes`, `moves`, `pushes`) appended to `history`.
- `step` on a blocked move returns a state deep-equal to the input (history unchanged).
- `step` on a state where `isWon` is true is a no-op.
- `isWon` is true when every box is on a goal. `goals` and boxes are never removed, so this is a pure function of `boxes` and `goals`.
- `undo` restores the last snapshot in `history` and removes it. With empty `history` it is a no-op. `undo` can be used on a won state.
- `reset` returns the state as `parseLevel` produced it for the same level (deep-equal), including an empty `history`. A reset cannot be undone.

## 4. Bundled levels

See `game/contract/levels.ts` (`LEVELS`, in this order):

1. `trivial`: one push. Solution `R`.
2. `medium`: two boxes, one is pushed in two directions. Solution `UdRRuulL`.
3. `three-boxes`: three boxes, ragged rows. Solution `lLLdlluuuRRurDlDDrdL`.

Solution notation: `u d l r` are plain moves, `U D L R` are pushes. Replaying a solution letter by letter (case-insensitive for direction) from the initial state must end in `isWon === true`, with `moves` equal to the string length and `pushes` equal to the number of uppercase letters.

## 5. UI contract

The page is `game/index.html` (provided, do not rewrite) with `<div id="app"></div>` and `<script type="module" src="/src/main.ts">`. The Builder implements `game/src/main.ts`. The dev server runs at `http://localhost:5173`.

- **Level selection:** `?level=N` selects `LEVELS[N-1]`. Without the parameter, or with an invalid N, level 1 loads.
- **Board:** an element with `data-testid="board"` containing one element per square, `data-testid="cell-{row}-{col}"`, for every `row < height` and `col < width`. Each has `data-kind` set to exactly one of: `wall`, `floor`, `goal`, `box`, `box-on-goal`, `player`, `player-on-goal`.
- **Counters:** `data-testid="move-count"` and `data-testid="push-count"`. Their text content is the integer, with no other text.
- **Win message:** an element `data-testid="win-message"` exists in the DOM if and only if the level is won. Its text contains the word `Solved`.
- **Keys** (listened on `document`, `keydown`):
  - Move: `ArrowUp/Down/Left/Right`, or `w/a/s/d` (upper or lower case).
  - `r` or `R`: reset. `u` or `U`: undo.
  - All of these behave exactly like `step`, `reset` and `undo` on the game state. Arrow keys must not scroll the page.
  - After the level is won, move keys are ignored; `u` and `r` still work.
- **Playing a solution by keys:** solution letters are not key names. Each letter maps to an arrow key by direction (`u`/`U` → `ArrowUp`, `d`/`D` → `ArrowDown`, `l`/`L` → `ArrowLeft`, `r`/`R` → `ArrowRight`). Pressing the literal letters would trigger undo, reset or the wrong direction.

## 6. Acceptance criteria

Every test must carry its AC id in its title, for example `[AC-9] refuses to push two boxes in a row`.

**Parsing**

- AC-1: Each of the seven XSB characters parses to the right walls, goals, boxes and player; `*` yields a box and a goal, `+` a player and a goal.
- AC-2: Invalid input throws `LevelError` (empty, unknown character, no player, two players, no boxes, box and goal counts differ).
- AC-3: Ragged rows are padded with floor, `width`/`height` are correct, and `\r\n` input parses the same as `\n`.
- AC-4: Arrays are sorted row-major and a fresh state has `moves = 0`, `pushes = 0`, `history = []`.

**Movement**

- AC-5: Moving into free floor moves the player, `moves + 1`, `pushes` unchanged.
- AC-6: Moving into a wall or out of the grid changes nothing.
- AC-7: Moving into a box with free floor or a goal behind it pushes it: player and box each move one square, `moves + 1`, `pushes + 1`.
- AC-8: A box cannot be pushed into a wall or out of the grid; nothing changes.
- AC-9: A box cannot be pushed into another box (two in a row); nothing changes.
- AC-10: The player can walk over goal squares, and a box can be pushed onto and off a goal. Goals persist under boxes and the player.
- AC-11: A blocked move does not change `moves`, `pushes` or `history`, so a following `undo` reverts the last successful move.
- AC-12: `step` does not mutate its input and returns new data for a successful move.

**Undo and reset**

- AC-13: `undo` after one move returns a state deep-equal to the state before that move, including counters.
- AC-14: Several moves followed by the same number of undos return to the starting state.
- AC-15: `undo` with empty history is a no-op.
- AC-16: `reset` returns a state deep-equal to `parseLevel` of the same level, from any point, and `undo` right after `reset` is a no-op.

**Winning**

- AC-17: `isWon` is false while any box is off a goal and true only when every box is on a goal. It is true immediately for a level parsed with all boxes on goals.
- AC-18: Replaying each bundled solution ends in `isWon === true` with the expected `moves` and `pushes`.
- AC-19: After the level is won, `step` is a no-op; `undo` works and makes `isWon` false again.

**UI**

- AC-20: The board renders one cell per square with the right `data-kind`, matching the level at load.
- AC-21: Arrow keys move the player.
- AC-22: `w a s d`, lower and upper case, move the player.
- AC-23: `r` resets the level and the counters to their initial values.
- AC-24: `u` undoes the last move, including its effect on the counters.
- AC-25: `move-count` and `push-count` update on moves and pushes and do not change on blocked moves.
- AC-26: Playing a bundled solution by key presses (letters mapped to arrow keys, see section 5) shows `win-message`, and it is absent before.
- AC-27: `?level=N` loads the Nth bundled level; with no or an invalid N, level 1 loads.
- AC-28: After winning, move keys do nothing, while `u` undoes and removes `win-message`.

## 7. Out of scope

Level editor, sound, animations, level progression UI, persistence, touch input, dead-square detection.
