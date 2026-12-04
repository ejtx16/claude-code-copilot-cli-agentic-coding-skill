---
name: agent-scaffold
description: Scaffold the AI-agent bootstrap for a repository for Claude Code and GitHub Copilot CLI - AGENTS.md / CLAUDE.md / copilot-instructions.md, rule files, guard hooks (deny secrets and force-push, ask on deletes), frontend/backend and code-quality skills, and a git-reconciler sub-agent. Use whenever the user wants to set up, bootstrap or regenerate agent config, rules, hooks, permissions, skills or sub-agents for a project, says "scaffold agents", "set up claude or copilot for this repo", "generate CLAUDE.md or AGENTS.md", "add guard hooks", "protect .env from the agent", "how do I stop the agent reading secrets or force-pushing", "make the agent ask before deleting", "mirror rules to copilot" - even if they only mention one piece or only ask how.
---

# agent-scaffold

Generate the agent bootstrap for the repository in the current working directory, for Claude Code, Copilot CLI, or both. `scripts/scaffold.js` does the deterministic work; you analyse the code and complete the content files. Nothing is overwritten: an existing target gets a `<name>.generated.<ext>` sibling unless the user passed `--force`.

## Setup

- `S="<SKILL_DIR>/scripts"`, where `SKILL_DIR` is the directory containing this SKILL.md. Every command is `node <script>`, the same on Windows and macOS.
- Arguments: `claude | copilot | both` (default `both`), `--force`, `--dry-run`. Pass them to every script call. `--fast` is for you, not the scripts: see "Fast path".
- `--with caveman` (only when the user asks for it): pass it to the `hooks` call. It declares the caveman plugin in `.claude/settings.json` and `.github/copilot/settings.json`; nothing is installed. In the report, say each person is offered the plugin when they next start the tool in this repo, and that it makes the AI answer in a terse style.
- Target = the current working directory. `.claude/` and `.github/` are written into that folder, even when it sits inside a bigger git repository (`outerRepo` in detect is then set). In that case tell the user: start the tool from this folder, and GitHub.com features (Copilot code review, cloud agent) only read a `.github/` at the repository root.
- File formats are in `references/claude-code-formats.md` and `references/copilot-cli-formats.md`. Read them only when you need to reason about a generated file; do not re-derive formats from memory.

## Questions only

If the user asks how to keep the agent away from secrets, force-push or deletes, or says "chat only" / "no files yet": read `references/guard-rules.md`, answer from it instead of generic advice, write nothing, then offer to run the scaffold (`--dry-run` first).

## Step 1 - Detect

```bash
node "$S/scaffold.js" detect . --tools both
```

The JSON gives `projectName`, `kind` (frontend | backend | fullstack | unknown), `skillModes` (per layer: `mirror`, `starter` or null), `layerSignals` (why each layer was detected: dependencies, manifests, source files, folder names), `packages[]`, `repoAllowlist`, `registryHost`, `defaultBranch`, `testCommand`, `quality` (`gates[]`, `tools[]`, `ci[]`), `envVarNames`, `docs[]`, `layers` (sample files per layer) and `targets[]` (`path`, `exists`, `writeTo`). Always write a file to its `writeTo` path; it already applies the no-overwrite rule.

- `--dry-run`: print the `targets` table (path, exists, writeTo) and stop.
- Layer skills follow the folder: frontend, backend or both, as `skillModes` says. Everything else (hooks, sub-agent, `AGENTS.md`, `CLAUDE.md`, rules, instructions) is the same for every folder.
- `skillModes.ask` is true (no frontend or backend signal found): ask once which layers the project has (frontend, backend, both, none). Otherwise do not ask; if the user names the layers themselves, their word wins over detection.

## Fast path

Use it when the user passed `--fast`, or when `skillModes.newProject` is true (no code to analyse yet). One call does everything the script can do, then skip to Step 7:

```bash
node "$S/scaffold.js" init . --tools both
```

It installs the hooks and sub-agent, copies the starters (add `--layers` when the user picked one) and writes every content file as a filled draft. Drafts keep their `<!-- agent-scaffold: ... -->` comments. In the report, say the rule files and skills are drafts and that running the scaffold again without `--fast` completes them.

A target marked `draft: true` in `targets` is one of those drafts: complete it in place at its `writeTo` path.

## Step 2 - Hooks and sub-agent

```bash
node "$S/scaffold.js" hooks  . --tools both
node "$S/scaffold.js" agents . --tools both
```

`hooks` installs the three guard scripts in `.claude/hooks/`, merges the deny/ask lists and hook wiring into `.claude/settings.json`, and writes `.github/hooks/agent-guard.json`. `agents` writes `git-reconciler` for each tool. Both print `{target, action, wroteTo}` lists; keep them for the report.

## Step 3 - Analyse

Follow `references/analysis-checklist.md` (about 28 file reads). Never open files the guard would deny (`.env*`, keys, credentials); take variable names from `.env.example` and `envVarNames`.

## Step 4 - Rule files

For each of `tech-stack.md.tpl`, `design-notes.md.tpl`, `requirements.md.tpl`:

```bash
node "$S/scaffold.js" fill tech-stack.md.tpl .
```

The output has the mechanical placeholders filled. Complete the rest from your analysis, delete every HTML comment, keep the caps stated in the template, and write to the `writeTo` path for `.claude/rules/<name>.md`.

Then, if Copilot is a target, generate `.github/instructions/*.instructions.md` from every rule file:

```bash
node "$S/scaffold.js" mirror .
```

## Step 5 - Skills

`code-quality` for every repo:

```bash
node "$S/scaffold.js" fill code-quality.SKILL.md.tpl .
```

Gates, tools and CI files arrive filled. Add the one-file variant and auto-fix command of each gate, the rules that matter from the lint, format and compiler configs, and the conventions and size limits you saw. Where the repo has none, write "none" or "not enforced".

Layer skills follow `skillModes`:

- `mirror` (the repo has code for that layer): fill `frontend-skills.SKILL.md.tpl` or `backend-skills.SKILL.md.tpl` the same way. Each recipe mirrors the existing structure: the real path convention, a snippet of at most 15 lines from an actual file, and the registration step.
- `starter` (no code yet): copy the bundled starter skill as is; do not edit it. Add `--layers frontend` or `--layers backend` when the user picked one.

```bash
node "$S/scaffold.js" starters .
```

Keep each skill you write under 200 lines, at the `writeTo` path for `.claude/skills/<name>/SKILL.md`. Copilot reads `.claude/skills`, so there is no second copy.

## Step 6 - Root files

```bash
node "$S/scaffold.js" fill AGENTS.md.tpl .
node "$S/scaffold.js" fill CLAUDE.md.tpl .
node "$S/scaffold.js" fill copilot-instructions.md.tpl .
```

- `AGENTS.md`: complete the Project section (3-5 lines: what the system is, who uses it, the stack, sibling repos). The rest is filled. If the allowlist is still `<REPO_ALLOWLIST>` (no GitHub remote), leave it and tell the user.
- `CLAUDE.md` (Claude target) and `.github/copilot-instructions.md` (Copilot target): write as produced.

## Step 7 - Verify and report

```bash
node "$S/verify.js" .
node "$S/scaffold.js" report .
```

`verify.js` tests the installed guard and the hook wiring and lists pending `.generated` files. Fix any failure before reporting. Then tell the user:

1. Every file in a table: path, action (written / generated / merged / unchanged), owner (claude / copilot / shared).
2. Pending merges: each `.generated` file and what to take from it (for `AGENTS.md` and `CLAUDE.md`: keep their content, add the rule imports, hooks, skills and sub-agents sections).
3. Placeholders left for them.
4. How to check the guard: the last section of `references/guard-rules.md`.

## Rules

- Never write secret values anywhere; names only.
- Every snippet comes from a real file in this repo with its source path; never invent an API, gate, rule or limit.
- Mark anything not backed by docs as "(inferred from code)"; list contradictions under Open questions.
- ASCII only, no emojis, 2-space indentation.
- Do not commit or push. Add nothing under `docs/` except the activity log directory the hook needs.
