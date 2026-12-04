# code-quality

**In one sentence:** it checks your code before you save it to git, fixes the easy problems and tells you about the rest.

## What it does for you

1. **Finds your project's own checks.** Most projects already have commands that look for mistakes: a *linter* (spots bugs and bad style), a *formatter* (fixes spacing and layout), *tests* (prove the code works) and a *build* (makes sure everything compiles). It finds and runs them.
2. **Reviews your changes** like a careful teammate: does the code do what was asked, is anything missing, did secrets or passwords slip in, are there tests?
3. **Fixes the simple things** like formatting, unused code or a missing check.
4. **Gives you a short report:** what passed, what it fixed, what you still need to decide.

It plays it safe: it never installs new tools, never skips or deletes a failing test, and asks you before changing how the app behaves or touching login, payment or database code.

## Before you start

1. Install the `ai-kittle` plugin (see the main README).
2. Open a terminal **inside your project folder**.
3. Start your AI tool: type `claude` or `copilot` and press Enter.

## How to start it

### Option 1: just ask (works in Claude Code and Copilot CLI)

Type any of these in plain English:

- "Check this."
- "Review my changes."
- "Is this ready to commit?"
- "Clean this up."
- "Fix the lint errors."
- "Make the tests pass."
- "Why is CI failing?"

### Option 2: type the command (Claude Code only)

```
/ai-kittle:code-quality
```

You can add one of these after it:

| Type | Result |
| --- | --- |
| nothing | checks only the changes you haven't committed yet (the default) |
| `--all` | checks the whole project |
| a folder or file, e.g. `src/api` | checks only that part |
| `--no-fix` | only reports problems; changes nothing |

**Nervous about changes? Start with:** `/ai-kittle:code-quality --no-fix`

## Good to know

- If the project was set up with the `agent-scaffold` skill, this skill uses a version tailored to that project automatically. You don't need to do anything.
- If a check needs something you don't have (a database, internet, a password), it tells you it couldn't run that check instead of guessing.

## Words you might not know

- **Commit:** saving a snapshot of your code in git.
- **CI:** the automatic checks that run on GitHub when you push code.
- **Lint error:** a warning from the linter, such as an unused variable or a likely bug.
