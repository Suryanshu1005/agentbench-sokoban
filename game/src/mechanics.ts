import type { Direction, GameState, Position } from '../contract/types';
import { step } from './index';

export type StepFn = (state: GameState, dir: Direction) => GameState;

export interface Terrain {
  ice: ReadonlySet<string>;
}

export const ICE_CHAR = '~';

const DELTA: Record<Direction, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
const key = (row: number, col: number) => `${row},${col}`;
const rowMajor = (a: Position, b: Position) => a.row - b.row || a.col - b.col;

// Ice maps are rows aligned with the level's XSB rows; '~' marks an ice square.
export function parseTerrain(ice: readonly string[] | undefined): Terrain {
  const squares = new Set<string>();
  ice?.forEach((row, r) => [...row].forEach((ch, c) => ch === ICE_CHAR && squares.add(key(r, c))));
  return { ice: squares };
}

// Ice only extends a successful push; every other rule is the original step().
export function makeStep(terrain: Terrain): StepFn {
  if (terrain.ice.size === 0) return step;

  return (state, dir) => {
    const next = step(state, dir);
    if (next.pushes === state.pushes) return next;

    const [dr, dc] = DELTA[dir];
    const start = { row: next.player.row + dr, col: next.player.col + dc };
    const walls = new Set(state.walls.map((w) => key(w.row, w.col)));
    const others = new Set(next.boxes.map((b) => key(b.row, b.col)));
    others.delete(key(start.row, start.col));
    const free = (row: number, col: number) =>
      row >= 0 && col >= 0 && row < state.height && col < state.width && !walls.has(key(row, col)) && !others.has(key(row, col));

    let box = start;
    while (terrain.ice.has(key(box.row, box.col)) && free(box.row + dr, box.col + dc)) {
      box = { row: box.row + dr, col: box.col + dc };
    }
    if (box === start) return next;

    const boxes = next.boxes.map((b) => (b.row === start.row && b.col === start.col ? box : b)).sort(rowMajor);
    return { ...next, boxes };
  };
}
