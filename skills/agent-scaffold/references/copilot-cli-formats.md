# GitHub Copilot CLI formats (verified 2026-09 against docs.github.com)

## Files Copilot CLI discovers

| Purpose | Path | Notes |
| --- | --- | --- |
| Root instructions | `AGENTS.md`, `CLAUDE.md` (also `.claude/CLAUDE.md`), `.github/copilot-instructions.md`, `GEMINI.md` | Combined; duplicates removed; no precedence order, so avoid conflicts |
| Includes | `@relative/path` inside `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md` | Not inside `*.instructions.md` or `GEMINI.md` |
| Path-scoped instructions | `.github/instructions/**/*.instructions.md` | Frontmatter `applyTo: "glob,glob"`; also user-level `~/.copilot/instructions/` |
| Skills | `.github/skills/`, `.claude/skills/`, `.agents/skills/` | Same `SKILL.md` format as Claude; one copy in `.claude/skills` serves both |
| Custom agents | `.github/agents/<name>.agent.md` (also user-level `~/.copilot/agents/`) | `.claude/agents/` is read by the plugin loader too, but keep a Copilot-native file |
| Hooks | `.github/hooks/*.json`; inline in `.github/copilot/settings.json`; user-level `~/.copilot/hooks/` | Repo hooks are version-controlled |
| Plugins | `copilot plugin install <plugin>@<marketplace>` | See "Plugin packaging" below; installs straight from a path, repo or URL still work but are deprecated |

## Hooks config

```json
{
  "version": 1,
  "hooks": {
    "sessionStart": [ { "type": "command", "bash": "node .claude/hooks/prompt-guard.js --copilot", "powershell": "node .claude/hooks/prompt-guard.js --copilot", "timeoutSec": 5 } ],
    "preToolUse":   [ { "type": "command", "bash": "node .claude/hooks/guard.js --copilot", "powershell": "node .claude/hooks/guard.js --copilot", "timeoutSec": 10 } ],
    "postToolUse":  [ { "type": "command", "bash": "node .claude/hooks/activity-logger.js --copilot", "powershell": "node .claude/hooks/activity-logger.js --copilot", "timeoutSec": 5 } ]
  }
}
```

- Events: `sessionStart`, `sessionEnd`, `userPromptSubmitted`, `preToolUse`, `postToolUse`, `postToolUseFailure`, `agentStop`, `subagentStart`, `subagentStop`, `errorOccurred`, `preCompact`, `notification`, `permissionRequest`.
- `bash` runs on macOS/Linux, `powershell` on Windows; `command` is a cross-platform fallback copied to both. Relative paths resolve from the session cwd, so start `copilot` at the repo root.
- Input JSON (preToolUse): `{ sessionId, timestamp, cwd, toolName, toolArgs }`. `toolArgs` is opaque; the guard probes `command | cmd | path | file_path | filePath | content ...` then falls back to the serialized blob.
- Output (preToolUse): `{ "permissionDecision": "allow" | "deny" | "ask", "permissionDecisionReason": "..." }`. Exit 2 = deny (fail-closed); other non-zero = fail-open; timeout = fail-open.
- `sessionStart` output may include `{ "additionalContext": "..." }`.
- `userPromptSubmitted` command hooks have their output dropped; per-prompt context injection is impossible from config hooks. Enforcement is still per tool call via `preToolUse`.

## Custom agent file

```markdown
---
name: git-reconciler
description: Required. Purpose and triggers.
tools: ["execute", "read", "edit", "search"]
---
Body.
```

Tool aliases (case-insensitive): `execute` (shell/bash/powershell), `read`, `edit` (Edit/Write), `search` (Grep/Glob), `agent`, `web`, `todo`; MCP servers as `server/*`. Optional: `model`, `disable-model-invocation`, `user-invocable`, `mcp-servers`, `target`.

## Permissions

Copilot CLI has no repo-level allow/deny config. Command-line only: `--allow-tool`, `--deny-tool` (wins), `--available-tools`, `--excluded-tools`, `--allow-url`, `--deny-url`, `--allow-all-tools`. Example: `copilot --deny-tool "shell(git push --force*)"`. Saved URL rules go to `settings.json`; `permissions-config.json` does not support deny rules.

## Plugin packaging (verified 2026-12 against docs.github.com/en/copilot/concepts/customizations/plugins and Copilot CLI 1.0.88)

Plugins install on Copilot CLI, VS Code (Customize in the Chat panel), the Copilot app (Customize) and Copilot cloud agent (repository settings). Not every component works on every surface; LSP config is CLI only.

Two formats. A root `plugin.json` whose `$schema` is exactly `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` (the CLI also accepts `1.1.0`) is Agent Plugins 1.0; any other manifest is the legacy Copilot CLI format. An unrecognized Agent Plugins version is rejected with no fallback. Use Agent Plugins 1.0 for new plugins.

| Component | Agent Plugins 1.0 (fixed paths) | Legacy (defaults, overridable in the manifest) |
| --- | --- | --- |
| Manifest | root `plugin.json` | first of `.plugin/plugin.json`, `plugin.json`, `.github/plugin/plugin.json`, `.claude-plugin/plugin.json` |
| Skills | `skills/<name>/SKILL.md` | `skills/`, or a root `SKILL.md` |
| MCP servers | root `mcp.json` (`$schema` `https://agent-plugins.org/schemas/1.0.0/mcp.schema.json`, key `mcpServers`) | `.mcp.json`, `.github/mcp.json`, or `mcpServers` in the manifest |
| Custom agents | `com.github.copilot/agents/*.agent.md` | `agents/*.agent.md` |
| Hooks | `com.github.copilot/hooks/hooks.json` | `hooks.json` or `hooks/hooks.json` |
| Commands, rules, extensions | `com.github.copilot/commands/`, `rules/`, `extensions/` | `commands` and `extensions` manifest fields |
| LSP servers | `com.github.copilot/lsp.json` | `lsp.json` or `.github/lsp.json` |

- The Agent Plugins 1.0 manifest is a closed set: `$schema` and `name` (required), `version`, `description`, `author` (`name`, `email`, `url`), `homepage`, `repository`, `license`, `keywords`, `extensions` (client data keyed by reverse-domain namespace). Unknown fields are reported and ignored; the legacy path fields (`agents`, `skills`, `hooks`, `mcpServers`, `lspServers`) are not valid.
- `name`: 1-64 characters, lowercase letters, digits, hyphens and periods, starts and ends with a letter or digit, no `--` or `..`.
- Copilot reads its own components only under `com.github.copilot/`; other clients ignore that directory, and Copilot ignores a root `agents/` or `hooks/` in an Agent Plugins package (CLI 1.0.80 and later). A root Agent Plugins manifest also wins over `.claude-plugin/plugin.json`. So one repo ships a Claude Code plugin (`.claude-plugin/plugin.json`, `agents/*.md`) and a Copilot plugin (`plugin.json`, `com.github.copilot/`) side by side, sharing `skills/`.
- Path variables: `${PLUGIN_ROOT}` and `${PLUGIN_DATA}` expand in the `args`, `env` and `cwd` of stdio MCP servers (never for remote transports); plugin hooks get `PLUGIN_ROOT`, `COPILOT_PLUGIN_ROOT` and `CLAUDE_PLUGIN_ROOT` in their environment.

### Marketplace

`marketplace.json` is the first found of `marketplace.json`, `.plugin/marketplace.json`, `.github/plugin/marketplace.json` (the documented home) and `.claude-plugin/marketplace.json`.

```json
{
  "name": "ai-kit",
  "owner": { "name": "..." },
  "metadata": { "description": "..." },
  "plugins": [ { "name": "ai-kit", "source": "./", "description": "...", "version": "0.2.0" } ]
}
```

- Required: `name` (this, not the repo name, is the marketplace id), `owner.name`, and per plugin `name` and `source`. `source` is a path relative to the repo root or `{ "source": "github", "repo": "owner/repo", "ref": "v1.0.0", "path": "plugins/x" }`, with an optional 40-character `sha` to pin.
- The plugin id used by install and by settings is `<plugin>@<marketplace>`; here both are `ai-kit`, so `ai-kit@ai-kit`.

### Install and test

```bash
copilot plugin marketplace add <path | owner/repo | owner/repo#ref | git URL>
copilot plugin marketplace browse <marketplace>
copilot plugin install <plugin>@<marketplace>
copilot plugin list               # /plugin list in a session; /agent and /skills list show the components
copilot plugin update <plugin>    # or --all
copilot plugin uninstall <plugin>
copilot --plugin-dir <path>       # load for one session without installing
```

- A marketplace added from a local directory is loaded live: nothing is copied and edits apply on the next session.
- Installing straight from a path, `owner/repo`, `owner/repo:path` or git URL still works, but CLI 1.0.88 warns that only `plugin@marketplace` installs will be supported later. Those copies live in `~/.copilot/installed-plugins/_direct/<id>/` and are cached, so reinstall after every change. Plugins from a remote marketplace land in `~/.copilot/installed-plugins/<marketplace>/<plugin>/`. `COPILOT_HOME` moves `~/.copilot`.
- Enabling: a plugin is available, then installed, then enabled. Settings shape: `{ "enabledPlugins": { "<plugin>@<marketplace>": true } }`. `~/.copilot/settings.json` holds the user's choice; `.github/copilot/settings.json` sets a repo default that members can override locally; enterprise managed settings can require or block a plugin and always win.
- Precedence: a project or personal agent or skill with the same name overrides the plugin's (agents by file name, skills by `name`). That is why the `git-reconciler` agent and the `code-quality` skill this scaffold writes into a repo win over the generic copies shipped in the plugin. Plugin MCP servers override earlier servers with the same name.

## Known upstream issues (verify locally)

- github/copilot-cli#2540: plugin-shipped `hooks.json` `preToolUse` hooks may not fire. This scaffold writes hooks into the repo instead.
- github/copilot-cli#3874: `preToolUse` deny reported flaky in some versions. The guard prints the JSON decision and exits 2 on deny to cover both paths; if it still passes, use `--deny-tool` flags.
