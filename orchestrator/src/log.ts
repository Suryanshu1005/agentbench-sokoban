import fs from 'node:fs';
import path from 'node:path';
import { RUNS_DIR } from './config.js';

export class RunLog {
  readonly dir: string;

  constructor() {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    this.dir = path.join(RUNS_DIR, stamp);
    fs.mkdirSync(this.dir, { recursive: true });
  }

  event(type: string, data: Record<string, unknown> = {}): void {
    const line = JSON.stringify({ t: new Date().toISOString(), type, ...data });
    fs.appendFileSync(path.join(this.dir, 'log.jsonl'), line + '\n');
  }

  writeJson(name: string, data: unknown): void {
    fs.writeFileSync(path.join(this.dir, name), JSON.stringify(data, null, 2));
  }

  appendText(name: string, text: string): void {
    fs.appendFileSync(path.join(this.dir, name), text);
  }

  info(msg: string): void {
    console.log(`[${new Date().toLocaleTimeString()}] ${msg}`);
    this.event('info', { msg });
  }
}
