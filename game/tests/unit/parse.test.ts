import { describe, it, expect } from 'vitest';
import { parseLevel } from '../../src/index';
import type { GameState } from '../../contract/types';

describe('Level parsing', () => {
  it('[AC-1] parses basic XSB characters: wall, floor, player, box, and goal', () => {
    const xsb = [
      '#####',
      '#@$.#',
      '#####',
    ].join('\n');

    const state: GameState = parseLevel(xsb);

    expect(state.player).toEqual({ row: 1, col: 1 });
    expect(state.boxes).toEqual([{ row: 1, col: 2 }]);
    expect(state.goals).toEqual([{ row: 1, col: 3 }]);
    expect(state.walls).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 0, col: 3 },
      { row: 0, col: 4 },
      { row: 1, col: 0 },
      { row: 1, col: 4 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
      { row: 2, col: 2 },
      { row: 2, col: 3 },
      { row: 2, col: 4 },
    ]);
  });

  it('[AC-1] parses "+" as player and goal', () => {
    const xsb = [
      '###',
      '#+#',
      '#$#',
      '###',
    ].join('\n');

    const state: GameState = parseLevel(xsb);

    expect(state.player).toEqual({ row: 1, col: 1 });
    expect(state.goals).toEqual([{ row: 1, col: 1 }]);
    expect(state.boxes).toEqual([{ row: 2, col: 1 }]);
  });

  it('[AC-1] parses "*" as box and goal', () => {
    const xsb = [
      '###',
      '#@#',
      '#*#',
      '###',
    ].join('\n');

    const state: GameState = parseLevel(xsb);

    expect(state.player).toEqual({ row: 1, col: 1 });
    expect(state.boxes).toEqual([{ row: 2, col: 1 }]);
    expect(state.goals).toEqual([{ row: 2, col: 1 }]);
  });

  it('[AC-2] throws LevelError when input is empty string', () => {
    let error: any;
    try {
      parseLevel('');
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when input contains only whitespace', () => {
    let error: any;
    try {
      parseLevel('   \n  \t  \r\n   ');
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError on unknown character', () => {
    const xsb = [
      '#####',
      '#@$.X',
      '#####',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when there is no player', () => {
    const xsb = [
      '#####',
      '# $.#',
      '#####',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when there are two players (@ and @)', () => {
    const xsb = [
      '######',
      '#@@$.#',
      '######',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when there are two players (@ and +)', () => {
    const xsb = [
      '######',
      '#@+$ #',
      '######',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when there are two players (+ and +)', () => {
    const xsb = [
      '######',
      '#++$$#',
      '######',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when there are zero boxes', () => {
    const xsb = [
      '#####',
      '#@ .#',
      '#####',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when box and goal counts differ (more boxes than goals)', () => {
    const xsb = [
      '######',
      '#@$$.#',
      '######',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-2] throws LevelError when box and goal counts differ (more goals than boxes)', () => {
    const xsb = [
      '######',
      '#@$..#',
      '######',
    ].join('\n');

    let error: any;
    try {
      parseLevel(xsb);
    } catch (err) {
      error = err;
    }
    expect(error).toBeDefined();
    expect(error?.name).toEqual('LevelError');
  });

  it('[AC-3] pads ragged rows with floor and sets correct width and height', () => {
    const xsb = [
      '###',
      '#@$.#',
      '#   #',
    ].join('\n');

    const state: GameState = parseLevel(xsb);

    expect(state.width).toEqual(5);
    expect(state.height).toEqual(3);
    expect(state.player).toEqual({ row: 1, col: 1 });
    expect(state.boxes).toEqual([{ row: 1, col: 2 }]);
    expect(state.goals).toEqual([{ row: 1, col: 3 }]);
  });

  it('[AC-3] ignores leading and trailing blank lines, treating blank line between non-blank lines as floor', () => {
    const xsb = [
      '   ',
      '#####',
      '#@$.#',
      '',
      '#####',
      '  ',
    ].join('\n');

    const state: GameState = parseLevel(xsb);

    expect(state.height).toEqual(4);
    expect(state.width).toEqual(5);
    expect(state.player).toEqual({ row: 1, col: 1 });
    // Wall positions on row 3:
    expect(state.walls).toContainEqual({ row: 3, col: 0 });
    expect(state.walls).toContainEqual({ row: 3, col: 4 });
  });

  it('[AC-3] parses \\r\\n input identical to \\n input', () => {
    const xsbLf = ['#####', '#@$.#', '#####'].join('\n');
    const xsbCrlf = ['#####', '#@$.#', '#####'].join('\r\n');

    const stateLf = parseLevel(xsbLf);
    const stateCrlf = parseLevel(xsbCrlf);

    expect(stateCrlf).toEqual(stateLf);
  });

  it('[AC-4] sorts walls, goals, and boxes row-major and sets initial counters and snapshot', () => {
    const xsb = [
      '#######',
      '#. .  #',
      '# $ $ #',
      '# . $ #',
      '#  @  #',
      '#######',
    ].join('\n');

    const state: GameState = parseLevel(xsb);

    expect(state.moves).toEqual(0);
    expect(state.pushes).toEqual(0);
    expect(state.history).toEqual([]);
    expect(state.initial).toEqual({
      player: state.player,
      boxes: state.boxes,
      moves: 0,
      pushes: 0,
    });

    const isRowMajor = (arr: { row: number; col: number }[]) => {
      for (let i = 0; i < arr.length - 1; i++) {
        const curr = arr[i];
        const next = arr[i + 1];
        if (curr.row > next.row) return false;
        if (curr.row === next.row && curr.col >= next.col) return false;
      }
      return true;
    };

    expect(state.goals.length).toBeGreaterThan(1);
    expect(state.boxes.length).toBeGreaterThan(1);
    expect(state.walls.length).toBeGreaterThan(1);

    expect(isRowMajor(state.walls)).toBe(true);
    expect(isRowMajor(state.goals)).toBe(true);
    expect(isRowMajor(state.boxes)).toBe(true);
  });
});
