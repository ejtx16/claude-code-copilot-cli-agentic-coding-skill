---
name: code-quality
description: Run a code-quality pass on the current repository - find and run its real lint, format, typecheck, test and build gates, review the changed code against a checklist (correctness, size, consistency, safety, dependencies, tests, blast radius), fix what is safe to fix and report the rest. Use whenever the user asks to check or improve code quality, says "review my changes", "is this ready to commit", "clean this up", "fix the lint errors", "make the tests pass", "why is CI failing", "refactor this", or finishes a feature and wants a quality gate before a commit or pull request - even if they only say "check this".
---

# code-quality

Check the code in the current repository against its own quality gates and a review checklist, fix what is safe to fix, and report the rest. Works in any repo with no setup. A repo scaffolded with the `agent-scaffold` skill carries a tailored copy at `.claude/skills/code-quality/SKILL.md`; when it exists it wins over the generic steps here.

Works on Windows and macOS: the only script is `node <script>`; every gate is the repo's own command.

## Setup

- `SKILL_DIR` = the directory containing this SKILL.md (Claude Code prints it when the skill loads; inside the plugin it is `<plugin-root>/skills/code-quality`). In Copilot CLI the plugin root is under `~/.copilot/installed-plugins/`, or the marketplace directory itself when it was added from a local path. The gate finder lives in the sibling skill, so set `S="<SKILL_DIR>/../agent-scaffold/scripts"`.
- Arguments from the user, all optional: a path to limit the review, `--all` to review the whole tree instead of the current change, `--no-fix` to report without editing.
- Target repo = current working directory.

## Step 1 - Find the gates

```bash
node "$S/scaffold.js" quality .
```

Read the JSON: `tailoredSkill`, `gates[]` (`dir`, `gate`, `command`, `runs`), `tools[]` (`name`, `config`), `ci[]`, `otherManifests[]`, `packageManager`.

- `tailoredSkill` set: read that file and use its gates, conventions and limits for the steps below.
- `gates` empty: look for the commands before concluding there are none - the README, a `Makefile`, the first file in `ci`, and the stack in `otherManifests` (for example `pytest`, `ruff check .`, `go vet ./...`, `go test ./...`, `dotnet test`, `cargo clippy`, `cargo test`). Run only what the repo documents or configures; never install a linter or test runner to have something to run.

## Step 2 - Scope

The default scope is the current change: `git status -sb`, `git diff --stat`, `git diff --stat --cached`; for a branch or pull request, `git diff <base>...HEAD --stat`. A path argument or `--all` replaces it. Nothing to review: say so and stop.

## Step 3 - Run the gates

Run each gate in order (lint, format, typecheck, test, build) from the directory in `dir`. Record pass or fail and the first error of each.

- On a failure, read the first error, fix the cause, re-run that gate, then move on. With `--no-fix`, record it and move on.
- Use the narrow form while fixing (one file, one test) and the full gate at the end.
- A format gate that rewrites files changes the working tree; list the files it touched.
- Never get past a gate with `--no-verify`, a lint-disable comment, a type-ignore comment, a skipped or deleted test, or a loosened config. If a rule looks wrong for this case, stop and ask.
- A gate that needs secrets, a database or network the session does not have is reported as not run, with the reason. Never open `.env*`, key or credential files to make it pass.

## Step 4 - Review the change

Read the diff, then each changed file around the changed lines. The standard is the neighbouring code, plus `AGENTS.md`, `CLAUDE.md` and `.claude/rules/` when the repo has them. Check every line:

- Correct: does what was asked; empty, null and error paths handled; no obvious bug.
- Small: no unrelated changes; no dead code, commented-out code or debug output left behind.
- Consistent: matches the naming, layering and style of neighbouring files; reuses existing helpers instead of duplicating them.
- Safe: no secrets, tokens or personal data in code, logs, tests or fixtures; input validated at the boundary; least privilege kept.
- Dependencies: nothing new unless necessary; versions match the dependency file.
- Tested: new behaviour has a test, changed behaviour has an updated test.
- Blast radius: callers of each changed function checked (grep the symbol); public API, schema and config changes called out.

## Step 5 - Fix or ask

Fix what is mechanical and local: lint and format errors, an unused import, a missing null check, a missing test for new behaviour. Ask first for anything that changes behaviour, a public API or a schema, touches more than about 10 files, or sits in auth, payment or migration code. Re-run every gate after the last fix.

## Report

```
Scope: <change, branch range or path> (N files)
Gates:
- lint: pass | fail (first error) | not run (reason) | none
- format: ...
- typecheck: ...
- test: ...
- build: ...
Findings:
- path:line - blocker | should fix | nit - what is wrong and why
Fixed: <what you changed>
Needs your call: <what you left and the question>
Next: <commit, open a pull request, or nothing>
```

## Rules

- Every finding cites a real path and line; never invent a rule, an API or a gate the repo does not have.
- Never write or print secret values; names only.
- Do not commit, push or add dependencies.
- No tailored skill in this repo: end the report by offering the `agent-scaffold` skill, which generates one with this repo's commands and conventions.
- ASCII only, no emojis.
