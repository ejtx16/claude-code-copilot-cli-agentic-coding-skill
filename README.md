# ai-kittle

A plugin for AI coding assistants (Claude Code and GitHub Copilot) that carries two skills:

| Skill | What it does |
| --- | --- |
| `agent-scaffold` | Point it at any repo and it sets up everything the AI needs to work there safely: project docs for the AI to read, a safety guard, and a couple of helpers. Frontend and backend guides copy your existing code structure; a brand-new project gets starter guides instead (`frontend-design` from Anthropic, `backend-design` for general best practices) |
| `code-quality` | Runs the repo's own lint, format, typecheck, test and build commands, reviews the changes against a checklist, fixes what is safe to fix and reports the rest. Works in any repo with no setup |

**Not a developer?** [Read the plain-English overview](https://claude.ai/code/artifact/40264c5b-bd89-4685-bc5c-1903c4e1b815) - what this sets up and what it stops the AI from doing, no jargon.

**New to this?** A quick glossary:
- **Plugin** - a package you install once that adds new abilities to your AI tool.
- **Skill** - a task the AI can run, written as instructions it follows step by step.
- **Hook** - a script that runs automatically before/after the AI does something, so you can block or log risky actions.
- **Sub-agent** - a specialized assistant for one job (here, fixing git conflicts) that the main AI can call in.
- **AGENTS.md / CLAUDE.md** - plain-English project notes the AI reads before it touches your code.
- **Instructions / rules** - smaller notes on one topic each (your tech stack, design patterns, business requirements). Claude Code reads them from `.claude/rules/`; Copilot reads the same content from `.github/instructions/`.

## Install (5 minutes)

Follow the steps in order. Copy each command, paste it into your terminal, press Enter.

> **Terminal?** On Windows open **PowerShell** (Start menu, type "PowerShell"). On Mac open **Terminal** (Spotlight, type "Terminal").

### Step 1 - Check you have Node.js and git

```bash
node -v
git --version
```

You should see a version number for each, and Node must be **18 or higher** (for example `v22.11.0`).

Got an error like "not recognized" or "command not found"? Install the missing one, then close and reopen the terminal:
- Node.js: <https://nodejs.org> (pick the **LTS** button)
- git: <https://git-scm.com/downloads>

### Step 2 - Install your AI tool (skip if you already have it)

Pick the one you use. You can use both.

| Tool | Install command | You also need |
| --- | --- | --- |
| Claude Code | `npm install -g @anthropic-ai/claude-code` | A Claude account (Pro, Max, Team or API) |
| GitHub Copilot CLI | `npm install -g @github/copilot` | A GitHub account with Copilot |

Then type `claude` or `copilot` and follow the sign-in steps on screen. Type `/exit` when done.

### Step 3 - Install the ai-kittle plugin

**For Claude Code**, install it for one project. Go into the project folder first, then run the install:

```bash
cd path/to/your-project
claude plugin install ai-kittle --marketplace ejtx16/claude-code-copilot-cli-agentic-coding-skill --scope project
```

- The plugin is switched on in this project only. Other folders on your computer are not affected.
- It saves the choice in `.claude/settings.json` inside the project. Commit that file so the project remembers the choice; each teammate runs the same command once on their own computer.
- Want it in every project instead? Run the same command without `--scope project`.

**For Copilot CLI**, two commands, one after the other:

```bash
copilot plugin marketplace add ejtx16/claude-code-copilot-cli-agentic-coding-skill
copilot plugin install ai-kittle@ai-kittle
```

Copilot CLI has no per-project install: the plugin is available in every folder for your user account.

### Step 4 - Check it worked

```bash
claude plugin list
copilot plugin list
```

Run the one for your tool, from inside your project folder. You should see **ai-kittle** in the list. For Claude Code it shows `Scope: project` and `enabled`; in any other folder it shows as disabled, which is expected.

### Step 5 - Try it

1. In the terminal, stay in (or go to) the project you installed it for: `cd path/to/your-project`
2. Start your tool: `claude` or `copilot`
3. Type: *"Set up Claude and Copilot for this repo, dry run first."*

It shows the files it would create without changing anything. Say "go ahead" when you are happy.

### Stuck?

| Problem | Fix |
| --- | --- |
| `claude` or `copilot` "is not recognized" / "command not found" | Close and reopen the terminal. Still failing? Redo Step 2. |
| `npm` "is not recognized" | Node.js is missing. Redo Step 1. |
| `Marketplace "ai-kittle" already registered` | Not a problem: that step was already done on this computer. Skip it and run `copilot plugin install ai-kittle@ai-kittle`, or the commands under "Updating later" if the plugin is already installed. |
| Claude Code shows ai-kittle as "disabled", or the `/ai-kittle:` commands are missing | You are outside the project you installed it for. `cd` into that project, or run the Step 3 command again inside the new project. |
| You installed it for every project before and now want one project only | `claude plugin uninstall ai-kittle@ai-kittle --scope user`, then run the Step 3 command inside the project. |
| Plugin not in the list | Run the Step 3 commands again and read the last message they print. |
| Permission error on Mac/Linux during `npm install -g` | Run the same command with `sudo` in front, or install Node with nvm: <https://github.com/nvm-sh/nvm> |
| It does not react to your request | Restart the tool inside your project folder, then use the command instead: `/ai-kittle:agent-scaffold both` (Claude Code). |

### Updating later

Claude Code (run inside the project):

```bash
claude plugin marketplace update ai-kittle
claude plugin update ai-kittle@ai-kittle --scope project
```

Copilot CLI:

```bash
copilot plugin marketplace update ai-kittle
copilot plugin update ai-kittle
```

## Use

More ways to start each skill, with all options: [agent-scaffold](skills/agent-scaffold/README.md) and [code-quality](skills/code-quality/README.md).

| You want to | In Claude Code type | In Copilot CLI just ask |
| --- | --- | --- |
| Set up a project for AI (preview first) | `/ai-kittle:agent-scaffold both --dry-run` | "Scaffold the agent config for this repo, dry run first." |
| Set it up for real | `/ai-kittle:agent-scaffold both` | "Scaffold the agent config for this repo." |
| Set it up in a few seconds (draft notes) | `/ai-kittle:agent-scaffold both --fast` | "Scaffold the agent config for this repo, fast mode." |
| Check your code before a commit | `/ai-kittle:code-quality` | "Run a code quality check on my changes." |

`--fast` sets up the safety guard and writes draft notes without reading your code. Run it again without `--fast` later and the AI completes the notes. A brand-new project uses this mode automatically.

## What gets blocked

| It stops... | Because it's... |
| --- | --- |
| Reading/writing `.env` files, API keys, passwords, credentials | Secrets that should never touch source code or chat history |
| `git push --force`, `git reset --hard`, deleting git history | Hard to undo and risks losing teammates' work |
| Wiping folders (`rm -rf`), dropping databases | Destructive and irreversible |

Less severe actions (deleting a single file, `git clean`, removing a branch) just ask you to confirm first, instead of blocking outright.

This is a safety net, not a lock: it catches the common cases, not every possible trick. Always start `claude` or `copilot` from your project's main folder so the guard can find its files.

## Rebrand it (white label)

Want the plugin under your own name, in your own repository? One command renames it everywhere (manifests, commands, README, licence holder):

```bash
node scripts/rebrand.js --name acme-kit --owner "Acme Corp" --repo acme/acme-kit --copyright "Acme Corp" --overview none
```

| Option | What it sets |
| --- | --- |
| `--name` | Plugin and marketplace name. Commands become `/acme-kit:agent-scaffold`; the install id becomes `acme-kit@acme-kit`. Lowercase letters, digits and hyphens only |
| `--owner` | Author / owner shown in the plugin manifests |
| `--repo` | Where people install from: `owner/repo` on GitHub, or a full git URL for another host |
| `--copyright` | Copyright holder in `LICENSE` |
| `--overview` | Link to your own plain-English overview page, or `none` to remove the link |
| `--dry-run` | Lists the files that would change, writes nothing |

Leave an option out to keep its current value. The current values are stored in `brand.json`, so you can run the command again later. Afterwards run `node skills/agent-scaffold/scripts/verify.js --self`, then commit and push to your repository.

## For plugin developers

- Load your local copy without installing: clone the repo, then `claude --plugin-dir .` or `copilot --plugin-dir .`.
- Or add the folder as a marketplace (`/plugin marketplace add /path/to/ai-kittle`). A folder marketplace is loaded live, so a `git pull` is picked up the next time you start the tool.
- VS Code and the GitHub Copilot app: add this repo as a plugin marketplace under **Customize**, then install `ai-kittle`. The package follows the Agent Plugins 1.0 layout (`plugin.json`, `skills/`, `com.github.copilot/`, `.github/plugin/marketplace.json`).
- How the plugin is packaged for each tool: [docs/plugin-packaging.md](docs/plugin-packaging.md).
- After changing the plugin run `node skills/agent-scaffold/scripts/verify.js --self` and `claude plugin validate .`. Raise `version` in both `plugin.json` files and in `.github/plugin/marketplace.json` when you release, or people who installed it keep the old copy; the self-check fails when the three disagree.
