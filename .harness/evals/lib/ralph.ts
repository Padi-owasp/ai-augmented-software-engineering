// One Ralph loop on an eval task, unattended, in a copy of your last commit: the generator (the implement agent)
// and the judge that lets its steps through. The loop runs on the flows worker, as `flows ralph` does. Afterwards
// the task's hidden acceptance tests, which neither of them saw, decide whether the work is right.
import { Client, Connection, WorkflowFailedError } from '@temporalio/client';
import type { ApiProvider, CallApiContextParams, ProviderResponse } from 'promptfoo';
import { address, agent } from '../../src/cli/common';
import { dollars, TASK_QUEUE, type Usage, worktreeName } from '../../src/config';
import { staleWorker } from '../../src/lib/worker-version';
import type { RalphResult } from '../../src/types/pipeline';
import { failureMessage } from '../../src/workflows/support/failure';
import { hiddenTests, prepareCopy, removeCopy, repoDir, TASK_ID } from './copy';

export default class Ralph implements ApiProvider {
  id() {
    return `ralph-${agent}`;
  }

  async callApi(_prompt: string, context?: CallApiContextParams): Promise<ProviderResponse> {
    const { task } = context!.vars as Record<string, string>;
    const repo = await repoDir();
    // The loop runs on the worker's harness: it has to be the one you committed
    const stale = staleWorker(repo);
    if (stale) return { error: stale };
    const dir = await prepareCopy(repo, task);
    try {
      const client = new Client({ connection: await Connection.connect({ address }) });
      // evals-…: flows watch leaves these loops out, they work in a copy
      const workflowId = `evals-${dir.split('/').at(-1)}`;
      const handle = await client.workflow.start('ralph', { taskQueue: TASK_QUEUE, workflowId, args: [{ repoDir: dir, agent, task: TASK_ID, unattended: true }] });
      console.log(`${task}: ${workflowId} works in ${dir}`);

      let usage: Usage;
      let stopped: string | undefined; // why the loop stopped before the task was done
      try {
        const result: RalphResult = await handle.result();
        usage = result;
        if (!result.done) stopped = 'out of runs';
      } catch (err) {
        if (!(err instanceof WorkflowFailedError)) throw err;
        usage = ((err.cause as { details?: unknown[] })?.details?.[0] ?? {}) as Usage; // what the runs cost so far
        stopped = failureMessage(err);
      }
      // The judge let the last step through as the end of the task: are the hidden tests of the same opinion?
      const tests = stopped ? undefined : await hiddenTests(repo, `${dir}/.harness/worktrees/${worktreeName(TASK_ID)}`, task);
      const rejections = usage.rejections ?? 0;
      const rejectedBecause = usage.rejectedBecause ?? [];
      const metadata = { done: !stopped, accepted: !!tests?.pass, rejections, rejectedBecause, costByRole: usage.costByRole };
      const outcome = stopped
        ? `The loop stopped: ${stopped}`
        : tests!.pass ? 'Done, and the hidden acceptance tests pass' : `Done, but the hidden acceptance tests fail:\n${tests!.tail}`;
      // What a reader of the row wants after the verdict: how much the judge had to send back, and why, and the cost
      const rejected = rejections ? `\n\nThe judge or the checks rejected ${rejections} run${rejections === 1 ? '' : 's'}:\n${rejectedBecause.map((why) => `- ${why.split('\n')[0].slice(0, 200)}`).join('\n')}` : '\n\nNo run was rejected.';
      const roles = Object.entries(usage.costByRole ?? {}).map(([role, usd]) => `${role} ${dollars(usd)}`).join(', ');
      const output = `${outcome}${rejected}\n\nCost: ${dollars(usage.costUsd)}${roles ? ` (${roles})` : ''}`;
      return { output, cost: usage.costUsd ?? undefined, metadata };
    } finally {
      await removeCopy(dir);
    }
  }
}
