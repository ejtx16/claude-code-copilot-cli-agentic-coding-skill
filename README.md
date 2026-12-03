# ai-kit

A plugin for AI coding assistants (Claude Code and GitHub Copilot) that carries two skills:

| Skill | What it does |
| --- | --- |
| `agent-scaffold` | Point it at any repo and it sets up everything the AI needs to work there safely: project docs for the AI to read, a safety guard, and a couple of helpers |
| `code-quality` | Runs the repo's own lint, format, typecheck, test and build commands, reviews the changes against a checklist, fixes what is safe to fix and reports the rest. Works in any repo with no setup |

**Not a developer?** [Read the plain-English overview](https://claude.ai/code/artifact/40264c5b-bd89-4685-bc5c-1903c4e1b815) - what this sets up and what it stops the AI from doing, no jargon.

**New to this?** A quick glossary:
- **Plugin** - a package you install once that adds new abilities to your AI tool.
- **Skill** - a task the AI can run, written as instructions it follows step by step.
- **Hook** - a script that runs automatically before/after the AI does something, so you can block or log risky actions.
- **Sub-agent** - a specialized assistant for one job (here, fixing git conflicts) that the main AI can call in.
- **CLAUDE.md/AGENTS.md/instructions** - plain-English project docs the AI reads before it touches your code: your stack, conventions and rules. `AGENTS.md` is the shared one; `CLAUDE.md` and `.github/copilot-instructions.md` are thin tool-specific wrappers around it (see below).

## What agent-scaffold creates

| It creates... | So that... |
| --- | --- |
| `AGENTS.md`, `CLAUDE.md`, Copilot instructions | The AI knows your tech stack, coding style, and business rules |
| A safety hook | Risky commands get blocked or need your OK first (see below) |
| Frontend/backend skill guides | The AI follows your existing code patterns instead of guessing |
| A code-quality skill tailored to the repo | The AI runs your real lint, format, test and build commands and checks its own changes against a review checklist before it calls work done. Inside that repo the general `code-quality` skill defers to it |
| A `git-reconciler` sub-agent | You can say "fix these merge conflicts" and it handles it safely |

It never overwrites your files. If something already exists, the new version is saved next to it as `name.generated.ext` so you can merge by hand.

## AGENTS.md and CLAUDE.md

These are the docs the AI loads before it works in your repo. One shared file, plus a thin wrapper per tool.

### AGENTS.md - the canonical file

Lives in your repo root and is tool-neutral: Claude Code, Copilot CLI, or anything else that reads it gets the same brief. The scaffold fills it in from what it detects in your repo (project name and kind, git remotes, package registry) and leaves `<!-- agent-scaffold: ... -->` comments where you should add the parts only you know.

Sections it ships with:

| Section | Holds |
| --- | --- |
| Project | 3-5 lines: what the system is, who uses it, the stack, sibling repos |
| General Principles | Style and workflow rules - keep solutions small, review files before refactors, ask before big changes |
| Code Quality | Data structures, least privilege, no needless dependencies, pin versions from your dependency file |
| Version Control | Atomic commits, clear messages, no auto-push, repo allowlist |
| AI Restrictions | No customer personal data, no credentials, verify packages against your registry |
| Always-apply standards | Imports `.claude/rules/tech-stack.md` and `requirements.md` so they load every session |
| Scoped guidance | Files the AI should read only when relevant, like `design-notes.md` before UI work |
| Hooks / Skills / Sub-agents | Inventory of what is installed, so the AI knows what it can call |

### CLAUDE.md - the Claude Code entry point

Claude Code auto-loads `CLAUDE.md` at the start of every session. Ours is deliberately short: `@AGENTS.md` pulls in the shared brief, then a few Claude-only notes - where permission rules live (`.claude/settings.json`), where hook scripts live (`.claude/hooks/`), that rules auto-load from `.claude/rules/`, and where skills and sub-agents live (`.claude/skills/`, `.claude/agents/`).

### .github/copilot-instructions.md - the Copilot CLI entry point

Same pattern: `@AGENTS.md` plus Copilot-only notes - hook config at `.github/hooks/agent-guard.json`, the `--deny-tool` flags for hard enforcement, path-scoped instructions in `.github/instructions/`, and custom agents in `.github/agents/`.

### Which one do I edit?

Put anything both tools should know in **AGENTS.md**. Touch `CLAUDE.md` or `copilot-instructions.md` only for tool-specific plumbing. `.github/instructions/` is generated from `.claude/rules/` - edit the rule file, then re-run the mirror step, or your change gets overwritten.


## Install

You need Node.js 18+ and git. Nothing else to install.

**Claude Code**, one command in your terminal:

```bash
claude plugin install ai-kit --marketplace ejtx16/claude-code-copilot-cli-agentic-coding-skill
```

Or inside a Claude Code session:

```
/plugin marketplace add ejtx16/claude-code-copilot-cli-agentic-coding-skill
/plugin install ai-kit@ai-kit
```

**Copilot CLI:**

```bash
copilot plugin marketplace add ejtx16/claude-code-copilot-cli-agentic-coding-skill
copilot plugin install ai-kit@ai-kit
copilot plugin list
```

**Get updates later:** `claude plugin marketplace update ai-kit` or `copilot plugin update ai-kit`.

**Working on the plugin itself?** Clone the repo and load it from the folder without installing: `claude --plugin-dir .` or `copilot --plugin-dir .`. You can also add the folder as a marketplace (`/plugin marketplace add /path/to/ai-kit`); a marketplace added from a folder is loaded live, so a `git pull` in that folder is picked up the next time you start `copilot`. The older `copilot plugin install /path/to/ai-kit` still works, but Copilot CLI now warns that installs straight from a path or repo are deprecated.

**VS Code and the GitHub Copilot app**: add this repo as a plugin marketplace under **Customize**, then install `ai-kit` from it. The package follows the Agent Plugins 1.0 layout (`plugin.json`, `skills/`, `com.github.copilot/`, `.github/plugin/marketplace.json`).

No dependencies to install — it's plain Node.js. Works on Windows, macOS and Linux with Node 18+ and git.

## Use

New to this? Each skill has a beginner guide with every way to start it: [agent-scaffold](skills/agent-scaffold/README.md) and [code-quality](skills/code-quality/README.md).

Go to the repo you want to set up, then in Claude Code:

```
/ai-kit:agent-scaffold both
```

(`both` covers Claude and Copilot; use `claude` or `copilot` for just one. Add `--dry-run` to preview first, `--force` to overwrite existing files.)

In Copilot CLI, just ask: *"scaffold the agent config for this repo."*

To check your work before a commit, in any repo, in Claude Code:

```
/ai-kit:code-quality
```

(Add `--no-fix` to get the report without edits, `--all` to cover the whole repo instead of the current changes, or a path to limit it.)

In Copilot CLI, just ask: *"run a code quality check on my changes."*

## What gets blocked

| It stops... | Because it's... |
| --- | --- |
| Reading/writing `.env` files, API keys, passwords, credentials | Secrets that should never touch source code or chat history |
| `git push --force`, `git reset --hard`, deleting git history | Hard to undo and risks losing teammates' work |
| Wiping folders (`rm -rf`), dropping databases | Destructive and irreversible |

Less severe actions (deleting a single file, `git clean`, removing a branch) just ask you to confirm first, instead of blocking outright.

This is a safety net, not a lock — it catches the common cases, not every possible trick.

## Good to know

- Copilot CLI can't show a reminder on every single message the way Claude Code can; instead it reminds itself once per session.
- Start `copilot` from your repo's root folder so its hook can find the right files.
- Changed the plugin itself? Run `node skills/agent-scaffold/scripts/verify.js --self` (guard rules, templates, and that the Claude Code and Copilot manifests still agree) and `claude plugin validate .`. Raise `version` in both `plugin.json` files and in `.github/plugin/marketplace.json` when you release, or people who installed it keep the old copy; the self-check fails when the three disagree.
