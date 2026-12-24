import fs from 'node:fs';
import path from 'node:path';

export interface Scope {
  // Root-relative POSIX prefixes; a trailing '/' means "this directory and below".
  read: string[];
  write: string[];
}

export class SandboxError extends Error {
  override name = 'SandboxError';
}

const FORBIDDEN_CHARS = /[\0:*?"<>|]/;

export function resolveInRoot(root: string, p: unknown): { abs: string; rel: string } {
  if (typeof p !== 'string' || p.trim() === '') throw new SandboxError('path must be a non-empty string');
  if (path.isAbsolute(p) || /^[a-zA-Z]:/.test(p) || p.startsWith('\\\\')) {
    throw new SandboxError('absolute paths are not allowed; use paths relative to the project root');
  }
  if (FORBIDDEN_CHARS.test(p)) throw new SandboxError('path contains forbidden characters');

  const abs = path.resolve(root, p);
  const rel = path.relative(root, abs);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new SandboxError('path escapes the project root');
  }
  assertNoLinkEscape(root, abs);
  return { abs, rel: rel.split(path.sep).join('/') };
}

// Blocks symlinks/junctions that point outside the root.
function assertNoLinkEscape(root: string, abs: string): void {
  let existing = abs;
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) return;
    existing = parent;
  }
  const realRoot = fs.realpathSync.native(root);
  const real = fs.realpathSync.native(existing);
  const rel = path.relative(realRoot, real);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) {
    throw new SandboxError('path resolves outside the project root');
  }
}

export function isAllowed(rel: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) =>
    prefix.endsWith('/') ? rel.startsWith(prefix) || rel === prefix.slice(0, -1) : rel === prefix,
  );
}

export function checkRead(root: string, scope: Scope, p: unknown): { abs: string; rel: string } {
  const r = resolveInRoot(root, p);
  if (!isAllowed(r.rel, scope.read)) {
    throw new SandboxError(`read access denied for "${r.rel}". Readable: ${scope.read.join(', ')}`);
  }
  return r;
}

export function checkWrite(root: string, scope: Scope, p: unknown): { abs: string; rel: string } {
  const r = resolveInRoot(root, p);
  if (!isAllowed(r.rel, scope.write) || scope.write.includes(r.rel + '/')) {
    throw new SandboxError(`write access denied for "${r.rel}". Writable: ${scope.write.join(', ')}`);
  }
  return r;
}
