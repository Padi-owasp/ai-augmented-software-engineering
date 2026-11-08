// Whether the agent loaded the case's skill, from its tool calls: it called the skill tool with it, or read
// its SKILL.md, for example through a link from another skill. Plain code, no judge. The tools are Claude Code's
// Skill and Read, or Copilot's skill and view.
import type { AssertionValueFunctionContext, GradingResult } from 'promptfoo';

interface ToolCall {
  name: string;
  input?: Record<string, unknown>;
}

export default function loadsSkill(_output: string, { vars, providerResponse }: AssertionValueFunctionContext): GradingResult {
  const skill = String(vars.skill);
  const loads = vars.loads === true || vars.loads === 'true';
  const calls = (providerResponse?.metadata?.toolCalls ?? []) as ToolCall[];
  const loaded = calls.some(({ name, input }) =>
    ((name === 'Skill' || name === 'skill') && input?.skill === skill) ||
    ((name === 'Read' || name === 'view') && String(input?.file_path ?? input?.path ?? '').endsWith(`skills/${skill}/SKILL.md`)));
  const expected = loads ? 'should load' : "shouldn't load";
  return {
    pass: loaded === loads,
    score: loaded === loads ? 1 : 0,
    reason: `${skill} ${expected}, and it ${loaded ? 'loaded' : "didn't load"}`,
  };
}
