# Claude Code formats (verified 2026-09 against code.claude.com/docs)

## Files Claude Code discovers

| Purpose | Path | Notes |
| --- | --- | --- |
| Root instructions | `CLAUDE.md` (also `.claude/CLAUDE.md`) | Supports `@relative/path` imports, nested up to 5 levels |
| Rules | `.claude/rules/*.md` | Auto-loaded; optional `paths:` frontmatter scopes a rule to globs |
| Settings | `.claude/settings.json` (shared), `.claude/settings.local.json` (gitignored) | Merged with `~/.claude/settings.json`; later levels add, never remove |
| Hooks scripts | anywhere; convention `.claude/hooks/*.js` | Referenced from settings via `$CLAUDE_PROJECT_DIR` |
| Skills | `.claude/skills/<name>/SKILL.md` | Frontmatter `name`, `description`; invocable as `/<name>` |
| Sub-agents | `.claude/agents/<name>.md` | Frontmatter `name`, `description`, `tools`, optional `model` |
| Plugins | `.claude-plugin/plugin.json` + `skills/ agents/ commands/ hooks/hooks.json` | See "Plugin packaging" below; dev-load with `claude --plugin-dir <path>`, then `/reload-plugins` |

## settings.json permissions

```json
{
  "permissions": {
    "allow": ["Bash(npm test)"],
    "ask": ["Bash(rm:*)", "Bash(git branch -D:*)"],
    "deny": ["Read(./.env)", "Read(**/.env.*)", "Edit(**/.env*)", "Bash(git push --force:*)", "mcp__server__tool"]
  }
}
```

- Rules run before hooks. `deny` wins over `allow`.
- File rules: `Read|Edit|Write(<glob>)`; `./` is project-relative, `**` any depth, `~/` home.
- Bash rules: prefix form `Bash(git push:*)` or glob form `Bash(git push * --force*)`. Leading `VAR=x` assignments are stripped; each subcommand of `&&`, `||`, `;`, `|` is checked; `$()` contents are checked.
- MCP tools: `mcp__<server>__<tool>` exact name.

## Hooks in settings.json

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash|PowerShell|Edit|Write|Read|mcp__.*",
        "hooks": [ { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/guard.js\"", "timeout": 10 } ] }
    ],
    "UserPromptSubmit": [ { "hooks": [ { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/prompt-guard.js\"" } ] } ],
    "PostToolUse": [ { "matcher": "Edit|Write|Bash|PowerShell", "hooks": [ { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/activity-logger.js\"" } ] } ]
  }
}
```

- `matcher` is matched against `tool_name`: exact names separated by `|`; other special characters make it a regex (`mcp__.*`). Omit for all tools.
- Hook stdin (PreToolUse): `{ session_id, hook_event_name, tool_name, tool_input: { command | file_path | content | new_string ... }, cwd, permission_mode }`.
- PreToolUse decision: exit 0 and print

```json
{ "hookSpecificOutput": { "hookEventName": "PreToolUse", "permissionDecision": "deny", "permissionDecisionReason": "why" } }
```

  `permissionDecision` is `allow | deny | ask`. Exit 2 also blocks (stderr becomes the reason). Other non-zero exits are ignored (fail-open).
- UserPromptSubmit: plain stdout (exit 0) is added to context on every prompt; or `{ "hookSpecificOutput": { "hookEventName": "UserPromptSubmit", "additionalContext": "..." } }`.
- SessionStart: same context injection, once.
- `$CLAUDE_PROJECT_DIR` = project root; `${CLAUDE_PLUGIN_ROOT}` = plugin dir inside plugin hooks.
- Windows: commands run through the same mechanism; quote paths (spaces are common).

## Sub-agent file

```markdown
---
name: git-reconciler
description: When to use it, in pushy detail; this is the trigger.
tools: Bash, Read, Edit, Grep, Glob
---
System prompt body.
```

`model` accepts `sonnet | opus | haiku | inherit` (omit to inherit).

## Skill file

```markdown
---
name: backend-skills
description: What it does and when to trigger, with the phrases users actually say.
---
Body under 500 lines; put big material in references/ and link it.
```

Plugin skills are invoked as `/<plugin>:<skill>`.

## Plugin packaging (verified 2026-12 against code.claude.com/docs/en/plugins/create and Claude Code 2.1.335)

| Part | Location | Notes |
| --- | --- | --- |
| Manifest | `.claude-plugin/plugin.json` | Only the manifest and `marketplace.json` live in `.claude-plugin/`; a component saved there does not load |
| Skills | `skills/<name>/SKILL.md` | Invoked as `/<plugin>:<name>`; frontmatter `name`, `description` |
| Sub-agents | `agents/*.md` | Addressed as `<plugin>:<name>`; `permissionMode`, `hooks`, `mcpServers` and `initialPrompt` in the frontmatter are ignored |
| Commands | `commands/*.md` | Older form of skills; use `skills/` for new work |
| Hooks | `hooks/hooks.json` | Top-level `hooks` key, same shape as in a settings file; hooks get no plugin prefix. This plugin ships none: the scaffold writes hooks into the target repo instead |
| MCP and LSP servers | `.mcp.json`, `.lsp.json` | At the plugin root |

```json
{ "name": "ai-kit", "description": "...", "version": "0.2.0", "author": { "name": "..." }, "license": "MIT", "keywords": ["..."] }
```

- `name` is the only required field: kebab-case, no spaces, `@` or `:`, and not starting with `claude-`, `anthropic-`, `anthropics-` or `cc-plugin-`. It is the install id and the prefix of every skill and agent, so a rename breaks existing installs; `displayName` changes only the label users see. Unknown keys are dropped with a validate warning.
- `version` pins the plugin: users get a new copy only when it changes. Set it in `plugin.json` only, never also in the marketplace entry, and raise it on every release; or leave it out to track commits. A plugin loaded in place from a local-path marketplace ignores it and loads the current files every session.
- `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_PROJECT_DIR}` are substituted in skill content, hook commands and MCP/LSP config, but are not set in commands run through the Bash tool.
- Marketplace: `.claude-plugin/marketplace.json` with `name` (unique; reserved names such as `claude-plugins-official` are refused), `owner.name` and `plugins: [{ "name", "source" }]`. `"source": "./"` is a plugin at the repo root. Keep the entry name equal to the manifest name; `verify.js --self` checks it.
- Check and try: `claude plugin validate .` (add `--strict` to fail on warnings), `claude --plugin-dir .` for one session, `/reload-plugins` after an edit.
- Install: `/plugin marketplace add <path | owner/repo | git URL>` then `/plugin install <plugin>@<marketplace>` (here `ai-kit@ai-kit`); update with `claude plugin update <plugin>@<marketplace>`.
