import { describe, it, expect } from 'vitest';
import { parseLevel, step, undo, isWon } from '../../src/index';
import type { Direction } from '../../contract/types';
import { LEVELS } from '../../contract/levels';

function replaySolution(xsb: string, solution: string) {
  const dirMap: Record<string, Direction> = {
    u: 'up',
    U: 'up',
    d: 'down',
    D: 'down',
    l: 'left',
    L: 'left',
    r: 'right',
    R: 'right',
  };

  let state = parseLevel(xsb);
  for (const char of solution) {
    const dir = dirMap[char];
    if (!dir) throw new Error(`Unknown solution char: ${char}`);
    state = step(state, dir);
  }
  return state;
}

describe('Winning conditions and bundled solutions', () => {
  it('[AC-17] isWon is false while any box is off a goal and true when all boxes are on goals', () => {
    const xsb = [
      '#######',
      '#@ $ .#',
      '#  $ .#',
      '#######',
    ].join('\n');

    let state = parseLevel(xsb);
    expect(isWon(state)).toBe(false);

    // Push first box to goal
    state = step(state, 'right'); // player to (1, 2)
    state = step(state, 'right'); // player to (1, 3), box 1 to (1, 4) (goal)
    state = step(state, 'right'); // player to (1, 4), box 1 to (1, 5) (goal)
    // Box 1 is on goal, but box 2 at (2, 3) is not on goal
    expect(isWon(state)).toBe(false);

    // Navigate to second box and push it
    state = step(state, 'left');  // (1, 3)
    state = step(state, 'left');  // (1, 2)
    state = step(state, 'left');  // (1, 1)
    state = step(state, 'down');  // (2, 1)
    state = step(state, 'right'); // (2, 2)
    state = step(state, 'right'); // push box 2 to (2, 4)
    state = step(state, 'right'); // push box 2 to (2, 5) (goal)

    // Now all boxes are on goals
    expect(isWon(state)).toBe(true);
  });

  it('[AC-17] isWon is true immediately for a level parsed with all boxes on goals', () => {
    const xsb = [
      '###',
      '#*#',
      '#@#',
      '###',
    ].join('\n');

    const state = parseLevel(xsb);
    expect(isWon(state)).toBe(true);
  });

  it('[AC-18] replays bundled level 1 (trivial) to victory with correct moves and pushes', () => {
    const level = LEVELS[0];
    expect(level.name).toEqual('trivial');

    const expectedPushes = (level.solution.match(/[A-Z]/g) || []).length;
    const finalState = replaySolution(level.xsb, level.solution);

    expect(isWon(finalState)).toBe(true);
    expect(finalState.moves).toEqual(level.solution.length);
    expect(finalState.pushes).toEqual(expectedPushes);
  });

  it('[AC-18] replays bundled level 2 (medium) to victory with correct moves and pushes', () => {
    const level = LEVELS[1];
    expect(level.name).toEqual('medium');

    const expectedPushes = (level.solution.match(/[A-Z]/g) || []).length;
    const finalState = replaySolution(level.xsb, level.solution);

    expect(isWon(finalState)).toBe(true);
    expect(finalState.moves).toEqual(level.solution.length);
    expect(finalState.pushes).toEqual(expectedPushes);
  });

  it('[AC-18] replays bundled level 3 (three-boxes) to victory with correct moves and pushes', () => {
    const level = LEVELS[2];
    expect(level.name).toEqual('three-boxes');

    const expectedPushes = (level.solution.match(/[A-Z]/g) || []).length;
    const finalState = replaySolution(level.xsb, level.solution);

    expect(isWon(finalState)).toBe(true);
    expect(finalState.moves).toEqual(level.solution.length);
    expect(finalState.pushes).toEqual(expectedPushes);
  });

  it('[AC-19] step is a no-op after level is won', () => {
    const trivial = LEVELS[0];
    const wonState = replaySolution(trivial.xsb, trivial.solution);
    expect(isWon(wonState)).toBe(true);

    expect(step(wonState, 'up')).toEqual(wonState);
    expect(step(wonState, 'down')).toEqual(wonState);
    expect(step(wonState, 'left')).toEqual(wonState);
    expect(step(wonState, 'right')).toEqual(wonState);
  });

  it('[AC-19] undo works after level is won and makes isWon false again', () => {
    const trivial = LEVELS[0];
    const wonState = replaySolution(trivial.xsb, trivial.solution);
    expect(isWon(wonState)).toBe(true);

    const undoneState = undo(wonState);
    expect(isWon(undoneState)).toBe(false);
    expect(undoneState.moves).toEqual(0);
    expect(undoneState.pushes).toEqual(0);
  });
});
