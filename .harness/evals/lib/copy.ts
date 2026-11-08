// The copy of your repository each eval run works in, and the hidden acceptance tests of its task.
// Each task is a folder .harness/evals/tasks/<id>/: task.md, the task the loop implements, as backlog/TASK-1-<id>.md; base, the
// commit its app code starts from; accept/, the hidden acceptance tests, laid out like the repository.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { TestResult } from '../../src/types/pipeline';

const run = promisify(execFile);
const TASKS = '.harness/evals/tasks';

// A file of a task, in your checkout
export function taskFile(repo: string, task: string, name: string): string {
  return path.join(repo, TASKS, task, name);
}

// The id the task has in the copy's backlog
export const TASK_ID = 'TASK-1';

// What a copy takes from the task's start commit: the app code. Everything else, the skills, the harness and
// the build setup, is the setup under test, and comes from your checkout's last commit.
const APP = ['src'];
// What a copy doesn't get: other work, which the agents would pick up, and the evals themselves, with every
// task's hidden tests and the judge's cases
const LEFT_OUT = ['backlog', 'specs', '.harness/evals'];

export async function git(cwd: string, ...args: string[]): Promise<string> {
  return (await run('git', args, { cwd, maxBuffer: 50_000_000 })).stdout;
}

// The repository the evals run from: the one promptfoo runs in
export async function repoDir(): Promise<string> {
  return (await git(process.cwd(), 'rev-parse', '--show-toplevel')).trim();
}

// The files of a commit of your repository, unpacked into `dir`: only those of `paths`, or all of them
async function unpack(repo: string, commit: string, dir: string, paths: string[] = []): Promise<void> {
  const script = 'git -C "$1" archive "$2" "${@:4}" | tar -x -C "$3"';
  await run('bash', ['-c', script, 'unpack', repo, commit, dir, ...paths], { maxBuffer: 50_000_000 });
}

// A copy of your repository for one run, outside it: ~/.flows/evals/<task>-<random>, on the branch `evals`. It
// has the files of your last commit with the task's app code, and the task in backlog/. Uncommitted changes
// aren't in it. It is a repository of its own with one commit: no history and no remote, so nothing in it
// leads back to the hidden tests, or to the code the task asks for.
export async function prepareCopy(repo: string, task: string): Promise<string> {
  const dir = path.join(process.env.FLOWS_EVALS_DIR ?? path.join(os.homedir(), '.flows/evals'), `${task}-${randomUUID().slice(0, 8)}`);
  await mkdir(dir, { recursive: true });
  await unpack(repo, 'HEAD', dir);
  for (const left of [...APP, ...LEFT_OUT]) await rm(path.join(dir, left), { recursive: true, force: true });
  const base = (await readFile(taskFile(repo, task, 'base'), 'utf8')).trim();
  await unpack(repo, base, dir, APP);
  await mkdir(path.join(dir, 'backlog'));
  await cp(taskFile(repo, task, 'task.md'), path.join(dir, 'backlog', `${TASK_ID}-${task}.md`));
  await git(dir, 'init', '--quiet', '-b', 'evals');
  await git(dir, 'add', '-A');
  await git(dir, '-c', 'user.name=evals', '-c', 'user.email=evals@localhost', 'commit', '--quiet', '-m', `Evals: ${task}, the app code of ${base.slice(0, 7)}`);
  return dir;
}

export async function removeCopy(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}

// The task's hidden acceptance tests go into `dir`, all the tests run, and the hidden ones go again
export async function hiddenTests(repo: string, dir: string, task: string): Promise<TestResult> {
  const source = taskFile(repo, task, 'accept');
  const files = await filesIn(source);
  await cp(source, dir, { recursive: true });
  try {
    await run('task', ['test'], { cwd: dir, maxBuffer: 50_000_000 });
    return { pass: true, tail: '' };
  } catch (err) {
    const { stdout = '', stderr = '' } = err as { stdout?: string; stderr?: string };
    return { pass: false, tail: (stdout + stderr).slice(-3_000) };
  } finally {
    for (const file of files) await rm(path.join(dir, file), { force: true });
  }
}

async function filesIn(dir: string, prefix = ''): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(path.join(dir, prefix), { withFileTypes: true })) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...(await filesIn(dir, relative)));
    else files.push(relative);
  }
  return files;
}
