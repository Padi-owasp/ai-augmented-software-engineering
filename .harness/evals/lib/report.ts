// After an eval: each case's runs, with pass@k (at least one run passed) and pass^k (every run passed).
// promptfoo shows every run as a row of its own. An agent often looks fine by the first and poor by the second.
// A run that failed with an error, for example a usage limit, says nothing about the case: it shows as E, and
// doesn't count.
interface Result {
  success: boolean;
  // 1: an assertion failed, 2: the run itself failed. promptfoo also fills `error` for a failed assertion
  failureReason?: number;
  testCase: { description?: string; vars?: Record<string, unknown> };
}

const ERROR = 2; // promptfoo's ResultFailureReason.ERROR

// One run: true passed, false failed, undefined failed with an error
type Run = boolean | undefined;

export function afterAll({ results }: { results: Result[] }): void {
  const cases = new Map<string, Run[]>();
  for (const { success, failureReason, testCase } of results) {
    const name = testCase.description ?? Object.values(testCase.vars ?? {}).join('  ');
    cases.set(name, [...(cases.get(name) ?? []), failureReason === ERROR ? undefined : success]);
  }
  console.log(summary(cases));
}

// The text printed after the eval: a line per case, then the totals
export function summary(cases: Map<string, Run[]>): string {
  const symbol = (run: Run) => (run === undefined ? 'E' : run ? '✓' : '✗');
  const lines = [...cases].map(([name, runs]) => `  ${runs.map(symbol).join('')}  ${name}`);

  // Runs that errored are left out: a case with no graded run isn't counted at all
  const graded = [...cases.values()].map((runs) => runs.filter((run) => run !== undefined)).filter((runs) => runs.length);
  const errors = [...cases.values()].flat().filter((run) => run === undefined).length;
  const atLeastOne = graded.filter((runs) => runs.some(Boolean)).length;
  const every = graded.filter((runs) => runs.every(Boolean)).length;
  const totals = `pass@k ${atLeastOne} of ${graded.length} cases, pass^k ${every} of ${graded.length}${errors ? `, ${errors} runs failed with an error` : ''}`;
  return `\nCases, the runs of each:\n${lines.join('\n')}\n${totals}\n`;
}
