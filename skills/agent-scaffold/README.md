# agent-scaffold

**In one sentence:** it prepares a project folder so your AI coding assistant (Claude Code or GitHub Copilot CLI) understands the project and can't do anything dangerous in it.

## What it does for you

- **Writes a "project brief" for the AI.** Files like `AGENTS.md` and `CLAUDE.md` tell the AI what your project is, what tools it uses and what rules to follow. The AI reads them every time it starts.
- **Adds a safety guard.** The AI is blocked from reading your passwords and secret files (like `.env`), from force-pushing over your teammates' work, and from wiping folders. It has to ask you before deleting a file.
- **Adds helpers.** A code-checking skill, a helper that fixes git merge conflicts, and frontend/backend guides:
  - It checks what the folder is for (frontend, backend or both) from its dependencies, files and folder names, and adds only the guides that fit. If it cannot tell, it asks you.
  - **Project already has code:** the guides copy how *your* code is organised, so the AI follows your existing structure.
  - **Brand-new project:** it adds two ready-made starter guides instead: `frontend-design` (from Anthropic) and `backend-design` (general best practices). Run the scaffold again once you have code and it switches to guides based on your own code.

It never deletes or replaces your files. If a file it wants to create already exists, it saves the new one next to it as `name.generated.ext`, so you can compare them.

## Before you start

1. Install Node.js 18 or newer and git.
2. Open a terminal (Command Prompt, PowerShell or Terminal on Mac) **inside the project folder** you want to set up.
3. Install the `ai-kittle` plugin for this project (see the main README; in Claude Code it is installed per project).
4. Start your AI tool: type `claude` or `copilot` and press Enter.

## How to start it

### Option 1: just ask (works in Claude Code and Copilot CLI)

Type any of these in plain English:

- "Set up Claude and Copilot for this repo."
- "Scaffold the agent config for this repo."
- "Generate CLAUDE.md and AGENTS.md."
- "Protect .env from the agent."
- "How do I stop the agent reading secrets or force-pushing?"
- "Make the agent ask before deleting files."

If you only ask *how*, it explains first and writes nothing until you say yes.

### Option 2: type the command (Claude Code only)

```
/ai-kittle:agent-scaffold both
```

You can change the last word:

| Type | Result |
| --- | --- |
| `both` | sets up Claude Code and Copilot CLI (this is the default) |
| `claude` | sets up Claude Code only |
| `copilot` | sets up Copilot CLI only |
| add `--dry-run` | only **shows** the list of files it would create; nothing is written |
| add `--fast` | sets up the safety guard and writes draft notes in a few seconds, without reading your code. Run it again without `--fast` later to have the AI complete the notes. A brand-new project uses this mode automatically |
| add `--with caveman` | also suggests the [caveman](https://github.com/JuliusBrussee/caveman) plugin for this project (it makes the AI answer in short, terse sentences). Nothing is installed for you: the AI tool offers it the next time someone opens the project |
| add `--force` | replaces existing files instead of saving `.generated` copies (use with care) |

**First time? Try a preview:** `/ai-kittle:agent-scaffold both --dry-run`

## When it's done

1. Close the AI tool and start it again in the same folder, so the safety guard switches on.
2. Test it: ask the AI *"read the .env file"*. It should refuse.
3. If it saved any `.generated` files, open them next to your originals and copy over the parts you want.

## Words you might not know

- **Repo / repository:** your project folder, tracked by git.
- **Hook / guard:** a small script that checks every action the AI tries, and blocks or asks about risky ones.
- **`.env` file:** a file that holds passwords and keys. The AI should never see it.
- **Force-push:** overwriting the shared copy of the code on GitHub. It can erase teammates' work.
