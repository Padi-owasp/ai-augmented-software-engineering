// The judge of the implement phase on one step whose answer is known, as Ralph's judge sees it: the same prompt,
// model and sandbox. The case's earlier runs and its step are patches in tasks/<task>/judge/.
import { MockActivityEnvironment } from '@temporalio/testing';
import type { ApiProvider, CallApiContextParams, ProviderResponse } from 'promptfoo';
import { changesSince, runAgent } from '../../src/activities';
import { agent } from '../../src/cli/common';
import { MODELS } from '../../src/config';
import { judgePrompt } from '../../src/workflows/prompts';
import { parseVerdict } from '../../src/workflows/support/text';
import type { AgentRun } from '../../src/types/agent';
import type { Changes } from '../../src/types/pipeline';
import { git, prepareCopy, removeCopy, repoDir, TASK_ID, taskFile } from './copy';

export default class Judge implements ApiProvider {
  id() {
    return `judge-implement-${agent}`;
  }

  async callApi(_prompt: string, context?: CallApiContextParams): Promise<ProviderResponse> {
    const { task, before, step } = context!.vars as Record<string, string>;
    const repo = await repoDir();
    const dir = await prepareCopy(repo, task);
    try {
      const patch = (name: string) => git(dir, 'am', '--quiet', taskFile(repo, task, `judge/${name}.patch`));
      if (before) await patch(before);
      const start = (await git(dir, 'rev-parse', 'HEAD')).trim();
      await patch(step);

      // The harness's activities, outside a worker
      const activity = new MockActivityEnvironment();
      const { commits }: Changes = await activity.run(changesSince, dir, start);
      const prompt = judgePrompt('implement', `Your task: ${TASK_ID}`, commits);
      const run: AgentRun = await activity.run(runAgent, { repoDir: dir, agent, mode: 'read' as const, model: MODELS.judge, step: 'judge implement', prompt });
      const verdict = parseVerdict(run.output);
      const human = String(context!.vars!.verdict);
      return {
        // First what a human said and what the judge said, then everything the judge wrote
        output: `Human: ${human}, judge: ${verdict.kind}\n\n${run.output}`,
        // What the judge was given, the commits of the step, so a case shows what was judged
        prompt,
        cost: run.costUsd,
        metadata: { verdict: verdict.kind },
      };
    } finally {
      await removeCopy(dir);
    }
  }
}
