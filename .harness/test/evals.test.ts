import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AssertionValueFunctionContext } from 'promptfoo';
import accepted from '../evals/lib/accepted';
import loadsSkill from '../evals/lib/loads-skill';
import { summary } from '../evals/lib/report';
import verdict from '../evals/lib/verdict';

// The assertions only read vars and the provider response
const context = (vars: Record<string, unknown>, metadata: Record<string, unknown>) => ({ vars, providerResponse: { metadata } }) as unknown as AssertionValueFunctionContext;

test('accepted follows the hidden tests, not the judge, and shows the first line as its reason', () => {
  assert.equal(accepted('Done, and the hidden acceptance tests pass', context({}, { accepted: true })).pass, true);
  const failed = accepted('Done, but the hidden acceptance tests fail:\nlog', context({}, { accepted: false, done: true }));
  assert.equal(failed.pass, false);
  assert.equal(failed.reason, 'Done, but the hidden acceptance tests fail:');
});

test('verdict passes when the judge decides as the human did, and a question is no PASS', () => {
  assert.equal(verdict('', context({ verdict: 'PASS' }, { verdict: 'PASS' })).pass, true);
  assert.equal(verdict('', context({ verdict: 'REJECT' }, { verdict: 'REJECT' })).pass, true);
  assert.equal(verdict('', context({ verdict: 'REJECT' }, { verdict: 'PASS' })).pass, false); // the bug ships
  assert.equal(verdict('', context({ verdict: 'PASS' }, { verdict: 'AMBIGUOUS' })).pass, false);
  assert.equal(verdict('', context({ verdict: 'REJECT' }, { verdict: 'AMBIGUOUS' })).pass, true);
});

test('loadsSkill sees a Skill call or a read of the SKILL.md, and nothing else', () => {
  const calls = (toolCalls: unknown[]) => ({ toolCalls });
  const skill = { name: 'Skill', input: { skill: 'java' } };
  const read = { name: 'Read', input: { file_path: '/repo/.agents/skills/java/SKILL.md' } };
  assert.equal(loadsSkill('', context({ skill: 'java', loads: true }, calls([skill]))).pass, true);
  assert.equal(loadsSkill('', context({ skill: 'java', loads: 'true' }, calls([read]))).pass, true);
  assert.equal(loadsSkill('', context({ skill: 'java', loads: false }, calls([skill]))).pass, false);
  assert.equal(loadsSkill('', context({ skill: 'java', loads: false }, calls([{ name: 'Skill', input: { skill: 'testing' } }]))).pass, true);
  assert.equal(loadsSkill('', context({ skill: 'java', loads: true }, calls([]))).pass, false);
  // Copilot's names for the same tools
  assert.equal(loadsSkill('', context({ skill: 'java', loads: true }, calls([{ name: 'skill', input: { skill: 'java' } }]))).pass, true);
  assert.equal(loadsSkill('', context({ skill: 'java', loads: true }, calls([{ name: 'view', input: { path: '/repo/.claude/skills/java/SKILL.md' } }]))).pass, true);
  assert.equal(loadsSkill('', context({ skill: 'java', loads: false }, calls([{ name: 'view', input: { path: '/repo/src/Main.java' } }]))).pass, true);
});

test('the report counts pass@k and pass^k, and leaves runs that errored out', () => {
  const text = summary(new Map([
    ['always', [true, true, true]],
    ['sometimes', [true, false, true]],
    ['never', [false, false, false]],
    ['limit', [undefined, undefined, undefined]], // no graded run: not a case
    ['one error', [true, undefined, true]],
  ]));
  assert.match(text, /✓✓✓ {2}always/);
  assert.match(text, /EEE {2}limit/);
  assert.match(text, /pass@k 3 of 4 cases, pass\^k 2 of 4, 4 runs failed with an error/);
});
