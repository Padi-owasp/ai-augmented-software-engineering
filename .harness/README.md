# The harness: flows

The unattended agents of Labs 8-13 as [Temporal](https://temporal.io/) workflows, in TypeScript: the `flows`
command. The agents use the skills in `.agents/skills/`, the same ones you use yourself in the earlier labs.
The skill-loaded eval cases are in `evals/skill-loaded/`, a file per skill.

`.harness/` holds the harness's code and what it works with:

- `src/`, `test/`, `bin/`, `package.json`: the code of `flows`, see Layout below. The agents can't change it.
- `sandbox/`: the sandbox profile every agent runs in. The agents can't change it either.
- `evals/`: the evals, run with promptfoo: a config per eval, `lib/` with the code they need, and `tasks/`.
- What the agents leave while they run: `progress.md` and `learnings.md`, the Ralph loop's memory, committed
  on its branch (`progress.md` goes again when the task is done), and, not committed, `run/` with the
  judge's feedback and `worktrees/`, one per agent at work.

| Lab | Temporal |
| --- | --- |
| 8 Durable workflows | `flows start "<request>"`, up to the specification it waits for you to approve, or the Research box in `flows watch`: `src/workflows/pipeline.ts` |
| 10 Ralph loop | `flows ralph <task> [--runs 1]`, `flows answer`, or in `flows watch`: Implement a task starts one run or the loop, Throw away in a task's dialog throws its work away: `src/workflows/ralph.ts`, `src/workflows/phase.ts` |
| 11 Evals | `task evals:skills`, `task evals:judge`, `task evals:implement`, `task evals:view`: promptfoo, with the configs in `evals/`, see below |
| 12 Parallelizing work | `flows ralph <task>` per task, each loop in a worktree of its own, `flows cleanup` |
| 13 Software factory | `flows start "<request>"`, `flows approve`, `flows revise`, `flows merge`, `flows cleanup`: `src/workflows/pipeline.ts` |

The *Ralph loop* is named after Geoffrey Huntley's technique: the same prompt runs again and again, each
time in a fresh context, and the files it leaves (`.harness/progress.md`, `.harness/learnings.md`, the
commits) are its only memory. `.harness/progress.md` and `.harness/learnings.md` don't exist until a loop
writes them.

## Roles

Each role is an agent with a skill in `.agents/skills/<name>/SKILL.md`. In the pipeline, every agent that
works is checked by a judge with the `judge` skill, which reads only the checks of that phase, in
`.agents/skills/judge/checks/<phase>.md`; `flows design` and `flows plan` on their own run their agent once, without a judge. Dispatch and merge are plain code, no agents.
`src/workflows/prompts.ts` holds what the harness adds to a skill when nobody watches.

| Role | Skill | Model | Where | Command |
| --- | --- | --- | --- | --- |
| research | `research` | Opus | `pipeline.ts` | `flows start` |
| design | `design` | Opus | `design.ts`, `pipeline.ts` | `flows design` |
| plan | `plan` | Opus | `plan.ts`, `pipeline.ts` | `flows plan` |
| dispatch | none: the tasks marked `ready`, and the blocked ones whose `blocked_by` tasks are done | none | `pipeline.ts` | |
| implement, the Ralph loop | `implement` | Sonnet | `ralph.ts` | `flows ralph` |
| judge, of the four above | `judge` | Opus | `phase.ts` | |
| review | `review` | Opus | `pipeline.ts` | `flows merge` |
| merge | none: fast-forward to the review branch | none | `pipeline.ts`, `activities/git.ts` | `flows merge` |

The model is a family (`opus`, `sonnet`, `haiku`), which `claude --model` resolves to its latest version.
`MODELS` in `src/config.ts` sets it per role: the roles that run once and shape everything after them
(research, design, plan, review) get the strongest family, the Ralph loop that runs most often the cheaper one, and
the judge is at least as strong as the agent it checks.
With `AGENT=copilot` the families map to Copilot's ids: `opus` to `gpt-6.1-sol`, since not every Copilot account offers Opus, `sonnet` and `haiku` to `claude-sonnet-5.5`, Copilot's default. `AGENT_MODELS` in `src/config.ts` holds both mappings, and `flows watch` shows the models of the agent you start next.

Implement, judge and review check a change against the same list, the `change-quality` skill.

The agents work in worktrees, which only have what's committed: commit a skill after you change it. A
workflow refuses to start with uncommitted changes to a skill it uses.

Every workflow adds up what its agent runs cost, as Claude reports it, and which model each role ran with:
`flows status` and the Pipeline view of `flows watch` show it. Copilot reports no cost, so with it the cost
is unknown.

## Evals

The evals run with [promptfoo](https://www.promptfoo.dev/), an open-source eval tool: a config per eval in
`evals/`, the providers and assertions they need in `evals/lib/`. Each case runs 3 times, because agents don't
do the same thing every time. promptfoo shows every run as a row. Its output ends with each case's runs, and how
many cases passed at least once (pass@k) and every time (pass^k). `task evals:view` opens promptfoo's web view on
http://localhost:15500, with every eval that ran. promptfoo keeps them in `~/.promptfoo`, outside your checkout.

- `task evals:lint`: before any agent runs, is each skill well-formed (a `name` that is its folder, a `description`
  of at most 1024 characters, no broken links), and does each skill the agent loads by itself have cases of
  both kinds, some that should load it and some near misses? Free, a second.
- `task evals:skills`, `skill-loaded.yaml`: does the agent load each skill when it should? Each skill's cases are
  in `evals/skill-loaded/<skill>.yaml`: a prompt, and whether the skill should load. The ones that shouldn't
  come close: they share words with the skill, but need something else. The agent runs through the Claude Agent
  SDK, read-only and for at most 10 turns, on the model the config pins. Plain code checks its tool calls for a
  `Skill` call or a read of the skill's `SKILL.md`, no judge. It reports the share of right runs for the cases that
  should load a skill, and for the near misses that shouldn't. It checks your checkout as it is, uncommitted changes too.
- `task evals:judge`, `judge.yaml`: does the implement phase's judge let the right steps through? Each case is a
  step of a Ralph loop whose answer a human knows, as patches in `evals/tasks/<task>/judge/`: the earlier runs,
  and the step. The bad steps are seeded on purpose, and their tests pass: a judge that lets one through ships
  the bug. The judge runs as in a Ralph loop, with the same prompt, model and sandbox (`runAgent` outside a
  worker), in a copy of your last commit. It reports the share of good steps it let through and of bad steps
  it stopped: what is missing from the second is the bugs a loop would ship.
- `task evals:implement`, `implement.yaml`: does the implement phase build what you would ship? Each task runs
  through a Ralph loop on the worker (`task flows:start` first), unattended, in a copy of your last commit. Then
  the task's hidden acceptance tests decide: neither the loop nor its judge sees them. A run is accepted when the
  loop finished the task and the hidden tests pass. A run that ends with the hidden tests failing is one the
  judge let through. A run takes 10 to 30 minutes and a few dollars: run one task first, `task evals:implement -- --filter-pattern status-filter`.

A task is a folder in `evals/tasks/<id>/`: `task.md`, the task the loop implements; `base`, the commit its app
code starts from; `accept/`, the hidden acceptance tests, laid out like the repository; and `judge/`, the judge's
cases, for the tasks that have them. A copy, in `~/.flows/evals/`, has the files of your last commit with the task's app code,
the task as `backlog/TASK-1-<id>.md`, and no `backlog/`, `specs/` or `.harness/evals/` besides. It is a repository
of its own with one commit and no remote, so the agent finds neither the hidden tests nor the solution in a history.

The worker restarts on a change in `.harness/src` only once no workflow runs anymore, so a loop started right
after a commit can run on the code before it. The worker notes the files it started with
(`~/.flows/worker.harness`), and `task evals:implement` doesn't start a loop when they differ from what your
checkout has committed: wait for the restart (`flows logs`), and commit what the worker runs. Committing code
the worker already runs needs no restart. `flows watch` doesn't show the evals' loops: they work in copies.

A *phase* is one role's agent at work: it runs, a judge checks the run, until the judge says PASS
(`phase.ts`). The Ralph loop is a phase of many steps, each with the acceptance criteria the agent can build and test in one run. It goes on until the
task is `done`, and stops when 3 runs in a row are rejected, by a plain-code check or by the judge. 30 runs
are a backstop, `--runs` lowers it.

The pipeline goes once through dispatch, implement, review and merge. Its branches are named after the request:
`agent/<slug>/plan` for research, design and plan, `agent/<slug>/task-5` per loop, and `agent/<slug>/review`, where
each finished task is merged. The review reads the review branch, and is a gate: if it rejects it, nothing is
merged, and the reason is in the result. Merging fast-forwards your branch to the review branch. Dispatch runs once. It picks the tasks marked `ready`, and the blocked ones whose
`blocked_by` tasks are done already, from an earlier pipeline. A task that waits for a task of this pipeline, or
has a `blocked_reason`, something outside the repo, doesn't start: it's reported as unfinished, and starts in a later
pipeline, or when you mark it `ready`. Attended, the pipeline asks for
your approval of the tasks and your merge decision. A *run* is one agent run with a fresh context. A *step* is where a workflow is, as its
`status` says: the pipeline goes `researching`, `planning`, … `done`.

## Layout

`src/` is laid out as a Temporal project. The folder says what may happen in a file:

```
src/
├── config.ts        the task queue, the model per role, the branch names, the limits of the runs
├── worker.ts        the worker: polls the task queue, runs the workflows and the activities
├── workflows/       deterministic: the order of the steps, no I/O, no Node modules
│   ├── pipeline.ts  ralph.ts  plan.ts  design.ts
│   ├── phase.ts     runPhase: an agent does the work, a judge checks it. Ralph is one phase.
│   ├── prompts.ts   what each agent gets: the skill to use, and the rules for running unattended
│   ├── signals.ts   how you talk to a running workflow: the queries and signals the CLI and the page send
│   ├── map.ts       the pipeline as flows watch draws it: STAGES and BOXES, with each box's command
│   └── support/     what the workflows share: the activities' timeouts and retries, costs, verdicts, failures
├── activities/      I/O, run by the worker: agent runs, git, the backlog, the checks
│   └── checks.ts    the plain-code rules before a judge: the tests, the research and the design rules
├── lib/             plain Node code anyone may use: git (rebase), the backlog, the worker's version
├── cli/             the `flows` command, the Temporal client: one file per command, index.ts its usage
├── web/             `flows watch`: server.ts serves it, actions.ts does what you decide, collect.ts,
│   │                view-model.ts and state.ts turn Temporal and backlog/ into what it shows
│   └── public/      the page: page.html, page.css, page.js, no build step
└── types/           the types of the agent run and the pipeline
```

What the labs are about, start in `src/workflows/`: `pipeline.ts`, `ralph.ts`, `phase.ts`, `prompts.ts`. In a phase,
plain code checks first, then the judge agent: a run without a commit, or with uncommitted changes, is rejected,
and one that changes `.agents/`, `.harness/sandbox`, the harness's code (`HARNESS_CODE` in `src/config.ts`) or
`Taskfile.yml` is thrown away. The agents work in worktrees, the sandbox profile comes from your checkout.

`test/`: the workflows with fake activities, the activities on real git repositories, and `flows watch`.

## Dev container

The dev container installs the Temporal CLI and this project, with `temporal` and `flows` on the `PATH`,
see `.devcontainer/install-temporal.sh`. `task flows:start` starts Temporal and the worker in the
background, `task flows:stop` stops them, see `.devcontainer/flows-services.sh`. The worker restarts by itself when this code changes, for example when you switch labs. It waits until no
workflow runs anymore: a running workflow replays its history on the worker's code, and on code that does
other steps, the replay fails and the workflow is stuck. `flows watch` shows such a workflow as stuck,
`flows cleanup` ends it. `task lab/...` runs `flows cleanup --forget --discard` before it switches: it stops the
workflows of the lab you leave, forgets them and deletes their `agent/*` branches, merged or not, so the next lab starts with an empty `flows watch` and no leftovers.

## Run it

Lab 8 walks through it in the lab container. In short:

```bash
task flows:start                 # Temporal and the worker, in the background
task flows:watch                 # terminal 1: flows watch on http://localhost:8234, what runs, and what waits for you
flows start "<feature request>"  # terminal 2
```

`flows watch` serves a page on http://localhost:8234 (in GitHub Codespaces, the Ports tab has it): the pipeline as a
map, as in the Lab 13 diagram, with the stages, the step each box is at, where you decide, where a checkpoint sends
its handoff back and what each stage leaves; the loops and the worker's output below it. Blue is what runs, purple is what waits for you: a judge's question,
the specification and the plan approval, the merge decision. You answer or decide right there, as `flows answer`,
`flows start`, `flows approve`, `flows revise` and `flows merge` do. `flows status` shows the same in the terminal.
`flows logs` shows the worker's output, the agents' output included (in the dev container, where the worker runs in the background). The Temporal UI is on http://localhost:8233.

Instead of the page, an agent in chat can steer it: `/flows` loads the skill `.agents/skills/flows`, which runs
`flows wait` (returns once something needs you), `flows approve plan <task> ...`, `flows merge --yes|--no`,
`flows merge-branch <task>` and `flows discard <task>`, and asks you each decision in chat.

Outside the dev container, start Temporal and the worker yourself:
`temporal server start-dev --db-filename ~/temporal.db` and `flows worker`, each in its own terminal.

`TEMPORAL_ADDRESS` (default `localhost:7233`) and `TEMPORAL_UI` (default `http://localhost:8233`)
point the CLI and the worker somewhere else. `AGENT=copilot` uses GitHub Copilot CLI, and the Agent toggle on the page of `flows watch` switches it for what you start next.

## Develop

```bash
npm run typecheck
npm test   # downloads a local Temporal test server on the first run
```
