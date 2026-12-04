# Goal

Why the `ai-kittle` plugin exists, and what it should stay.

## Main purpose

Teach the basics of working with AI coding agents, using Claude Code and GitHub Copilot as the two examples:

| Basic | What a beginner should understand |
| --- | --- |
| `CLAUDE.md` and `AGENTS.md` | The project notes the AI reads before it touches the code |
| Rules / instructions | Smaller notes on one topic each (tech stack, design, requirements) |
| Hooks | Scripts that run before or after the AI acts, used here as a safety guard |
| Sub-agents | A helper for one job that the main AI calls in |
| Skills | A task written down as steps the AI follows |
| Plugins | The package that carries skills and sub-agents so a team can install them |

## Who it is for

- **Beginners.** A training ground: every basic above has a small, real, working example in this repository that can be opened, read and changed.
- **Teams in a company.** A starter template: clone it, put your own name on it with `node scripts/rebrand.js`, and build your team's own setup on top.

## What this means for the work

- Plain words first. Explain the idea before the detail.
- Small, readable examples beat many features.
- One working example of each basic is enough. Do not add a second way to do the same thing.
- Everything works the same for Claude Code and Copilot where the tools allow it, so the reader learns the idea and not one tool.
- No brand lock-in. A name, owner or repository appears only where `scripts/rebrand.js` can change it.
- Safe by default. The guard blocks secrets and destructive commands, so a beginner can try things without fear.

## What it is not

- Not a full framework that covers every feature of either tool.
- Not a replacement for the official documentation. It points there for depth.
- Not a security product. The guard is a safety net, not a lock.

## Done well looks like

- A person who has never used an AI coding tool can install the plugin, run it on a project and explain what each generated file is for.
- A team can rebrand it and share it from its own repository in under an hour.
