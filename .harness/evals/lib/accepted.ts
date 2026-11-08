// Accepted: the loop finished the task, and its hidden acceptance tests pass. Two more shares come with it:
// "finished" (the loop said done), so the gap to "accepted" is the tasks the judge let through that aren't right,
// and "right the first time" (no run rejected), so the gap to "accepted" is the work the judge had to send back.
import type { AssertionValueFunctionContext, GradingResult } from 'promptfoo';

export default function accepted(output: string, { providerResponse }: AssertionValueFunctionContext): GradingResult {
  const metadata = providerResponse?.metadata;
  const accepted = !!metadata?.accepted;
  return {
    pass: accepted,
    score: accepted ? 1 : 0,
    reason: output.split('\n')[0],
    namedScores: {
      finished: metadata?.done ? 1 : 0,
      'right the first time': accepted && !metadata?.rejections ? 1 : 0,
    },
  };
}
