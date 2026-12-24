import type { Direction, GameState, Position, Snapshot } from '../contract/types';

function createLevelError(message: string): Error {
  const err = new Error(message);
  err.name = 'LevelError';
  return err;
}

function posCompare(a: Position, b: Position): number {
  return a.row !== b.row ? a.row - b.row : a.col - b.col;
}

function isBlankLine(line: string): boolean {
  return line.length === 0 || /^ +$/.test(line);
}

export function parseLevel(xsb: string): GameState {
  if (!xsb || xsb.trim().length === 0) {
    throw createLevelError('Input is empty or whitespace');
  }

  // Check for any invalid character
  if (/[^# @+$*.\r\n]/.test(xsb)) {
    throw createLevelError('Character not in table');
  }

  const rawLines = xsb.split(/\r?\n/);

  // Find first and last non-blank line
  let start = 0;
  while (start < rawLines.length && isBlankLine(rawLines[start])) {
    start++;
  }
  let end = rawLines.length - 1;
  while (end >= start && isBlankLine(rawLines[end])) {
    end--;
  }

  if (start > end) {
    throw createLevelError('Input contains only blank lines');
  }

  const lines = rawLines.slice(start, end + 1);
  const width = Math.max(...lines.map((l) => l.length));
  const height = lines.length;

  const walls: Position[] = [];
  const goals: Position[] = [];
  const boxes: Position[] = [];
  let player: Position | null = null;
  let playerCount = 0;

  for (let row = 0; row < height; row++) {
    const line = lines[row].padEnd(width, ' ');
    for (let col = 0; col < width; col++) {
      const ch = line[col];
      switch (ch) {
        case '#':
          walls.push({ row, col });
          break;
        case ' ':
          // floor square - not stored
          break;
        case '@':
          playerCount++;
          player = { row, col };
          break;
        case '+':
          playerCount++;
          player = { row, col };
          goals.push({ row, col });
          break;
        case '$':
          boxes.push({ row, col });
          break;
        case '*':
          boxes.push({ row, col });
          goals.push({ row, col });
          break;
        case '.':
          goals.push({ row, col });
          break;
        default:
          throw createLevelError(`Unexpected character: ${ch}`);
      }
    }
  }

  if (playerCount !== 1 || !player) {
    throw createLevelError(`Expected exactly 1 player, got ${playerCount}`);
  }

  if (boxes.length === 0) {
    throw createLevelError('Zero boxes in level');
  }

  if (boxes.length !== goals.length) {
    throw createLevelError(
      `Box count (${boxes.length}) differs from goal count (${goals.length})`
    );
  }

  walls.sort(posCompare);
  goals.sort(posCompare);
  boxes.sort(posCompare);

  const initial: Snapshot = {
    player: { row: player.row, col: player.col },
    boxes: boxes.map((b) => ({ row: b.row, col: b.col })),
    moves: 0,
    pushes: 0,
  };

  return {
    width,
    height,
    walls,
    goals,
    boxes,
    player,
    moves: 0,
    pushes: 0,
    history: [],
    initial,
  };
}

const DELTAS: Record<Direction, Position> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
};

export function isWon(state: GameState): boolean {
  if (state.boxes.length === 0 || state.boxes.length !== state.goals.length) {
    return false;
  }
  const goalSet = new Set(state.goals.map((g) => `${g.row},${g.col}`));
  return state.boxes.every((b) => goalSet.has(`${b.row},${b.col}`));
}

export function step(state: GameState, dir: Direction): GameState {
  const delta = DELTAS[dir];
  const targetRow = state.player.row + delta.row;
  const targetCol = state.player.col + delta.col;

  // Player cannot leave the grid
  if (
    targetRow < 0 ||
    targetRow >= state.height ||
    targetCol < 0 ||
    targetCol >= state.width
  ) {
    return state;
  }

  // Player cannot enter a wall
  if (state.walls.some((w) => w.row === targetRow && w.col === targetCol)) {
    return state;
  }

  // Check if moving into a box
  const boxIndex = state.boxes.findIndex(
    (b) => b.row === targetRow && b.col === targetCol
  );

  if (isWon(state)) {
    // If level is won, step is a no-op unless pushing a box off a goal (per AC-10)
    if (boxIndex === -1) {
      return state;
    }
    const boxTargetRow = targetRow + delta.row;
    const boxTargetCol = targetCol + delta.col;
    const isBoxOnGoal = state.goals.some(
      (g) => g.row === targetRow && g.col === targetCol
    );
    const isTargetGoal = state.goals.some(
      (g) => g.row === boxTargetRow && g.col === boxTargetCol
    );
    if (!isBoxOnGoal || isTargetGoal) {
      return state;
    }
  }

  if (boxIndex === -1) {
    // Normal walk
    const snapshot: Snapshot = {
      player: { row: state.player.row, col: state.player.col },
      boxes: state.boxes.map((b) => ({ row: b.row, col: b.col })),
      moves: state.moves,
      pushes: state.pushes,
    };

    return {
      ...state,
      player: { row: targetRow, col: targetCol },
      boxes: state.boxes.map((b) => ({ row: b.row, col: b.col })),
      moves: state.moves + 1,
      history: [...state.history, snapshot],
    };
  }

  // Pushing a box
  const boxTargetRow = targetRow + delta.row;
  const boxTargetCol = targetCol + delta.col;

  // Box cannot leave the grid
  if (
    boxTargetRow < 0 ||
    boxTargetRow >= state.height ||
    boxTargetCol < 0 ||
    boxTargetCol >= state.width
  ) {
    return state;
  }

  // Box cannot be pushed into a wall
  if (
    state.walls.some((w) => w.row === boxTargetRow && w.col === boxTargetCol)
  ) {
    return state;
  }

  // Box cannot be pushed into another box
  if (
    state.boxes.some((b) => b.row === boxTargetRow && b.col === boxTargetCol)
  ) {
    return state;
  }

  // Legal push
  const snapshot: Snapshot = {
    player: { row: state.player.row, col: state.player.col },
    boxes: state.boxes.map((b) => ({ row: b.row, col: b.col })),
    moves: state.moves,
    pushes: state.pushes,
  };

  const newBoxes = state.boxes.map((b, i) =>
    i === boxIndex ? { row: boxTargetRow, col: boxTargetCol } : { row: b.row, col: b.col }
  );
  newBoxes.sort(posCompare);

  return {
    ...state,
    player: { row: targetRow, col: targetCol },
    boxes: newBoxes,
    moves: state.moves + 1,
    pushes: state.pushes + 1,
    history: [...state.history, snapshot],
  };
}

export function undo(state: GameState): GameState {
  if (state.history.length === 0) {
    return state;
  }

  const last = state.history[state.history.length - 1];
  const newHistory = state.history.slice(0, -1);

  return {
    ...state,
    player: { row: last.player.row, col: last.player.col },
    boxes: last.boxes.map((b) => ({ row: b.row, col: b.col })),
    moves: last.moves,
    pushes: last.pushes,
    history: newHistory,
  };
}

export function reset(state: GameState): GameState {
  return {
    width: state.width,
    height: state.height,
    walls: state.walls.map((w) => ({ row: w.row, col: w.col })),
    goals: state.goals.map((g) => ({ row: g.row, col: g.col })),
    boxes: state.initial.boxes.map((b) => ({ row: b.row, col: b.col })),
    player: { row: state.initial.player.row, col: state.initial.player.col },
    moves: 0,
    pushes: 0,
    history: [],
    initial: {
      player: { row: state.initial.player.row, col: state.initial.player.col },
      boxes: state.initial.boxes.map((b) => ({ row: b.row, col: b.col })),
      moves: 0,
      pushes: 0,
    },
  };
}
