// The free check, before any agent runs: is each skill well-formed, and does each skill the agent may load
// on its own have routing cases of both kinds? `task evals:lint`
//
// A skill with `disable-model-invocation: true` is started by the harness, never chosen by the agent: it has
// nothing to route, so it needs no cases.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SKILLS = path.resolve(__dirname, '../../.agents/skills');
const CASES = path.resolve(__dirname, 'skill-loaded'); // a file per skill: <skill>.yaml
const MAX_DESCRIPTION = 1024; // what Claude Code accepts for a skill's description

const problems: string[] = [];
const fail = (skill: string, message: string) => problems.push(`${skill}: ${message}`);

function frontmatter(text: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
  const fields: Record<string, string> = {};
  for (const line of block.split('\n')) {
    const [, key, value] = /^([\w-]+):\s*(.*)$/.exec(line) ?? [];
    if (key) fields[key] = value.replace(/^"(.*)"$/, '$1');
  }
  return fields;
}

// An empty folder, which git doesn't track, is no skill
const skills = readdirSync(SKILLS, { withFileTypes: true }).filter((entry) => entry.isDirectory() && readdirSync(path.join(SKILLS, entry.name)).length);
for (const { name: skill } of skills) {
  const dir = path.join(SKILLS, skill);
  const file = path.join(dir, 'SKILL.md');
  if (!existsSync(file)) {
    fail(skill, 'has no SKILL.md');
    continue;
  }
  const text = readFileSync(file, 'utf8');
  const fields = frontmatter(text);

  if (fields.name !== skill) fail(skill, `name is "${fields.name ?? ''}", the folder is "${skill}"`);
  if (!fields.description) fail(skill, 'has no description');
  else if (fields.description.length > MAX_DESCRIPTION) fail(skill, `description is ${fields.description.length} characters, at most ${MAX_DESCRIPTION}`);

  // Every file the skill links to is there
  for (const [, target] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    if (/^(https?:|mailto:)/.test(target)) continue;
    if (!existsSync(path.resolve(dir, target))) fail(skill, `links to ${target}, which doesn't exist`);
  }

  // The skills the agent loads by itself have routing cases: some that should load, some near misses that shouldn't
  if (fields['disable-model-invocation'] !== 'true') {
    const cases = path.join(CASES, `${skill}.yaml`);
    if (!existsSync(cases)) {
      fail(skill, `the agent loads it by itself, and it has no cases in evals/skill-loaded/${skill}.yaml`);
      continue;
    }
    const yaml = readFileSync(cases, 'utf8');
    const positive = (yaml.match(/loads:\s*true/g) ?? []).length;
    const negative = (yaml.match(/loads:\s*false/g) ?? []).length;
    // In `{ ... }` a comma ends a value: an unquoted prompt with a comma is cut off there, and the agent
    // runs the half of it without any error
    for (const line of yaml.split('\n')) {
      const prompt = /prompt:\s*(.*?)\s*\}\s*$/.exec(line)?.[1];
      if (prompt !== undefined && !/^(".*"|'.*')$/.test(prompt) && prompt.includes(',')) {
        fail(skill, `skill-loaded/${skill}.yaml: the prompt "${prompt.slice(0, 40)}…" has a comma, so quote it`);
      }
    }
    if (!positive) fail(skill, `skill-loaded/${skill}.yaml has no case that should load it`);
    if (!negative) fail(skill, `skill-loaded/${skill}.yaml has no near miss that shouldn't load it`);
  }
}

if (problems.length) {
  console.error(`${problems.length} problem${problems.length > 1 ? 's' : ''} in ${skills.length} skills:\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`${skills.length} skills, all well-formed`);
