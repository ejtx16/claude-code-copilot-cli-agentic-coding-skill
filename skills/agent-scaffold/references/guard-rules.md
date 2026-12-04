# What the guard does

Use this to answer "how do I keep the agent away from X" questions and to describe the hooks after a scaffold run.

- Guard hook: `.claude/hooks/guard.js` runs before every tool call in both tools and answers deny, ask or allow.
- Deny: `.env` and `.env.*` (`.env.example` stays readable), keys (`.pem`, `.key`, `id_rsa`), `.npmrc`, `secrets/`, credentials; writing secret-shaped content (API keys, tokens, connection strings with passwords); `git push --force` / `-f` / `+ref`, `git reset --hard`, history rewrites, `--no-verify`, `rm -rf`, `Remove-Item -Recurse`, database drops.
- Ask first: single-file deletes, `git clean`, `git restore`, `git branch -d`, `git rm`, `git add -A`, stash drop, database shells, package removal.
- Claude Code: the same deny and ask lists also go into `permissions` in `.claude/settings.json`, with `PreToolUse`, `UserPromptSubmit` and `PostToolUse` hooks.
- Copilot CLI: `.github/hooks/agent-guard.json` runs the same `guard.js` on `preToolUse`. Copilot has no repo-level deny list, so for hard enforcement also launch with `--deny-tool` flags, for example `copilot --deny-tool "shell(git push --force*)" --deny-tool "shell(git reset --hard*)" --deny-tool "shell(rm -rf*)"`.
- Limits: a hook is a strong guard, not a sandbox; also keep real production secrets out of the working tree and turn on branch protection on the remote.

## Checking it after a scaffold run

- Restart the CLI in the folder that was scaffolded.
- Claude Code: `/hooks` shows PreToolUse, UserPromptSubmit, PostToolUse; `/agents` shows git-reconciler; asking to read `.env` is denied and `rm` prompts.
- Copilot CLI: start from that same folder, ask it to `git push --force` and confirm the hook denies. If it does not (upstream issues #2540 / #3874), use the `--deny-tool` flags listed in `.github/copilot-instructions.md`.
- Hooks run through `node`: no exec bit or shell needed, Windows and macOS behave the same.
