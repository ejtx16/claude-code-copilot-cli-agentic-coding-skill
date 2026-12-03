---
name: code-quality
description: How to keep code quality in {{PROJECT_NAME}} the way this codebase already does it - the lint, format, typecheck, test and build gates to run, naming and structure conventions, error handling and logging rules, size limits, the review checklist and when to refactor. Use this skill whenever code in this repo is about to be called done, reviewed, refactored or cleaned up, even if the user only says "review this", "clean this up", "is this ok to commit", "fix the lint errors", "make the tests pass", "refactor this file", or "why is CI failing".
---

# Code quality for {{PROJECT_NAME}}

<!-- agent-scaffold: fill every section from THIS repo (config files, real commands, conventions seen in real files).
     Never invent a gate, rule or limit the repo does not have; write "none" or "not enforced" instead.
     Keep under 200 lines. Delete every HTML comment. -->

## Read first

- `AGENTS.md` - General Principles and Code Quality rules that always apply.
- `.claude/rules/tech-stack.md` - versions and the full command list.
- `.claude/rules/design-notes.md` - code templates new code must match.

## Quality gates

Run these in order before calling work done, and fix a failure before moving to the next gate.

```bash
{{QUALITY_GATES}}
```

<!-- Add what detect could not see: gates of non-Node stacks (pytest, go vet, dotnet test), the single-file variant of each gate, and the auto-fix command. -->

| Gate | One file or one test | Auto-fix |
| --- | --- | --- |
| Lint | | |
| Format | | |
| Types | | |
| Tests | | |

Never get past a gate with `--no-verify`, a lint-disable comment, a type-ignore comment or a skipped test unless the user agreed; say so in the report when you do.

## Tooling

{{QUALITY_TOOLS}}

CI pipelines:

{{CI_FILES}}

<!-- From each config file: the rules that matter most here (quotes, semicolons, line length, strict flags, coverage threshold),
     what CI runs and in which order, and what the pre-commit hook does if there is one. -->

## Conventions

<!-- One line per topic, lifted from real files, with the source path where it helps. -->

| Topic | Rule in this repo | Example (path) |
| --- | --- | --- |
| File and folder naming | | |
| Function, class and variable naming | | |
| Imports and module boundaries | | |
| Error handling | | |
| Logging | | |
| Async style | | |
| Comments and docs | | |
| Tests (location, naming) | | |

## Size limits

<!-- Use the limits the lint config enforces (max-lines, complexity, max-params, max-depth). Without lint limits, write "not enforced" and give the size of the largest healthy file as a guide. -->

| What | Limit | Source |
| --- | --- | --- |
| File length | | |
| Function length | | |
| Parameters | | |
| Nesting depth | | |

## Review checklist

Check the diff (`git diff`) against every line before calling work done:

- Correct: does what was asked; empty, null and error paths handled; no obvious bug.
- Small: no unrelated changes; no dead code, commented-out code or debug output left behind.
- Consistent: matches the naming, layering and style of neighbouring files; reuses existing helpers instead of duplicating them.
- Safe: no secrets, tokens or personal data in code, logs, tests or fixtures; input validated at the boundary; least privilege kept.
- Dependencies: nothing new unless necessary; versions match the dependency file.
- Tested: new behaviour has a test, changed behaviour has an updated test, every gate above passes.
- Blast radius: callers of each changed function checked (grep the symbol); public API, schema and config changes called out to the user.

## Refactor rules

<!-- How this repo splits code: where shared helpers live, how a large file gets broken up, what must not move. -->

- Read the whole file and its callers before changing structure.
- Keep refactors separate from behaviour changes; one purpose per commit.
- Stop and ask before renaming a public API, moving files across layers, changing more than about 10 files, or touching auth, payment or migration code.

## When a gate fails

1. Read the first error, not the last; fix the cause, not the symptom.
2. Re-run only the failing gate (the one-file variant above), then the full set.
3. If a rule looks wrong for this case, say so and ask; never disable it silently.
