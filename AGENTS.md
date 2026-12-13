# Repository Routing Guide

This file is a **short operating router** for agents in this repo.
Detailed policy and playbooks live under `docs/`.

## Trunk-based development

Start each slice from current `main`. Keep branches and reviews short. Split
larger work into independently testable slices and merge each as soon as its
required checks and reviews pass. Aim to integrate daily during active work.
Open review early, and take ready slices out of draft promptly. When a check or
review blocks a merge, resolve it or record the specific blocker in Beads.

Use the Strategy pattern when behavior needs interchangeable implementations.
Keep callers on one contract, select the implementation at the wiring boundary,
and omit the abstraction when there is only one straightforward behavior.
When incomplete behavior needs to land early, put it behind a temporary feature
flag that defaults to the existing behavior. Verify both paths, record the flag
owner and removal condition in Beads, and remove the flag and retired strategy
once rollout is complete.

## Wiggum Loop Operating Model

Run work as a tight, evidence-driven loop:

1. Select one bounded task.
2. Define acceptance evidence.
3. Record the loop contract in `bd` (hypothesis, acceptance command/artifact, owner).
4. Execute one loop.
5. Observe the failure mode.
6. Encode the fix into repo memory/harness.
7. Re-run the loop.

### Loop Completion Criteria

A loop is complete only when **both** are true:

- It delivers **user-visible value** OR a **loop-value artifact** (test, harness, guardrail, doc update, or automation).
- It records **evidence**: artifact path and/or command output proving success.
- It leaves **durable repo memory**: updated test, harness, doc, script, or `notes/agents/` entry that another agent can follow without terminal history.
- It verifies required quality gates in `docs/quality/evaluator-matrix.md` and `docs/quality/definition-of-done.md` before closure.

### Small-Step Success

If a loop satisfies the stated bead objective in the letter and clearly advances the spirit of the goal, treat that as success even when the step is small. This includes bounded characterization work, proof that a branch or condition is reachable, or a partial extraction that cleanly isolates the next follow-up. Do not require the whole surrounding problem to be solved in one loop if the current slice has moved the work unambiguously forward and the remaining work is documented as a follow-up bead or note.

### Stale Preconditions

If a bead depends on a precondition that no longer exists in the current repo state, and the agent can verify that the requested slice is stale rather than merely hard, close the bead instead of forcing a speculative rewrite. Record the stale condition in a comment or note, and create a new bead only if the follow-up work is genuinely distinct and actionable in the current state.

### Single Loop First

Default to **one-agent / one-task / one-loop** execution.
Only split into multi-agent choreography after failure evidence shows a single loop is insufficient.

### Repo Memory Rule

If an agent cannot see it in repo docs, tests, scripts, or harnesses, it does not exist operationally.
Encode important behavior in the repository before claiming completion.
For every new toy folder under `docs/toys/`, start by copying all files from `docs/toys/_template/` and fill them before considering the loop complete.

## Where to look first

Start here before broad changes:

- `docs/repo-map.md`
- `docs/loop/manifesto.md`
- `docs/loop/wiggum-playbook.md`
- [Autonomous releases and risk learning](docs/loop/autonomous-release-risk-loops.md) (design proposal)
- `docs/loop/agent-invocation.md`
- `docs/loop/two-agent-model.md`
- `docs/quality/evaluator-matrix.md`
- `docs/failure-modes/`
- `docs/toys/`
- `docs/toys/README.md` (new toy creation flow and required templates)
- `docs/toys/_template/` (mandatory base files for every new toy)

## Invocation Entry Points

Treat the following user requests as canonical loop entry points:

- `Take bead <id>`
  - Load `docs/loop/agent-invocation.md`, inspect the bead, and translate it into one bounded Wiggum loop before editing.
- `Pop a bead`
  - Select one ready/open bead, claim it if needed, load `docs/loop/agent-invocation.md`, and run exactly one bounded Wiggum loop.
- `Take any bead`
  - Same as `Pop a bead`; prefer the highest-priority ready bead with the clearest local acceptance evidence.

Do not ask the user to restate hypothesis, acceptance, or stop conditions if the bead and repo docs are sufficient to derive them.
If they are not sufficient, tighten the bead first by adding the missing loop contract in `bd` before making code changes.
In two-agent mode, SNC should also add a `Runner suitability` comment before sending a bead to Ralph unless the bead is trivially bounded.

## Two-Agent Mode

When operating with a foreground orchestrator agent and a background runner agent:

- `super-nintendo-chalmers` is the orchestrator.
  - Talks to the user.
  - Creates, splits, prioritizes, and clarifies beads.
  - Owns planning by default.
  - Reviews runner comments and decides whether to tighten an existing bead, create follow-up beads, or redirect the runner.
- `ralph` is the runner.
  - Pulls one ready bead at a time.
  - Runs one bounded Wiggum loop per bead.
  - Defaults to implementation, not planning.
  - Only takes planning-adjacent spike research when SNC explicitly frames it as bounded evidence gathering.
  - Leaves `bd` comments with loop contract, evidence, blockers, and next recommended action when it cannot finish.

Load `docs/loop/two-agent-model.md` before using this mode.
Treat `AGENTS.md` as the router and `docs/loop/two-agent-model.md` as the canonical home for detailed SNC / Ralph operating rules.

## Non-Negotiable Workflow Constraints

## 1) Issue tracking (`bd`) is required

- This repo tracks work in **bd (beads)**.
- Run `bd prime` for full workflow context.
- Use daemon mode first; retry with `--no-daemon` only if daemon/lock issues occur.
- Core commands:
  - `bd ready --sort priority`
  - `bd ready --sort priority --unassigned`
  - `bd update <id> --claim`
  - `bd update <id> --status=in_progress`
  - `bd comments add <id> "...evidence..."`
  - `bd close <id>`
  - `bd sync`
- If quality warnings appear (tests/lint/coverage/etc.) and no bead exists, create one.
- At loop start, record the hypothesis and named acceptance evidence in the owning bead.
- After each evaluator run, add/update bead comments with exact commands, pass/fail state, and artifact paths.
- If a loop fails twice without a tighter hypothesis or better evaluator, stop broad implementation and convert the blocker into a bead/doc/harness follow-up.

### Bead Creation Hygiene

- Before creating a new bead, search `bd list`, `bd ready`, and `bd show` for an existing open bead that already owns the same task intent.
- Prefer one canonical open bead per real task; do not create a second bead just because the title wording is slightly different.
- If a duplicate bead is created by mistake, close it immediately and keep the cleaner canonical bead.
- If a task is only a follow-up or a narrower slice of an existing bead, record that relationship in the existing bead before creating anything new.

For full triage/autoloop details: `bd prime` and docs linked above.

## 2) Test-before-close is required

- Run `npm run check` before closing any bead.
- `npm run check` is the fast local check: static gates plus change-selected Jest tests without coverage instrumentation. A pass proves only those local checks passed.
- GitHub Actions runs `npm run check:full` for pull requests and main updates. It is the authoritative full-suite, coverage-threshold, and E2E result. Record that workflow result separately; never describe a local pass as full coverage evidence.
- Continue implementation after the fast local check while the asynchronous full workflow runs. Do not close the overarching quality task or report full validation complete until its `check:full` workflow succeeds.
- Aggregate checks print a progress heartbeat every three seconds by default. `DADETO_CHECK_PROGRESS_INTERVAL_MS` tunes the interval; local all-unit fallbacks run in serial process shards of 200 files by default, configurable with `DADETO_CHECK_IMPACT_SHARD_SIZE`.
- Record the exact command + outcome in bead comments as closure evidence.
- Keep branch coverage expectations at 100%; create/fix beads for gaps.

See:

- `docs/quality/evaluator-matrix.md`
- `docs/failure-modes/`

## 3) Landing-the-plane is required (session is not done until pushed)

When code/docs change, complete this flow:

```bash
git pull --rebase
bd sync
git push
git status   # must show up to date with origin
```

Rules:

- Never end with unpushed local commits.
- Never hand off with “ready to push”; you must push.
- If push fails, resolve and retry until success.

Use canonical procedures in:

- `docs/loop/manifesto.md`
- `docs/loop/wiggum-playbook.md`
- `docs/failure-modes/`

## Build / Test / Dev command quick list

- `npm install`
- `npm run build`
- `npm run check`
- `npm run check:full` (authoritative local equivalent of the GitHub Actions full gate)
- `npm run test:impact` (test-only changed-test execution; no coverage)
- `npm run lint`
- `npm run start`

If a command reports a missing executable, package, or `node_modules` dependency,
run `npm install` in the worktree and rerun the command before treating the
failure as a code or configuration regression.

The unit coverage runner uses bounded serial shards by default. Set
`DADETO_COVERAGE_SHARD_SIZE` to tune the maximum number of test files per
coverage process; lower values reduce peak memory and increase runtime.
Set `DADETO_COVERAGE_WORKER_HEAP_MB` to override the per-process V8 heap cap
(default 1024 MB) when running on a host with different memory limits.

Prefer repo docs for command intent and troubleshooting over duplicating long instructions here.

## Coding and review expectations

- Follow project conventions in `CLAUDE.md` (style, naming, defensive coding).
- Keep changes bounded; extract helpers to manage complexity.
- Exploratory shared-module convention: prefer one primary shared module per directory, named after the directory, as the default home for new cross-file helpers.
- Treat that convention as guidance, not a hard law; if the directory-named shared module becomes incoherent, prefer exploring a directory split or a narrower concept file instead of flattening unrelated helpers into one module.
- Avoid `eslint-disable` comments unless explicitly approved.
- PRs must include **Summary** and **Testing** sections with executed commands.

## E2E policy (important)

- Playwright E2E is cloud-executed (Cloud Run Jobs), not local-first.
- For local validation, use Jest/unit workflows unless explicitly instructed otherwise.
- Commit e2e changes normally; CI workflow executes them in GCP.

See related docs under `docs/` and workflow files under `.github/workflows/`.

## Agent retrospective requirement

After completing meaningful work, add a concise note under `notes/agents/` covering:

- unexpected hurdle,
- diagnosis path,
- chosen fix,
- next-time guidance or open questions.

For a meaningful completed toy or feature, also append one evidence-backed v1
reuse record to `notes/agents/reuse-events.jsonl`, following
`docs/loop/agent-reuse-notes.md`. Empty lists and an unknown reuse estimate are
valid; never infer reuse or invent rejected attempts or percentages. This is
not a per-commit requirement.

## Notion inbox routing

- The canonical Notion inbox list lives in `tracking/notion-codex.local.json` under `notion.inboxPageIds`.
- When you need the active inbox list, inspect `src/core/local/notion-codex/config.js` for the default shape and `tracking/notion-codex.local.json` for the local overrides.
- Use the `notion-codex` scripts and tests as the operational entry point before adding new helper code.

## Commit hygiene

- Stage all changes together (`git add -A`) before commit.
- Do not leave modified files unstaged/uncommitted.
- Use concise commit messages that state intent.

---

If any instruction here conflicts with system/developer/user directives, follow that higher-priority instruction and document the deviation in your evidence.

## GitHub push authentication

- Discover which GitHub authentication methods are configured on the current host for this repository. Check the remote protocol and available GitHub CLI login (`gh auth status`), Git credential helper, SSH identity, or local GitHub App setup. Use an available authorized method that supports the intended operation.
- On the Vaerith GCP VM, see `notes/agents/github-app.md` for the machine-specific App setup. Other hosts need no particular key path.
- Never print, paste, commit, or persist private keys or temporary access tokens.

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:7510c1e2 -->

## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

### New worktree setup

The embedded Dolt database is local and ignored by Git, so a newly created Git worktree has the Beads configuration and JSONL export but not the local database. Before using `bd` in a new worktree, initialize it from the export:

```bash
cd /path/to/new/worktree
bd init --reinit-local --from-jsonl --non-interactive
bd prime
bd status
```

If initialization reports a permissions warning, run `chmod 700 .beads` in that worktree and retry. Do not copy `.beads/embeddeddolt` between worktrees; each worktree needs its own local database. If the tracked JSONL export is unavailable, stop and ask the orchestrator before reinitializing from another source.

## Session Completion

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**

- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds
<!-- END BEADS INTEGRATION -->
