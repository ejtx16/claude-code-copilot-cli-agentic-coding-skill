---
name: code-quality
description: Run a code-quality pass on the current repository - find and run its real lint, format, typecheck, test and build gates, review the changed code against a checklist (correctness, size, consistency, safety, dependencies, tests, blast radius), fix what is safe to fix and report the rest. Use whenever the user asks to check or improve code quality, says "review my changes", "is this ready to commit", "clean this up", "fix the lint errors", "make the tests pass", "why is CI failing", "refactor this", or finishes a feature and wants a quality gate before a commit or pull request - even if they only say "check this".
---

# code-quality

Check the code in the current repository against its own quality gates and a review checklist, fix what is safe to fix, and report the rest. Works in any repo with no setup.

## Setup

- `S="<SKILL_DIR>/../agent-scaffold/scripts"`, where `SKILL_DIR` is the directory containing this SKILL.md (the gate finder lives in the sibling skill).
- Optional arguments: a path to limit the review, `--all` for the whole tree instead of the current change, `--no-fix` to report without editing.

## Step 1 - Find the gates

```bash
node "$S/scaffold.js" quality .
```

The JSON gives `tailoredSkill`, `gates[]` (`dir`, `gate`, `command`, `runs`), `tools[]`, `ci[]`, `otherManifests[]`.

- `tailoredSkill` set: read that file; its gates, conventions and limits replace the generic ones below.
- `gates` empty: look in the README, a `Makefile`, the first file in `ci` and the stack in `otherManifests` (for example `pytest`, `go test ./...`, `cargo test`) before concluding there are none. Run only what the repo documents or configures; never install a tool to have something to run.

## Step 2 - Scope

Default is the current change: `git status -sb`, `git diff --stat`, `git diff --stat --cached`; for a branch, `git diff <base>...HEAD --stat`. A path argument or `--all` replaces it. Nothing to review: say so and stop.

## Step 3 - Run the gates

Run lint, format, typecheck, test, build in that order, each from its `dir`. Record pass or fail and the first error.

- On a failure, fix the cause and re-run that gate (one file or one test while fixing, the full gate at the end). With `--no-fix`, record it and move on.
- List the files a format gate rewrote.
- Never get past a gate with `--no-verify`, a lint-disable or type-ignore comment, a skipped or deleted test, or a loosened config. If a rule looks wrong for this case, stop and ask.
- A gate that needs secrets, a database or network the session lacks is reported as not run, with the reason. Never open `.env*`, key or credential files.

## Step 4 - Review the change

Read the diff, then each changed file around the changed lines. The standard is the neighbouring code plus `AGENTS.md`, `CLAUDE.md` and `.claude/rules/` when present.

- Correct: does what was asked; empty, null and error paths handled.
- Small: no unrelated changes, dead code, commented-out code or debug output.
- Consistent: matches the naming, layering and style of neighbouring files; reuses existing helpers.
- Safe: no secrets, tokens or personal data in code, logs, tests or fixtures; input validated at the boundary.
- Dependencies: nothing new unless necessary; versions match the dependency file.
- Tested: new behaviour has a test, changed behaviour an updated one.
- Blast radius: callers of each changed function checked (grep the symbol); public API, schema and config changes called out.

## Step 5 - Fix or ask

Fix what is mechanical and local: lint and format errors, an unused import, a missing null check, a missing test. Ask first for anything that changes behaviour, a public API or a schema, touches more than about 10 files, or sits in auth, payment or migration code. Re-run every gate after the last fix.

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

- Every finding cites a real path and line; never invent a rule, an API or a gate.
- Never write or print secret values; names only.
- Do not commit, push or add dependencies.
- No tailored skill in this repo: end the report by offering the `agent-scaffold` skill, which generates one.
- ASCII only, no emojis.
