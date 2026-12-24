import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { config, GAME_DIR } from './config.js';

export type CommandName = 'typecheck' | 'unit_tests' | 'e2e_tests';
export const COMMAND_NAMES: readonly CommandName[] = ['typecheck', 'unit_tests', 'e2e_tests'];

const RESULTS_DIR = path.join(GAME_DIR, '.results');
const VITEST_JSON = path.join(RESULTS_DIR, 'vitest.json');
const PLAYWRIGHT_JSON = path.join(RESULTS_DIR, 'playwright.json');

// Fixed argv per command; nothing from the model is ever interpolated.
const COMMANDS: Record<CommandName, { args: string[]; env?: Record<string, string> }> = {
  typecheck: { args: ['node_modules/typescript/bin/tsc', '--noEmit', '-p', 'tsconfig.json'] },
  unit_tests: {
    args: ['node_modules/vitest/vitest.mjs', 'run', '--reporter=json', `--outputFile=${VITEST_JSON}`],
  },
  e2e_tests: {
    args: ['node_modules/@playwright/test/cli.js', 'test', '--reporter=json'],
    env: { PLAYWRIGHT_JSON_OUTPUT_NAME: PLAYWRIGHT_JSON },
  },
};

export interface TestCase {
  title: string;
  file: string;
  status: 'passed' | 'failed' | 'skipped';
  error?: string;
  acIds: number[];
}

export interface CommandResult {
  command: CommandName;
  ok: boolean;
  exitCode: number | null;
  timedOut: boolean;
  output: string;
  cases: TestCase[];
  // Failures not tied to a single test: compile errors, files that fail to load, web server errors.
  globalErrors: string[];
}

const ANSI = /\x1b\[[0-9;]*m/g;
export const stripAnsi = (s: string) => s.replace(ANSI, '');

export function extractAcIds(title: string): number[] {
  return [...title.matchAll(/\[AC-(\d+)\]/g)].map((m) => Number(m[1]));
}

function childEnv(extra?: Record<string, string>): NodeJS.ProcessEnv {
  // Agent-written code runs in these processes, so secrets must not be inherited.
  const env: NodeJS.ProcessEnv = { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', ...extra };
  for (const key of Object.keys(env)) {
    if (/KEY|TOKEN|SECRET|PASSWORD/i.test(key)) delete env[key];
  }
  return env;
}

function killTree(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  else process.kill(-pid, 'SIGKILL');
}

function exec(args: string[], extraEnv?: Record<string, string>) {
  return new Promise<{ exitCode: number | null; output: string; timedOut: boolean }>((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: GAME_DIR,
      env: childEnv(extraEnv),
      windowsHide: true,
      detached: process.platform !== 'win32',
    });
    let output = '';
    let timedOut = false;
    const append = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.length > 2_000_000) output = output.slice(-1_000_000);
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child.pid);
    }, config.commandTimeoutMs);
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      resolve({ exitCode, output: stripAnsi(output), timedOut });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ exitCode: null, output: String(err), timedOut });
    });
  });
}

function readJson(file: string): any | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

function relFile(file: string | undefined): string {
  if (!file) return '';
  const abs = path.isAbsolute(file) ? file : path.join(GAME_DIR, file);
  return path.relative(GAME_DIR, abs).split(path.sep).join('/');
}

function parseVitest(report: any): { cases: TestCase[]; globalErrors: string[] } {
  const cases: TestCase[] = [];
  const globalErrors: string[] = [];
  for (const file of report?.testResults ?? []) {
    const fileName = relFile(file.name);
    const assertions: any[] = file.assertionResults ?? [];
    if (file.status === 'failed' && assertions.length === 0) {
      globalErrors.push(`${fileName}: ${stripAnsi(file.message ?? 'failed to load')}`);
    }
    for (const a of assertions) {
      const title = [...(a.ancestorTitles ?? []), a.title].filter(Boolean).join(' > ');
      const status = a.status === 'passed' ? 'passed' : a.status === 'failed' ? 'failed' : 'skipped';
      cases.push({
        title,
        file: fileName,
        status,
        error: status === 'failed' ? stripAnsi((a.failureMessages ?? []).join('\n')) : undefined,
        acIds: extractAcIds(title),
      });
    }
  }
  return { cases, globalErrors };
}

function parsePlaywright(report: any): { cases: TestCase[]; globalErrors: string[] } {
  const cases: TestCase[] = [];
  const globalErrors = (report?.errors ?? []).map((e: any) => stripAnsi(e.message ?? String(e)));
  const walk = (suite: any, titles: string[]) => {
    const here = suite.title && !/\.(spec|test)\.ts$/.test(suite.title) ? [...titles, suite.title] : titles;
    for (const spec of suite.specs ?? []) {
      const title = [...here, spec.title].join(' > ');
      // Playwright reports files relative to testDir.
      const specFile: string | undefined = spec.file ?? suite.file;
      for (const t of spec.tests ?? []) {
        const results: any[] = t.results ?? [];
        const last = results[results.length - 1];
        const status = t.status === 'skipped' ? 'skipped' : t.status === 'expected' ? 'passed' : 'failed';
        const errors = (last?.errors ?? (last?.error ? [last.error] : [])).map((e: any) =>
          stripAnsi(e.message ?? e.value ?? ''),
        );
        cases.push({
          title,
          file: specFile ? relFile(path.join('tests/e2e', specFile)) : '',
          status,
          error: status === 'failed' ? errors.join('\n') || `status: ${last?.status ?? t.status}` : undefined,
          acIds: extractAcIds(title),
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child, here);
  };
  for (const suite of report?.suites ?? []) walk(suite, []);
  return { cases, globalErrors };
}

export async function runCommand(name: CommandName): Promise<CommandResult> {
  const spec = COMMANDS[name];
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const reportFile = name === 'unit_tests' ? VITEST_JSON : name === 'e2e_tests' ? PLAYWRIGHT_JSON : undefined;
  if (reportFile) fs.rmSync(reportFile, { force: true });

  const { exitCode, output, timedOut } = await exec(spec.args, spec.env);

  let parsed = { cases: [] as TestCase[], globalErrors: [] as string[] };
  if (name === 'unit_tests') parsed = parseVitest(readJson(VITEST_JSON));
  if (name === 'e2e_tests') parsed = parsePlaywright(readJson(PLAYWRIGHT_JSON));
  if (name === 'typecheck' && exitCode !== 0) parsed.globalErrors.push(output.trim());
  if (reportFile && !fs.existsSync(reportFile) && exitCode !== 0) parsed.globalErrors.push(output.trim());
  if (timedOut) parsed.globalErrors.push(`timed out after ${config.commandTimeoutMs} ms`);

  const ok = exitCode === 0 && !timedOut && parsed.cases.every((c) => c.status !== 'failed');
  return { command: name, ok, exitCode, timedOut, output, ...parsed };
}

export function truncate(s: string, max = config.maxToolOutputChars): string {
  return s.length <= max ? s : s.slice(0, max) + `\n... [truncated ${s.length - max} chars]`;
}

export function summarize(r: CommandResult, max = config.maxToolOutputChars): string {
  const passed = r.cases.filter((c) => c.status === 'passed').length;
  const failed = r.cases.filter((c) => c.status === 'failed');
  const lines = [`${r.command}: ${r.ok ? 'OK' : 'FAILED'} (exit ${r.exitCode}${r.timedOut ? ', timed out' : ''})`];
  if (r.command !== 'typecheck') lines.push(`passed ${passed}, failed ${failed.length}`);
  for (const e of r.globalErrors) lines.push(`ERROR: ${e}`);
  for (const c of failed) {
    const errLines = (c.error ?? '').split('\n').filter((l) => !/node_modules|node:internal|new Promise \(<anonymous>\)/.test(l));
    lines.push(`FAIL [${c.file}] ${c.title}\n  ${errLines.slice(0, 12).join('\n  ')}`);
  }
  return truncate(lines.join('\n'), max);
}
