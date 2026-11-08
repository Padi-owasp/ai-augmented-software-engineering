// GitHub Copilot CLI on one prompt, as the Claude Agent SDK provider runs Claude Code: in your checkout as it is,
// read-only, for at most max_turns turns. `copilot --output-format json` writes one event per line. Its tool calls
// go to the grader in metadata.toolCalls, like the Claude provider's, so loads-skill.ts reads both the same way.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';
import type { ApiProvider, ProviderOptions, ProviderResponse } from 'promptfoo';

const REPO = path.resolve(__dirname, '../../..');

interface Config {
  model?: string;
  max_turns?: number;
}

export default class Copilot implements ApiProvider {
  readonly config: Config;

  constructor(options: ProviderOptions = {}) {
    this.config = options.config ?? {};
  }

  id() {
    return 'copilot';
  }

  async callApi(prompt: string): Promise<ProviderResponse> {
    const { model, max_turns: maxTurns = 10 } = this.config;
    const args = [
      '-p', prompt, '--output-format', 'json',
      ...(model ? ['--model', model] : []),
      // Read-only: the tools to look around and to load a skill, nothing that writes or runs a command
      '--available-tools', 'view', 'glob', 'grep', 'skill', '--allow-all-tools',
      '--disable-builtin-mcps', '--no-ask-user', '--no-auto-update',
    ];
    const child = spawn('copilot', args, { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr += chunk));

    const toolCalls: { name: string; input: Record<string, unknown> }[] = [];
    let answer = '';
    let turns = 0;
    for await (const line of createInterface({ input: child.stdout })) {
      const event = parse(line);
      if (event?.type === 'tool.execution_start') toolCalls.push({ name: event.data.toolName, input: event.data.arguments ?? {} });
      if (event?.type === 'assistant.message' && event.data.content) answer = event.data.content;
      // Like Claude's max_turns: a skill loads in the first turns, there is no need to let it finish the task
      if (event?.type === 'assistant.turn_start' && ++turns > maxTurns) child.kill();
    }
    const code: number | null = child.exitCode ?? (await new Promise((resolve) => child.once('close', resolve)));

    if (code !== 0 && turns <= maxTurns) return { error: `copilot exited with code ${code}: ${stderr.trim().slice(-2_000)}` };
    return { output: answer, metadata: { toolCalls } };
  }
}

function parse(line: string): { type: string; data: Record<string, any> } | undefined {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}
