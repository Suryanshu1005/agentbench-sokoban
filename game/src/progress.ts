import type { LevelDef } from '../contract/types';
import { starsFor, validateRun, type Stars } from './assist';
import { parseLevel } from './index';

export interface BestRun {
  letters: string;
  moves: number;
  pushes: number;
  stars: Stars;
}

const storageKey = (level: LevelDef) => `sokoban.best.v1.${level.name}`;

function summarize(level: LevelDef, letters: string): BestRun {
  const pushes = [...letters].filter((ch) => ch !== ch.toLowerCase()).length;
  return { letters, moves: letters.length, pushes, stars: starsFor(letters.length, level.solution.length) };
}

// Stored runs are re-validated by replay, so a tampered or outdated entry is simply ignored.
export function loadBest(level: LevelDef): BestRun | null {
  try {
    const raw = window.localStorage.getItem(storageKey(level));
    if (!raw) return null;
    const letters = validateRun(parseLevel(level.xsb), (JSON.parse(raw) as { letters?: unknown })?.letters);
    return letters ? summarize(level, letters) : null;
  } catch {
    return null;
  }
}

export function recordRun(level: LevelDef, letters: string): { best: BestRun; improved: boolean } {
  const run = summarize(level, letters);
  const previous = loadBest(level);
  const improved =
    !previous || run.moves < previous.moves || (run.moves === previous.moves && run.pushes < previous.pushes);
  if (!improved) return { best: previous, improved };
  try {
    window.localStorage.setItem(storageKey(level), JSON.stringify({ letters }));
  } catch {
    // Storage can be unavailable (private mode, quota); the run still counts for this session.
  }
  return { best: run, improved };
}
