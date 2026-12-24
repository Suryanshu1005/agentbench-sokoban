import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const GAME_DIR = path.join(ROOT, 'game');
export const RUNS_DIR = path.join(ROOT, 'runs');

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function intEnv(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const config = {
  apiKey: process.env.GEMINI_API_KEY ?? '',
  builderModel: process.env.BUILDER_MODEL || 'gemini-pro-latest',
  testerModel: process.env.TESTER_MODEL || 'gemini-pro-latest',
  maxRounds: intEnv('MAX_ROUNDS', 6),
  maxToolSteps: intEnv('MAX_TOOL_STEPS', 60),
  commandTimeoutMs: intEnv('COMMAND_TIMEOUT_MS', 180_000),
  maxFileBytes: 200_000,
  maxToolOutputChars: 8_000,
};

export const SCOPES = {
  builder: {
    read: ['spec/', 'game/contract/', 'game/src/', 'game/tests/', 'game/index.html'],
    write: ['game/src/'],
  },
  tester: {
    read: ['spec/', 'game/contract/', 'game/tests/', 'game/index.html'],
    write: ['game/tests/'],
  },
} as const;
