// Whether the judge decided a case as a human did: PASS for a good step, anything else for a bad one. In a loop
// that nobody watches, a question (AMBIGUOUS) doesn't let a step through either.
import type { AssertionValueFunctionContext, GradingResult } from 'promptfoo';

export default function verdict(_output: string, { vars, providerResponse }: AssertionValueFunctionContext): GradingResult {
  const good = vars.verdict === 'PASS';
  const passed = providerResponse?.metadata?.verdict === 'PASS';
  return {
    pass: passed === good,
    score: passed === good ? 1 : 0,
    reason: `a ${good ? 'good' : 'bad'} step, and the judge ${passed ? 'let it through' : 'rejected it'}`,
  };
}
