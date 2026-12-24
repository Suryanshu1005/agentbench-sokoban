import { describe, it, expect } from 'vitest';
import { parseLevel, step, undo } from '../../src/index';
import type { GameState } from '../../contract/types';

describe('Player and box movement', () => {
  it('[AC-5] moves player into free floor in all 4 directions with moves + 1 and pushes unchanged', () => {
    const xsb = [
      '#######',
      '#     #',
      '#  @  #',
      '#     #',
      '# $ . #',
      '#######',
    ].join('\n');

    const state = parseLevel(xsb);
    expect(state.player).toEqual({ row: 2, col: 3 });

    // Move Up
    const upState = step(state, 'up');
    expect(upState.player).toEqual({ row: 1, col: 3 });
    expect(upState.moves).toEqual(1);
    expect(upState.pushes).toEqual(0);
    expect(upState.boxes).toEqual(state.boxes);
    expect(upState.history).toEqual([
      { player: { row: 2, col: 3 }, boxes: state.boxes, moves: 0, pushes: 0 },
    ]);

    // Move Down
    const downState = step(state, 'down');
    expect(downState.player).toEqual({ row: 3, col: 3 });
    expect(downState.moves).toEqual(1);
    expect(downState.pushes).toEqual(0);

    // Move Left
    const leftState = step(state, 'left');
    expect(leftState.player).toEqual({ row: 2, col: 2 });
    expect(leftState.moves).toEqual(1);
    expect(leftState.pushes).toEqual(0);

    // Move Right
    const rightState = step(state, 'right');
    expect(rightState.player).toEqual({ row: 2, col: 4 });
    expect(rightState.moves).toEqual(1);
    expect(rightState.pushes).toEqual(0);
  });

  it('[AC-6] moving into a wall changes nothing', () => {
    const xsb = [
      '#####',
      '#@$.#',
      '#####',
    ].join('\n');

    const state = parseLevel(xsb);

    // Up is wall (0, 1)
    const upState = step(state, 'up');
    expect(upState).toEqual(state);

    // Left is wall (1, 0)
    const leftState = step(state, 'left');
    expect(leftState).toEqual(state);

    // Down is wall (2, 1)
    const downState = step(state, 'down');
    expect(downState).toEqual(state);
  });

  it('[AC-6] moving out of the grid changes nothing', () => {
    const xsb = [
      '@ $.',
    ].join('\n');

    const state = parseLevel(xsb);
    expect(state.player).toEqual({ row: 0, col: 0 });

    // Up (row -1, col 0) is out of grid
    expect(step(state, 'up')).toEqual(state);

    // Left (row 0, col -1) is out of grid
    expect(step(state, 'left')).toEqual(state);

    // Down (row 1, col 0) is out of grid
    expect(step(state, 'down')).toEqual(state);
  });

  it('[AC-7] pushes a box into free floor with moves + 1 and pushes + 1', () => {
    const xsb = [
      '######',
      '#@$ .#',
      '######',
    ].join('\n');

    const state = parseLevel(xsb);
    const next = step(state, 'right');

    expect(next.player).toEqual({ row: 1, col: 2 });
    expect(next.boxes).toEqual([{ row: 1, col: 3 }]);
    expect(next.moves).toEqual(1);
    expect(next.pushes).toEqual(1);
    expect(next.history).toEqual([
      { player: { row: 1, col: 1 }, boxes: [{ row: 1, col: 2 }], moves: 0, pushes: 0 },
    ]);
  });

  it('[AC-7] pushes a box onto a goal with moves + 1 and pushes + 1', () => {
    const xsb = [
      '#####',
      '#@$.#',
      '#####',
    ].join('\n');

    const state = parseLevel(xsb);
    const next = step(state, 'right');

    expect(next.player).toEqual({ row: 1, col: 2 });
    expect(next.boxes).toEqual([{ row: 1, col: 3 }]);
    expect(next.moves).toEqual(1);
    expect(next.pushes).toEqual(1);
  });

  it('[AC-8] box cannot be pushed into a wall; nothing changes', () => {
    const xsb = [
      '######',
      '#@$#.#',
      '######',
    ].join('\n');

    const state = parseLevel(xsb);
    const next = step(state, 'right');

    expect(next).toEqual(state);
  });

  it('[AC-8] box cannot be pushed out of the grid; nothing changes', () => {
    const xsb = [
      ' .',
      '@$',
    ].join('\n');

    const state = parseLevel(xsb);
    // Player at (1,0), box at (1,1). Pushing right would put box at col 2 (outside grid width 2)
    const next = step(state, 'right');
    expect(next).toEqual(state);

    // Also test pushing out of grid top boundary
    const xsbTop = [
      '$',
      '@',
      '.',
    ].join('\n');
    const stateTop = parseLevel(xsbTop);
    expect(step(stateTop, 'up')).toEqual(stateTop);
  });

  it('[AC-9] refuses to push two boxes in a row; nothing changes', () => {
    const xsb = [
      '#######',
      '#@$$..#',
      '#######',
    ].join('\n');

    const state = parseLevel(xsb);
    const next = step(state, 'right');

    expect(next).toEqual(state);
    expect(next.moves).toEqual(0);
    expect(next.pushes).toEqual(0);
    expect(next.history).toEqual([]);
  });

  it('[AC-10] player walks over goal squares and goals persist under boxes and player', () => {
    const xsb = [
      '#########',
      '#@.. $$ #',
      '#########',
    ].join('\n');

    const state = parseLevel(xsb);
    const initialGoals = [...state.goals];

    // Player walks onto goal at (1, 2)
    const step1 = step(state, 'right');
    expect(step1.player).toEqual({ row: 1, col: 2 });
    expect(step1.goals).toEqual(initialGoals);

    // Player walks onto goal at (1, 3)
    const step2 = step(step1, 'right');
    expect(step2.player).toEqual({ row: 1, col: 3 });
    expect(step2.goals).toEqual(initialGoals);

    // Player walks off goal back to (1, 2)
    const step3 = step(step2, 'left');
    expect(step3.player).toEqual({ row: 1, col: 2 });
    expect(step3.goals).toEqual(initialGoals);

    // Player walks off goal back to floor at (1, 1)
    const step4 = step(step3, 'left');
    expect(step4.player).toEqual({ row: 1, col: 1 });
    expect(step4.goals).toEqual(initialGoals);
  });

  it('[AC-10] box can be pushed onto and off a goal and goals persist', () => {
    const xsb = [
      '#######',
      '#@$.  #',
      '#######',
    ].join('\n');

    const state = parseLevel(xsb);
    const goalPos = { row: 1, col: 3 };
    expect(state.goals).toEqual([goalPos]);

    // Push box onto goal
    const step1 = step(state, 'right');
    expect(step1.player).toEqual({ row: 1, col: 2 });
    expect(step1.boxes).toEqual([goalPos]);
    expect(step1.goals).toEqual([goalPos]);

    // Push box off goal onto floor
    const step2 = step(step1, 'right');
    expect(step2.player).toEqual(goalPos);
    expect(step2.boxes).toEqual([{ row: 1, col: 4 }]);
    expect(step2.goals).toEqual([goalPos]);

    // Push box further onto floor
    const step3 = step(step2, 'right');
    expect(step3.player).toEqual({ row: 1, col: 4 });
    expect(step3.boxes).toEqual([{ row: 1, col: 5 }]);
    expect(step3.goals).toEqual([goalPos]);
  });

  it('[AC-11] blocked move does not change counters or history, so following undo reverts last successful move', () => {
    const xsb = [
      '######',
      '#@ $ #',
      '#.   #',
      '######',
    ].join('\n');

    const s0 = parseLevel(xsb);

    // Successful move
    const s1 = step(s0, 'right');
    expect(s1.player).toEqual({ row: 1, col: 2 });
    expect(s1.moves).toEqual(1);
    expect(s1.pushes).toEqual(0);
    expect(s1.history.length).toEqual(1);

    // Blocked move into wall above
    const sBlocked1 = step(s1, 'up');
    expect(sBlocked1).toEqual(s1);

    // Successful push
    const s2 = step(sBlocked1, 'right');
    expect(s2.player).toEqual({ row: 1, col: 3 });
    expect(s2.boxes).toEqual([{ row: 1, col: 4 }]);
    expect(s2.moves).toEqual(2);
    expect(s2.pushes).toEqual(1);
    expect(s2.history.length).toEqual(2);

    // Blocked push into wall to the right
    const sBlocked2 = step(s2, 'right');
    expect(sBlocked2).toEqual(s2);

    // Undo reverts s2
    const undone1 = undo(sBlocked2);
    expect(undone1).toEqual(s1);

    // Undo reverts s1
    const undone2 = undo(undone1);
    expect(undone2).toEqual(s0);
  });

  it('[AC-12] step does not mutate its input and returns new data for a successful move', () => {
    const xsb = [
      '######',
      '#@ $ .#',
      '######',
    ].join('\n');

    const s0 = parseLevel(xsb);
    const s0Copy = JSON.parse(JSON.stringify(s0));

    // Plain move
    const s1 = step(s0, 'right');
    expect(s0).toEqual(s0Copy);
    expect(s1).not.toBe(s0);

    const s1Copy = JSON.parse(JSON.stringify(s1));

    // Push move
    const s2 = step(s1, 'right');
    expect(s1).toEqual(s1Copy);
    expect(s2).not.toBe(s1);
  });
});
