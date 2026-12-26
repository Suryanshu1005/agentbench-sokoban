import type { Direction, GameState, Position, Snapshot } from '../contract/types';
import { isWon, step } from './index';
import type { StepFn } from './mechanics';

export type Stars = 1 | 2 | 3;

export type Hint =
  | { kind: 'next'; direction: Direction; push: boolean; index: number }
  | { kind: 'off-track' }
  | { kind: 'solved' };

export const LETTER_DIRECTION: Record<string, Direction> = { u: 'up', d: 'down', l: 'left', r: 'right' };

const RUN_PATTERN = /^[udlrUDLR]{1,5000}$/;
const key = (p: Position) => `${p.row},${p.col}`;

function snapshotOf(state: GameState): Snapshot {
  return { player: state.player, boxes: state.boxes, moves: state.moves, pushes: state.pushes };
}

// Rebuilds the moves played so far from history, in solution notation (uppercase = push).
export function moveLetters(state: GameState): string {
  const frames = [...state.history, snapshotOf(state)];
  let letters = '';
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].player;
    const b = frames[i].player;
    const letter = b.row < a.row ? 'u' : b.row > a.row ? 'd' : b.col < a.col ? 'l' : 'r';
    letters += frames[i].pushes > frames[i - 1].pushes ? letter.toUpperCase() : letter;
  }
  return letters;
}

export function hint(state: GameState, solution: string): Hint {
  if (isWon(state)) return { kind: 'solved' };
  const played = moveLetters(state);
  const next = solution[played.length];
  if (!solution.startsWith(played) || next === undefined) return { kind: 'off-track' };
  return {
    kind: 'next',
    direction: LETTER_DIRECTION[next.toLowerCase()],
    push: next !== next.toLowerCase(),
    index: played.length,
  };
}

export function applyLetter(state: GameState, letter: string, stepFn: StepFn = step): GameState {
  return stepFn(state, LETTER_DIRECTION[letter.toLowerCase()]);
}

export function applyLetters(state: GameState, letters: string, stepFn: StepFn = step): GameState {
  return [...letters].reduce((current, letter) => applyLetter(current, letter, stepFn), state);
}

export function starsFor(moves: number, par: number): Stars {
  if (moves <= par) return 3;
  if (moves <= Math.ceil(par * 1.5)) return 2;
  return 1;
}

// Returns the canonical letters of a stored run if it legally solves the level, else null.
export function validateRun(initial: GameState, letters: unknown, stepFn: StepFn = step): string | null {
  if (typeof letters !== 'string' || !RUN_PATTERN.test(letters)) return null;
  let state = initial;
  for (const letter of letters) {
    if (isWon(state)) return null;
    const next = applyLetter(state, letter, stepFn);
    if (next.moves === state.moves) return null;
    state = next;
  }
  return isWon(state) ? moveLetters(state) : null;
}

export function playerPath(initial: GameState, letters: string, stepFn: StepFn = step): Position[] {
  const path = [initial.player];
  let state = initial;
  for (const letter of letters) {
    state = applyLetter(state, letter, stepFn);
    path.push(state.player);
  }
  return path;
}

// Boxes off a goal with a wall (or the grid edge) on one vertical and one horizontal side can never move again.
export function stuckBoxes(state: GameState): Position[] {
  const walls = new Set(state.walls.map(key));
  const goals = new Set(state.goals.map(key));
  const blocked = (row: number, col: number) =>
    row < 0 || col < 0 || row >= state.height || col >= state.width || walls.has(`${row},${col}`);
  return state.boxes.filter(
    (b) =>
      !goals.has(key(b)) &&
      (blocked(b.row - 1, b.col) || blocked(b.row + 1, b.col)) &&
      (blocked(b.row, b.col - 1) || blocked(b.row, b.col + 1)),
  );
}
