import fs from 'node:fs';
import path from 'node:path';
import { Type, type FunctionDeclaration } from '@google/genai';
import { config, ROOT } from './config.js';
import { COMMAND_NAMES, runCommand, summarize, truncate, type CommandName } from './commands.js';
import { checkRead, checkWrite, isAllowed, SandboxError, type Scope } from './sandbox.js';
import type { RunLog } from './log.js';

export interface Dispute {
  testTitle: string;
  specSection: string;
  reason: string;
}

export interface ToolOptions {
  agent: string;
  scope: Scope;
  commands: readonly CommandName[];
  log: RunLog;
  // When set, command output is reduced to lines mentioning these root-relative paths (keeps the Tester black-box).
  outputFilter?: (line: string) => boolean;
  onDispute?: (d: Dispute) => void;
}

export interface Toolset {
  declarations: FunctionDeclaration[];
  handle(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
}

const SKIP_DIRS = new Set(['node_modules', '.results', 'test-results', 'playwright-report', '.git']);
const MAX_LIST = 500;

function listFiles(absDir: string, relDir: string, scope: Scope, out: string[]): void {
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (out.length >= MAX_LIST) return;
    if (SKIP_DIRS.has(entry.name) || entry.isSymbolicLink()) continue;
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      // Descend only into directories that contain something readable.
      if (scope.read.some((p) => p.startsWith(rel + '/') || isAllowed(rel, scope.read))) {
        listFiles(path.join(absDir, entry.name), rel, scope, out);
      }
    } else if (isAllowed(rel, scope.read)) {
      out.push(rel);
    }
  }
}

export function createToolset(opts: ToolOptions): Toolset {
  const { scope } = opts;
  const declarations: FunctionDeclaration[] = [
    {
      name: 'list_files',
      description: `List readable files (recursively). Paths are relative to the project root. Readable: ${scope.read.join(', ')}`,
      parameters: {
        type: Type.OBJECT,
        properties: { path: { type: Type.STRING, description: 'Directory to list, e.g. "game/tests". Use "." for everything readable.' } },
        required: ['path'],
      },
    },
    {
      name: 'read_file',
      description: 'Read a UTF-8 text file. Path is relative to the project root.',
      parameters: {
        type: Type.OBJECT,
        properties: { path: { type: Type.STRING } },
        required: ['path'],
      },
    },
    {
      name: 'write_file',
      description: `Create or overwrite a UTF-8 text file with the full content. Writable: ${scope.write.join(', ')}`,
      parameters: {
        type: Type.OBJECT,
        properties: { path: { type: Type.STRING }, content: { type: Type.STRING } },
        required: ['path', 'content'],
      },
    },
    {
      name: 'run_command',
      description: `Run a project command in game/ and get a summary. Allowed: ${opts.commands.join(', ')}.`,
      parameters: {
        type: Type.OBJECT,
        properties: { name: { type: Type.STRING, enum: [...opts.commands], format: 'enum' } },
        required: ['name'],
      },
    },
  ];
  if (opts.onDispute) {
    declarations.push({
      name: 'dispute_test',
      description:
        'Flag a test you believe contradicts or goes beyond the spec. The Tester reviews it after your turn. Quote the spec text you rely on.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          test_title: { type: Type.STRING },
          spec_section: { type: Type.STRING, description: 'Section number and quoted spec text' },
          reason: { type: Type.STRING },
        },
        required: ['test_title', 'spec_section', 'reason'],
      },
    });
  }

  async function dispatch(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    switch (name) {
      case 'list_files': {
        const p = String(args.path ?? '.');
        const out: string[] = [];
        if (p === '.' || p === '' || p === './') {
          listFiles(ROOT, '', scope, out);
        } else {
          const r = checkRead(ROOT, { ...scope, read: [...scope.read, ...scope.read.map(parentDirs).flat()] }, p);
          if (!fs.existsSync(r.abs) || !fs.statSync(r.abs).isDirectory()) return { error: `not a directory: ${r.rel}` };
          listFiles(r.abs, r.rel, scope, out);
        }
        return { files: out, truncated: out.length >= MAX_LIST };
      }
      case 'read_file': {
        const r = checkRead(ROOT, scope, args.path);
        if (!fs.existsSync(r.abs) || !fs.statSync(r.abs).isFile()) return { error: `file not found: ${r.rel}` };
        if (fs.statSync(r.abs).size > config.maxFileBytes) return { error: `file too large: ${r.rel}` };
        return { path: r.rel, content: fs.readFileSync(r.abs, 'utf8') };
      }
      case 'write_file': {
        const r = checkWrite(ROOT, scope, args.path);
        if (typeof args.content !== 'string') return { error: 'content must be a string' };
        if (Buffer.byteLength(args.content) > config.maxFileBytes) return { error: 'content too large' };
        if (!/\.(ts|css|json)$/.test(r.rel)) return { error: 'only .ts, .css and .json files may be written' };
        fs.mkdirSync(path.dirname(r.abs), { recursive: true });
        const before = fs.existsSync(r.abs) ? fs.readFileSync(r.abs, 'utf8') : null;
        fs.writeFileSync(r.abs, args.content);
        opts.log.event('file_write', { agent: opts.agent, path: r.rel, created: before === null, bytes: args.content.length });
        opts.log.appendText(`files-${opts.agent}.log`, `\n===== ${new Date().toISOString()} ${r.rel} =====\n${args.content}\n`);
        return { ok: true, path: r.rel, bytes: args.content.length };
      }
      case 'run_command': {
        const cmd = args.name as CommandName;
        if (!opts.commands.includes(cmd) || !COMMAND_NAMES.includes(cmd)) {
          return { error: `command not allowed. Allowed: ${opts.commands.join(', ')}` };
        }
        const result = await runCommand(cmd);
        opts.log.event('command', { agent: opts.agent, name: cmd, ok: result.ok, exitCode: result.exitCode });
        let text = summarize(result, Number.MAX_SAFE_INTEGER);
        if (opts.outputFilter) text = text.split('\n').filter(opts.outputFilter).join('\n') || `${cmd}: ${result.ok ? 'OK' : 'FAILED'}`;
        return { ok: result.ok, output: truncate(text) };
      }
      case 'dispute_test': {
        if (!opts.onDispute) return { error: 'unknown tool' };
        const d: Dispute = {
          testTitle: String(args.test_title ?? ''),
          specSection: String(args.spec_section ?? ''),
          reason: String(args.reason ?? ''),
        };
        opts.onDispute(d);
        return { ok: true, note: 'Recorded. The Tester will review it after your turn.' };
      }
      default:
        return { error: `unknown tool: ${name}` };
    }
  }

  return {
    declarations,
    async handle(name, args) {
      try {
        return await dispatch(name, args ?? {});
      } catch (err) {
        if (err instanceof SandboxError) return { error: err.message };
        return { error: `tool failed: ${(err as Error).message}` };
      }
    },
  };
}

// "game/tests/" -> ["game/"], so listing "game" is allowed but only shows readable files.
function parentDirs(prefix: string): string[] {
  const parts = prefix.replace(/\/$/, '').split('/');
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('/'));
}
