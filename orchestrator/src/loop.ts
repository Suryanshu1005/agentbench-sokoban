import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { Agent } from './agent.js';
import { BUILDER_KICKOFF, BUILDER_SYSTEM, builderRoundMessage } from './agents/builder.js';
import { coverageMessage, disputeMessage, TESTER_KICKOFF, TESTER_SYSTEM } from './agents/tester.js';
import { runCommand, summarize, truncate, type CommandResult } from './commands.js';
import { checkLevels } from './contract-check.js';
import { config, GAME_DIR, SCOPES } from './config.js';
import { RunLog } from './log.js';
import { createToolset, type Dispute } from './tools.js';

const AC_COUNT = 28;
const TESTS_DIR = path.join(GAME_DIR, 'tests');

function testFiles(): string[] {
  if (!fs.existsSync(TESTS_DIR)) return [];
  return (fs.readdirSync(TESTS_DIR, { recursive: true }) as string[])
    .filter((f) => /\.(test|spec)\.ts$/.test(f))
    .map((f) => path.join(TESTS_DIR, f));
}

function missingAcIds(): number[] {
  const found = new Set<number>();
  for (const file of testFiles()) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/\[AC-(\d+)\]/g)) found.add(Number(m[1]));
  }
  return Array.from({ length: AC_COUNT }, (_, i) => i + 1).filter((n) => !found.has(n));
}

function acStatus(results: CommandResult[]): Map<number, { passed: number; failed: number }> {
  const status = new Map<number, { passed: number; failed: number }>();
  for (let n = 1; n <= AC_COUNT; n++) status.set(n, { passed: 0, failed: 0 });
  for (const c of results.flatMap((r) => r.cases)) {
    for (const id of c.acIds) {
      const s = status.get(id);
      if (s && c.status === 'passed') s.passed++;
      if (s && c.status === 'failed') s.failed++;
    }
  }
  return status;
}

function preflight(log: RunLog): void {
  if (!config.apiKey) throw new Error('GEMINI_API_KEY is not set. Copy .env.example to .env and fill it in.');
  for (const bin of ['node_modules/vite', 'node_modules/vitest', 'node_modules/@playwright/test', 'node_modules/typescript']) {
    if (!fs.existsSync(path.join(GAME_DIR, bin))) throw new Error(`game/${bin} missing. Run "npm install" in game/.`);
  }
  const levelErrors = checkLevels();
  if (levelErrors.length) throw new Error(`Bundled levels are invalid:\n${levelErrors.join('\n')}`);
  log.info('preflight OK: API key set, game deps installed, bundled levels verified');
}

async function checkModels(ai: GoogleGenAI, log: RunLog): Promise<void> {
  for (const model of new Set([config.builderModel, config.testerModel])) {
    try {
      await ai.models.get({ model });
    } catch (err) {
      throw new Error(`Model "${model}" is not available for this API key (${(err as Error).message}). Set BUILDER_MODEL / TESTER_MODEL in .env.`);
    }
  }
  log.info(`models: builder=${config.builderModel}, tester=${config.testerModel}`);
}

async function runAll(): Promise<CommandResult[]> {
  const results: CommandResult[] = [];
  for (const name of ['typecheck', 'unit_tests', 'e2e_tests'] as const) results.push(await runCommand(name));
  return results;
}

async function main(): Promise<number> {
  const log = new RunLog();
  log.info(`run log: ${log.dir}`);
  preflight(log);

  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  await checkModels(ai, log);

  const pendingDisputes: Dispute[] = [];
  const disputedTitles = new Set<string>();

  const builder = new Agent(
    ai,
    'builder',
    config.builderModel,
    BUILDER_SYSTEM,
    createToolset({
      agent: 'builder',
      scope: { read: [...SCOPES.builder.read], write: [...SCOPES.builder.write] },
      commands: ['typecheck', 'unit_tests', 'e2e_tests'],
      log,
      onDispute: (d) => pendingDisputes.push(d),
    }),
    log,
  );
  const tester = new Agent(
    ai,
    'tester',
    config.testerModel,
    TESTER_SYSTEM,
    createToolset({
      agent: 'tester',
      scope: { read: [...SCOPES.tester.read], write: [...SCOPES.tester.write] },
      commands: ['typecheck'],
      log,
      // Hide implementation diagnostics so the Tester stays black-box.
      outputFilter: (line) => !/^(ERROR: )?\s*src[\\/]/.test(line),
    }),
    log,
  );

  log.info('round 0: builder implements, tester writes tests (in parallel)');
  const [builderSummary, testerSummary] = await Promise.all([builder.send(BUILDER_KICKOFF), tester.send(TESTER_KICKOFF)]);
  log.info(`builder: ${truncate(builderSummary, 400)}`);
  log.info(`tester: ${truncate(testerSummary, 400)}`);

  const missing = missingAcIds();
  if (missing.length) {
    log.info(`coverage gate: missing ${missing.map((n) => `AC-${n}`).join(', ')}; asking tester once`);
    await tester.send(coverageMessage(missing));
    const stillMissing = missingAcIds();
    if (stillMissing.length) log.info(`coverage gate: still missing ${stillMissing.map((n) => `AC-${n}`).join(', ')}`);
  }
  log.info('tests frozen (changes only via disputes)');

  let notes: string[] = [];
  let results: CommandResult[] = [];
  for (let round = 1; round <= config.maxRounds; round++) {
    log.info(`round ${round}: running typecheck, unit and e2e tests`);
    results = await runAll();
    log.writeJson(`round-${round}.json`, results.map(({ output, ...rest }) => ({ ...rest, output: truncate(output, 20_000) })));
    for (const r of results) log.info(summarize(r, 300).split('\n').slice(0, 2).join(' | '));

    const total = results.reduce((n, r) => n + r.cases.length, 0);
    if (results.every((r) => r.ok) && total > 0) {
      log.info(`all ${total} tests pass after round ${round}`);
      break;
    }
    if (round === config.maxRounds) break;

    const report = results.map((r) => summarize(r, 12_000)).join('\n\n');
    log.info(`round ${round}: sending failure report to builder`);
    await builder.send(builderRoundMessage(round, report, notes));
    notes = [];

    for (const d of pendingDisputes.splice(0)) {
      if (disputedTitles.has(d.testTitle)) {
        notes.push(`"${d.testTitle}" was already reviewed; it stands. Implement the spec.`);
        continue;
      }
      disputedTitles.add(d.testTitle);
      log.info(`dispute: ${d.testTitle}`);
      const reply = await tester.send(disputeMessage(d));
      log.event('dispute', { ...d, reply });
      notes.push(`Dispute "${d.testTitle}": ${reply}`);
      if (!reply.trimStart().startsWith('FIXED')) {
        log.appendText(
          'disputes.md',
          `## ${d.testTitle}\n\n**Spec:** ${d.specSection}\n\n**Builder:** ${d.reason}\n\n**Tester:** ${reply}\n\n`,
        );
      }
    }
  }

  const status = acStatus(results);
  const failingAcs = [...status].filter(([, s]) => s.failed > 0 || s.passed === 0).map(([n]) => n);
  log.writeJson('ac-status.json', Object.fromEntries(status));
  const ok = results.length > 0 && results.every((r) => r.ok) && failingAcs.length === 0;
  log.info(ok ? 'SUCCESS: every AC has passing tests and nothing fails' : `INCOMPLETE: ACs failing or untested: ${failingAcs.join(', ') || 'none'}`);
  if (fs.existsSync(path.join(log.dir, 'disputes.md'))) log.info(`unresolved disputes need review: ${path.join(log.dir, 'disputes.md')}`);
  return ok ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(2);
  },
);
