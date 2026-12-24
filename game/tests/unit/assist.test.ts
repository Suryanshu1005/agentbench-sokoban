import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../contract/levels';
import { applyLetters, hint, moveLetters, playerPath, starsFor, stuckBoxes, validateRun } from '../../src/assist';
import { isWon, parseLevel, step, undo } from '../../src/index';

describe('assist', () => {
  it('rebuilds every bundled solution from history', () => {
    for (const level of LEVELS) {
      expect(moveLetters(applyLetters(parseLevel(level.xsb), level.solution))).toBe(level.solution);
    }
  });

  it('hints the next solution move while the history matches its start', () => {
    const level = LEVELS[1];
    const start = parseLevel(level.xsb);
    expect(hint(start, level.solution)).toEqual({ kind: 'next', direction: 'up', push: true, index: 0 });
    expect(hint(applyLetters(start, 'U'), level.solution)).toEqual({ kind: 'next', direction: 'down', push: false, index: 1 });
  });

  it('goes off-track after a deviating move and back on track after undo', () => {
    const level = LEVELS[1];
    const deviated = step(parseLevel(level.xsb), 'right');
    expect(hint(deviated, level.solution)).toEqual({ kind: 'off-track' });
    expect(hint(undo(deviated), level.solution).kind).toBe('next');
  });

  it('treats returning to the start position by moving as off-track', () => {
    const level = LEVELS[2];
    const wandered = applyLetters(parseLevel(level.xsb), 'lr');
    expect(hint(wandered, level.solution)).toEqual({ kind: 'off-track' });
  });

  it('reports solved states', () => {
    const level = LEVELS[0];
    expect(hint(applyLetters(parseLevel(level.xsb), level.solution), level.solution)).toEqual({ kind: 'solved' });
  });

  it('awards stars against par', () => {
    expect(starsFor(20, 20)).toBe(3);
    expect(starsFor(19, 20)).toBe(3);
    expect(starsFor(30, 20)).toBe(2);
    expect(starsFor(31, 20)).toBe(1);
    expect(starsFor(2, 1)).toBe(2);
    expect(starsFor(3, 1)).toBe(1);
  });

  it('accepts only runs that legally solve the level', () => {
    const level = LEVELS[1];
    const start = parseLevel(level.xsb);
    expect(validateRun(start, level.solution)).toBe(level.solution);
    expect(validateRun(start, level.solution.toLowerCase())).toBe(level.solution);
    expect(validateRun(start, 'UdRR')).toBeNull();
    expect(validateRun(start, 'L' + level.solution)).toBeNull();
    expect(validateRun(start, level.solution + 'u')).toBeNull();
    expect(validateRun(start, 'x')).toBeNull();
    expect(validateRun(start, 42)).toBeNull();
    expect(validateRun(start, '')).toBeNull();
  });

  it('traces the player path of a run', () => {
    const level = LEVELS[2];
    const start = parseLevel(level.xsb);
    const path = playerPath(start, level.solution);
    expect(path).toHaveLength(level.solution.length + 1);
    expect(path[0]).toEqual(start.player);
    expect(path.at(-1)).toEqual(applyLetters(start, level.solution).player);
  });

  it('flags boxes pushed into a non-goal corner', () => {
    const level = LEVELS[3];
    const start = parseLevel(level.xsb);
    expect(stuckBoxes(start)).toEqual([]);
    expect(stuckBoxes(applyLetters(start, 'dl'))).toEqual([{ row: 2, col: 1 }]);
  });

  it('ignores corner boxes that sit on a goal and boxes along a single wall', () => {
    expect(stuckBoxes(parseLevel('#####\n#@ *#\n#####'))).toEqual([]);
    const alongWall = parseLevel('#######\n#  $  #\n# @  .#\n#     #\n#######');
    expect(stuckBoxes(alongWall)).toEqual([]);
    expect(isWon(alongWall)).toBe(false);
  });
});
