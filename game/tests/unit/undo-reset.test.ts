import { describe, it, expect } from 'vitest';
import { parseLevel, step, undo, reset } from '../../src/index';

describe('Undo and reset', () => {
  it('[AC-13] undo after one plain move returns state deep-equal to before the move, including counters', () => {
    const xsb = [
      '######',
      '#@ $ .#',
      '######',
    ].join('\n');

    const s0 = parseLevel(xsb);
    const s1 = step(s0, 'right');

    expect(s1.moves).toEqual(1);
    expect(s1.pushes).toEqual(0);

    const undone = undo(s1);
    expect(undone).toEqual(s0);
  });

  it('[AC-13] undo after one push returns state deep-equal to before the move, including counters', () => {
    const xsb = [
      '#####',
      '#@$.#',
      '#####',
    ].join('\n');

    const s0 = parseLevel(xsb);
    const s1 = step(s0, 'right');

    expect(s1.moves).toEqual(1);
    expect(s1.pushes).toEqual(1);

    const undone = undo(s1);
    expect(undone).toEqual(s0);
  });

  it('[AC-14] several moves followed by the same number of undos return to the starting state', () => {
    const xsb = [
      '#######',
      '#@    #',
      '#     #',
      '#  $ .#',
      '#######',
    ].join('\n');

    const s0 = parseLevel(xsb);
    const s1 = step(s0, 'down');  // player at (2, 1)
    const s2 = step(s1, 'right'); // player at (2, 2)
    const s3 = step(s2, 'down');  // player at (3, 2)
    const s4 = step(s3, 'right'); // pushes box at (3, 3) to (3, 4), player at (3, 3)

    expect(s4.moves).toEqual(4);
    expect(s4.pushes).toEqual(1);

    const u1 = undo(s4);
    expect(u1).toEqual(s3);

    const u2 = undo(u1);
    expect(u2).toEqual(s2);

    const u3 = undo(u2);
    expect(u3).toEqual(s1);

    const u4 = undo(u3);
    expect(u4).toEqual(s0);
  });

  it('[AC-15] undo with empty history is a no-op', () => {
    const xsb = [
      '#####',
      '#@$.#',
      '#####',
    ].join('\n');

    const s0 = parseLevel(xsb);
    expect(s0.history).toEqual([]);

    const undone = undo(s0);
    expect(undone).toEqual(s0);

    // Repeated undo also changes nothing
    const undoneTwice = undo(undone);
    expect(undoneTwice).toEqual(s0);
  });

  it('[AC-16] reset returns state deep-equal to parseLevel from any point, and undo right after reset is a no-op', () => {
    const xsb = [
      '#######',
      '#@  $ .#',
      '#######',
    ].join('\n');

    const fresh = parseLevel(xsb);

    // Reset from initial state
    expect(reset(fresh)).toEqual(fresh);

    // Move multiple times then reset
    const s1 = step(fresh, 'right');
    const s2 = step(s1, 'right');
    const s3 = step(s2, 'right'); // push
    const sReset = reset(s3);

    expect(sReset).toEqual(fresh);
    expect(sReset.history).toEqual([]);

    // Undo immediately after reset is a no-op
    const sUndoneAfterReset = undo(sReset);
    expect(sUndoneAfterReset).toEqual(fresh);
  });

  it('[AC-16] reset from a won state returns state deep-equal to parseLevel', () => {
    const xsb = [
      '#####',
      '#@$.#',
      '#####',
    ].join('\n');

    const fresh = parseLevel(xsb);
    const won = step(fresh, 'right'); // pushes box onto goal -> won

    const sReset = reset(won);
    expect(sReset).toEqual(fresh);
    expect(sReset.history).toEqual([]);
    expect(undo(sReset)).toEqual(fresh);
  });
});
