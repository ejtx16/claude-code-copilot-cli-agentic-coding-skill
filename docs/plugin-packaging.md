# Plugin packaging

For maintainers of this plugin: how it is packaged for GitHub Copilot and for Claude Code. Not used by the skills at run time.

## GitHub Copilot (verified 2026-12 against docs.github.com/en/copilot/concepts/customizations/plugins and Copilot CLI 1.0.88)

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
  "name": "songkit",
  "owner": { "name": "..." },
  "metadata": { "description": "..." },
  "plugins": [ { "name": "songkit", "source": "./", "description": "...", "version": "0.2.0" } ]
}
```

- Required: `name` (this, not the repo name, is the marketplace id), `owner.name`, and per plugin `name` and `source`. `source` is a path relative to the repo root or `{ "source": "github", "repo": "owner/repo", "ref": "v1.0.0", "path": "plugins/x" }`, with an optional 40-character `sha` to pin.
- The plugin id used by install and by settings is `<plugin>@<marketplace>`; here both are `songkit`, so `songkit@songkit`.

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

## Claude Code (verified 2026-12 against code.claude.com/docs/en/plugins/create and Claude Code 2.1.335)

| Part | Location | Notes |
| --- | --- | --- |
| Manifest | `.claude-plugin/plugin.json` | Only the manifest and `marketplace.json` live in `.claude-plugin/`; a component saved there does not load |
| Skills | `skills/<name>/SKILL.md` | Invoked as `/<plugin>:<name>`; frontmatter `name`, `description` |
| Sub-agents | `agents/*.md` | Addressed as `<plugin>:<name>`; `permissionMode`, `hooks`, `mcpServers` and `initialPrompt` in the frontmatter are ignored |
| Commands | `commands/*.md` | Older form of skills; use `skills/` for new work |
| Hooks | `hooks/hooks.json` | Top-level `hooks` key, same shape as in a settings file; hooks get no plugin prefix. This plugin ships none: the scaffold writes hooks into the target repo instead |
| MCP and LSP servers | `.mcp.json`, `.lsp.json` | At the plugin root |

```json
{ "name": "songkit", "description": "...", "version": "0.2.0", "author": { "name": "..." }, "license": "MIT", "keywords": ["..."] }
```

- `name` is the only required field: kebab-case, no spaces, `@` or `:`, and not starting with `claude-`, `anthropic-`, `anthropics-` or `cc-plugin-`. It is the install id and the prefix of every skill and agent, so a rename breaks existing installs; `displayName` changes only the label users see. Unknown keys are dropped with a validate warning.
- `version` pins the plugin: users get a new copy only when it changes. Set it in `plugin.json` only, never also in the marketplace entry, and raise it on every release; or leave it out to track commits. A plugin loaded in place from a local-path marketplace ignores it and loads the current files every session.
- `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_PROJECT_DIR}` are substituted in skill content, hook commands and MCP/LSP config, but are not set in commands run through the Bash tool.
- Marketplace: `.claude-plugin/marketplace.json` with `name` (unique; reserved names such as `claude-plugins-official` are refused), `owner.name` and `plugins: [{ "name", "source" }]`. `"source": "./"` is a plugin at the repo root. Keep the entry name equal to the manifest name; `verify.js --self` checks it.
- Check and try: `claude plugin validate .` (add `--strict` to fail on warnings), `claude --plugin-dir .` for one session, `/reload-plugins` after an edit.
- Install: `/plugin marketplace add <path | owner/repo | git URL>` then `/plugin install <plugin>@<marketplace>` (here `songkit@songkit`); update with `claude plugin update <plugin>@<marketplace>`.
