# mifkata.com

Personal blog at mifkata.com: long-form posts (`src/content/blog/`) and short notes (`src/content/notes/`) written in MDX, built as a static site.

Maintained with the `agentsmd-writer` skill and audited by `agentsmd-auditor`: change this file only through them. Sections owned by other skills and marked blocks are theirs.

## Stack

- Astro with MDX, React islands and Tailwind CSS
- Storybook for components, Vitest for tests, ESLint and Prettier for linting
- pnpm
- Cloudflare Pages hosting, provisioned with Terraform (`terraform/`)

## Skills

- `frontend-astro-builder` owns § Stack; `beads` owns the `beads:skill` block; `skill-author` owns the `skill-author:local` block.

## Commands

- Build: `pnpm build`; test: `pnpm test:run`; typecheck: `pnpm typecheck`
- Lint/format: `pnpm lint`, `pnpm format`; fix `pnpm lint:fix`, `pnpm format:fix`

## Authority

- Never without the user: commit, push, history rewrite (rebase, reset, force push), deleting files or branches, deploy (`terraform apply`).
- Ambiguity or more than one viable path → ask the user; never decide silently.

## Subagents

- Every subagent spawn, any skill or runner, follows this section; skills read the model per role and grade here.
- Pick: `node .agents/skills/agentsmd-auditor/scripts/models.mjs pick --mode prefer --role <role> --grade <grade> <the grade's model in its Workers or Reviewers line>` → its `top`; `top` null (excluded, `below` or `poor`) → reported to the user; a model the runner cannot spawn → its session model.
- Record each run: `node .agents/skills/agentsmd-auditor/scripts/models.mjs record <provider/model> <role> <grade> success|failure|escalated` (failure: error, timeout, refusal, or work sent back; escalated: handed to the next grade); `below: true` in its output → `agentsmd-auditor` at once: its R10 hand-off to agent-foundry takes the model out of the template, then it is excluded here. Exit 1 (a git dir with no work tree reachable, or the file is not JSON): reported in the final reply, no retry, the file never edited by hand.
- Never pick a model `models.mjs stats` lists as excluded or `below` (under 60% after 8 runs; a model the registry keeps is never below).
- Pacing (subscription limits, shared with every Claude session): at most 4 subagents running at once, each start ≥5 s after the previous; "usage limit reached" or a rate-limit error → no new start, the running ones finish, the rest waits and is reported; an auth or session error → named to the user at once as needing a relogin, then the same session continues.
- Grade (`easy` | `moderate` | `hard` | `complex`): the bead's `grade`; none → the `band` of `node .agents/skills/agentsmd-auditor/scripts/rubric.mjs score grade <scores.json>` (scope, files, risk, contracts, migrations scored 0–5 against the `grade` rubric's anchors), recorded on the bead with its score. The grade sets model and effort below; a model followed by its own effort uses that one; grade effort never above `medium` except complex's `high`; a model's own effort up to `xhigh`; the escalation entry's effort as listed.
- Escalation: a failed easy or moderate run or review → one grade up, picked again; a failed hard or complex run or review → one retry on the `escalation` entry (its effort); a failure there → reported to the user.
- Workers: easy low `anthropic/claude-haiku-5-5` high; moderate medium `anthropic/claude-sonnet-5-5` high; hard medium `anthropic/claude-opus-5-5` medium; complex high `anthropic/claude-opus-5-5` high; escalation xhigh `anthropic/claude-opus-5-5`.
- Reviewers: easy low `anthropic/claude-haiku-5-5` high; moderate medium `anthropic/claude-sonnet-5-5` high; hard medium `anthropic/claude-opus-5-5` medium; complex high `anthropic/claude-opus-5-5` high; escalation xhigh `anthropic/claude-opus-5-5`.
- Design (`job: design`): medium `anthropic/claude-opus-5-5` only; no scored pick.

## Rules

- When asking the user for a judgement call, put the context in the request itself: what you found, the trade-offs, and what is at stake. Give every option a description that states as explicitly as possible what it will do, which files or state it touches, and what it leaves unchanged. Never offer bare labels.
- Update `.env.example` when adding ENV vars to code
- Commits: conventional (`feat: …`), terse, focused on the change; no author or co-author lines.
- Work on `main`; no feature branches or pull requests unless the user asks; push (when asked): `git pull --rebase`, `git push`, then `git status` up to date with origin.
- Untracked changes unrelated to the task → ignore.
- No TodoWrite, TaskCreate or MEMORY.md files; task tracking and project memory live in bd.
- Close on merge, not on coding done: a bead stays open until its code reaches `main`.
- A defect in an installed skill (its text contradicts a tool, a script fails, a case is missing) or a capability it lacks that a workaround covered (a raw shell command its script has no subcommand for) → `skill-fix-handoff` (files a GitHub issue on agent-foundry; its URL to the user at once and in the final reply), never a local edit of the installed copy under `.agents/skills/` or a runtime skill dir.
- Open skill handoffs: after a long chain of work and on request → `node .agents/skills/skill-fix-handoff/scripts/handoff.mjs check`; a fixed one → `skill-installer` reinstalls the skill and records the migration.

<!-- beads:skill -->
## Task tracking (Beads)

Work is tracked with Beads (`bd`). Load the `beads` skill before any `bd` command or task-tracking step and follow it; it holds the whole workflow. No markdown TODO lists; agent-local task tools only for the current turn.
<!-- /beads:skill -->

<!-- repo-manager -->
## Repo

- Toolchain versions live only in the root `mise.toml` `[tools]`; never another version file (no `.nvmrc`, `.python-version`, `.tool-versions`). A version change is a repo-wide change, never part of a feature's work.
- The app's `fix`, `check` and `fast` tasks live in the root `mise.toml`: `mise run fast` (static analysis, then only the affected tests), `mise run check` (the full tier: build, then every test), `mise run fix <files>`.
- Git hooks (`lefthook.yml`): pre-commit runs the app's `fix` on its staged files, pre-push its `check` (the full tier). Never `--no-verify`.
- Root files (`lefthook.yml`, `Makefile`, this section) are regenerated by the repo setup; hand edits are overwritten.

## Workflow

- Checks are the project's own commands (each deployable's `fast` and `check`, the hooks, CI); never relax, skip or silence a gate, a threshold or a mutation setting.
- Mutation runs only in CI (each `ci-checks.yml` `slow`), never locally per change; a failed CI mutation job → read the surviving mutants from its log and add tests that kill those on lines you wrote.
- A limit in a deployable's `AGENTS.md` § Thresholds changes only through a decision the user accepted, applied in its home in its own commit.
- Generated files are never edited by hand: Compose files come from each `dev-services.yml`, CI workflows from each `ci-checks.yml`; change the source in the same commit and regenerate.
- Code comments are minimal and technical; never a decision, question, rule or bead ID, a skill name, or design reasoning in code.
- `AGENTS.md` lines state rules and facts only; never a bead, decision or question ID; baseline item IDs (a bootstrapper's baseline keys) are facts: the decision stays on its bead or spec file.
<!-- /repo-manager -->

<!-- skill-author:local -->
## Local skills

- Local mode (no `skills/domains.json`): every `skills/<skill>/` is a local skill, symlinked into each runtime skill dir (`.claude/skills/`, `.agents/skills/`); never published.
- Change: `skill-author` → `skill-verify <skill>`, one cycle: its audit (`skill-auditor`) is the one audit, every finding fixed in the same run (recommended option unasked; one batched question only for a change to a skill's input, output or template shape, or a destructive one), verify findings fixed in that run too, never a new audit → fix → verify loop; verified → README (`readme-writer`), lint, commit of the skill and its records, never asked (standing approval); never pushed.
- Beads: one SKILL EPIC per local skill, titled `<skill>`, at most one open; it holds the skill's requests, findings and fixes.
- Defect in a local skill → fixed through `skill-author` with the skill's other known issues, then one `skill-verify`; beads only as resume log (blockers, majors, runner failures: one per skill per run; minors none), never a bead per finding; never a skill handoff.
<!-- /skill-author:local -->
