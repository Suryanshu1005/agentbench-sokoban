import { ApiError, GoogleGenAI, type Chat, type GenerateContentResponse, type Part } from '@google/genai';
import { config } from './config.js';
import type { RunLog } from './log.js';
import type { Toolset } from './tools.js';

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

export class Agent {
  private readonly chat: Chat;

  constructor(
    ai: GoogleGenAI,
    readonly name: string,
    readonly model: string,
    systemInstruction: string,
    private readonly tools: Toolset,
    private readonly log: RunLog,
  ) {
    this.chat = ai.chats.create({
      model,
      config: { systemInstruction, tools: [{ functionDeclarations: tools.declarations }], temperature: 0.2 },
    });
  }

  // Sends a message and services tool calls until the model answers with plain text.
  async send(message: string): Promise<string> {
    this.log.event('agent_message', { agent: this.name, message });
    let response = await this.sendWithRetry([{ text: message }]);

    for (let stepCount = 0; ; stepCount++) {
      const calls = response.functionCalls ?? [];
      if (calls.length === 0) break;
      if (stepCount >= config.maxToolSteps) {
        this.log.info(`${this.name}: tool step limit reached`);
        response = await this.sendWithRetry([
          { text: 'Tool step limit reached. Stop calling tools and summarize what you did and what is left.' },
        ]);
        break;
      }

      const parts: Part[] = [];
      for (const call of calls) {
        const name = call.name ?? '';
        const args = (call.args ?? {}) as Record<string, unknown>;
        const result = await this.tools.handle(name, args);
        this.log.event('tool_call', {
          agent: this.name,
          name,
          args: name === 'write_file' ? { path: args.path } : args,
          error: result.error,
        });
        const shownPath = typeof args.path === 'string' ? ` ${args.path}` : typeof args.name === 'string' ? ` ${args.name}` : '';
        console.log(`  ${this.name} -> ${name}${shownPath}${result.error ? `  (error: ${result.error})` : ''}`);
        parts.push({ functionResponse: { id: call.id, name, response: result } });
      }
      response = await this.sendWithRetry(parts);
    }

    const text = response.text ?? '';
    this.log.event('agent_reply', { agent: this.name, text, usage: response.usageMetadata });
    return text;
  }

  private async sendWithRetry(message: Part[]): Promise<GenerateContentResponse> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.chat.sendMessage({ message });
      } catch (err) {
        const status = err instanceof ApiError ? err.status : undefined;
        if (attempt >= 6 || (status !== undefined && !RETRYABLE.has(status))) throw err;
        const delay = Math.min(60_000, 2_000 * 2 ** (attempt - 1));
        this.log.info(`${this.name}: API error ${status ?? (err as Error).message}; retrying in ${delay / 1000}s`);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
}
