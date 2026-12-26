import { starsFor, validateRun, type Stars } from './assist';
import type { MechanicLevel } from './chapters';
import { parseLevel } from './index';
import { makeStep, parseTerrain } from './mechanics';

export interface BestRun {
  letters: string;
  moves: number;
  pushes: number;
  stars: Stars;
}

const storageKey = (level: MechanicLevel) => `sokoban.best.v1.${level.name}`;

function summarize(level: MechanicLevel, letters: string): BestRun {
  const pushes = [...letters].filter((ch) => ch !== ch.toLowerCase()).length;
  return { letters, moves: letters.length, pushes, stars: starsFor(letters.length, level.solution.length) };
}

// Stored runs are re-validated by replay, so a tampered or outdated entry is simply ignored.
export function loadBest(level: MechanicLevel): BestRun | null {
  try {
    const raw = window.localStorage.getItem(storageKey(level));
    if (!raw) return null;
    const stored = (JSON.parse(raw) as { letters?: unknown })?.letters;
    const letters = validateRun(parseLevel(level.xsb), stored, makeStep(parseTerrain(level.ice)));
    return letters ? summarize(level, letters) : null;
  } catch {
    return null;
  }
}

export function recordRun(level: MechanicLevel, letters: string): { best: BestRun; improved: boolean } {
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
