import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkRead, checkWrite, SandboxError, type Scope } from '../src/sandbox.js';
import { createToolset } from '../src/tools.js';
import { ROOT, SCOPES } from '../src/config.js';
import type { RunLog } from '../src/log.js';

const tester: Scope = { read: [...SCOPES.tester.read], write: [...SCOPES.tester.write] };
const builder: Scope = { read: [...SCOPES.builder.read], write: [...SCOPES.builder.write] };
const nullLog = { event() {}, appendText() {}, info() {}, writeJson() {} } as unknown as RunLog;

describe('sandbox paths', () => {
  it.each(['../secret.txt', 'game/../../x.ts', 'game/tests/../../../x.ts'])('rejects escape %s', (p) => {
    expect(() => checkRead(ROOT, builder, p)).toThrow(SandboxError);
    expect(() => checkWrite(ROOT, builder, p)).toThrow(SandboxError);
  });

  it.each(['C:\\Windows\\win.ini', '/etc/passwd', '\\\\server\\share\\x', 'c:relative.ts'])('rejects absolute %s', (p) => {
    expect(() => checkRead(ROOT, builder, p)).toThrow(SandboxError);
  });

  it('rejects non-string and empty paths', () => {
    expect(() => checkRead(ROOT, builder, undefined)).toThrow(SandboxError);
    expect(() => checkRead(ROOT, builder, '  ')).toThrow(SandboxError);
  });

  it('keeps the tester black-box', () => {
    expect(() => checkRead(ROOT, tester, 'game/src/index.ts')).toThrow(/read access denied/);
    expect(() => checkRead(ROOT, tester, 'game/tests/../src/index.ts')).toThrow(/read access denied/);
    expect(checkRead(ROOT, tester, 'spec/sokoban.md').rel).toBe('spec/sokoban.md');
  });

  it('limits writes to each agent folder', () => {
    expect(() => checkWrite(ROOT, tester, 'game/src/index.ts')).toThrow(/write access denied/);
    expect(() => checkWrite(ROOT, builder, 'game/tests/unit/x.test.ts')).toThrow(/write access denied/);
    expect(() => checkWrite(ROOT, builder, 'game/contract/types.ts')).toThrow(/write access denied/);
    expect(() => checkWrite(ROOT, builder, 'spec/sokoban.md')).toThrow(/write access denied/);
    expect(() => checkWrite(ROOT, builder, 'game/index.html')).toThrow(/write access denied/);
    expect(() => checkWrite(ROOT, builder, '.env')).toThrow(/write access denied/);
    expect(() => checkWrite(ROOT, builder, 'game/src')).toThrow(/write access denied/);
    expect(checkWrite(ROOT, builder, 'game/src/logic/board.ts').rel).toBe('game/src/logic/board.ts');
  });

  it('does not treat similarly named folders as inside the scope', () => {
    expect(() => checkWrite(ROOT, builder, 'game/src-evil/x.ts')).toThrow(/write access denied/);
    expect(() => checkRead(ROOT, tester, 'game/tests-old/x.ts')).toThrow(/read access denied/);
  });
});

describe('symlink escape', () => {
  const link = path.join(ROOT, 'game', 'tests', '__link_test__');
  let created = false;

  beforeAll(() => {
    try {
      fs.symlinkSync(os.tmpdir(), link, 'junction');
      created = true;
    } catch {
      // Creating links can need extra privileges; the test is skipped then.
    }
  });
  afterAll(() => {
    if (created) fs.rmSync(link, { recursive: false, force: true });
  });

  it('rejects paths that resolve outside the root through a link', ({ skip }) => {
    if (!created) skip();
    expect(() => checkWrite(ROOT, tester, 'game/tests/__link_test__/x.ts')).toThrow(/outside the project root/);
  });
});

describe('toolset', () => {
  const tools = createToolset({ agent: 'tester', scope: tester, commands: ['typecheck'], log: nullLog });

  it('refuses commands outside the allowlist', async () => {
    expect(await tools.handle('run_command', { name: 'e2e_tests' })).toHaveProperty('error');
    expect(await tools.handle('run_command', { name: 'rm -rf /' })).toHaveProperty('error');
  });

  it('returns sandbox errors instead of throwing', async () => {
    expect(await tools.handle('read_file', { path: 'game/src/index.ts' })).toMatchObject({ error: expect.stringMatching(/denied/) });
    expect(await tools.handle('read_file', { path: '../.env' })).toMatchObject({ error: expect.stringMatching(/escapes/) });
  });

  it('lists only readable files', async () => {
    const res = (await tools.handle('list_files', { path: '.' })) as { files: string[] };
    expect(res.files).toContain('spec/sokoban.md');
    expect(res.files.some((f) => f.startsWith('game/src/'))).toBe(false);
    expect(res.files.some((f) => f.startsWith('orchestrator/'))).toBe(false);
    const game = (await tools.handle('list_files', { path: 'game' })) as { files: string[] };
    expect(game.files).toContain('game/contract/types.ts');
    expect(game.files.some((f) => f.startsWith('game/src/'))).toBe(false);
    expect(await tools.handle('list_files', { path: 'game/src' })).toHaveProperty('error');
  });

  it('rejects unknown tools and disallowed file types', async () => {
    expect(await tools.handle('dispute_test', {})).toHaveProperty('error');
    expect(await tools.handle('write_file', { path: 'game/tests/run.js', content: '' })).toHaveProperty('error');
  });
});
