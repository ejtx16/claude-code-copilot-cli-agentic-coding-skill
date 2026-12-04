# How this plugin is packaged

For people who maintain this plugin. If you only want to use it, read the main [README](../README.md) instead.

This page explains which file does what, and what to do when you change something. The skills do not read this page when they run.

## The short version

- One repository holds **two plugins at once**: one for Claude Code and one for GitHub Copilot.
- They **share** the `skills/` folder. Everything else has its own copy for each tool.
- Each tool only reads its own files and ignores the other tool's files.

## What each file is for

| File or folder | Read by | What it is |
| --- | --- | --- |
| `skills/<name>/SKILL.md` | Both | The skills. Written once, used by both tools |
| `.claude-plugin/plugin.json` | Claude Code | The plugin's ID card (name, version, author) |
| `.claude-plugin/marketplace.json` | Claude Code | The catalog that lists this plugin so people can install it |
| `agents/git-reconciler.md` | Claude Code | The sub-agent |
| `plugin.json` (at the root) | Copilot | The plugin's ID card |
| `.github/plugin/marketplace.json` | Copilot | The catalog |
| `com.github.copilot/agents/git-reconciler.agent.md` | Copilot | The sub-agent |
| `brand.json`, `scripts/rebrand.js` | Neither | Renames the plugin (see the README, "Rebrand it") |

Two words used above:

- **Manifest** (`plugin.json`): a small file that tells the tool what the plugin is called and which version it is.
- **Marketplace** (`marketplace.json`): a list of plugins that a repository offers. People add the marketplace first, then install a plugin from it.

## The name

- The plugin is called `ai-kittle` and the marketplace is also called `ai-kittle`.
- People install it with `<plugin>@<marketplace>`, so here that is `ai-kittle@ai-kittle`.
- The name is also the start of every command: `/ai-kittle:agent-scaffold`, `/ai-kittle:code-quality`.
- The marketplace name comes from `marketplace.json`, **not** from the repository name.
- Changing the name breaks every existing install. Use `node scripts/rebrand.js` so all files change together.

Name rules: lowercase letters, digits and hyphens only. For Claude Code it must not start with `claude-`, `anthropic-`, `anthropics-` or `cc-plugin-`.

## The version

People who installed the plugin get a new copy **only when the version number changes**. Forget to raise it and they stay on the old copy.

The version is written in three places. Change all three together:

1. `plugin.json`
2. `.claude-plugin/plugin.json`
3. `.github/plugin/marketplace.json`

Do not add a version to `.claude-plugin/marketplace.json`. `verify.js --self` fails when the three numbers disagree.

## Try your changes without installing

```bash
claude --plugin-dir .
copilot --plugin-dir .
```

This loads the plugin from the current folder for one session only. In Claude Code, type `/reload-plugins` after an edit to pick it up.

## Check before you release

```bash
node skills/agent-scaffold/scripts/verify.js --self
claude plugin validate .
```

Both must pass. Then raise the version, commit and push.

## Useful commands

| You want to | Claude Code | Copilot CLI |
| --- | --- | --- |
| Add the marketplace | `claude plugin marketplace add <owner/repo>` | `copilot plugin marketplace add <owner/repo>` |
| Install | `claude plugin install ai-kittle@ai-kittle` | `copilot plugin install ai-kittle@ai-kittle` |
| See what is installed | `claude plugin list` | `copilot plugin list` |
| Update | `claude plugin update ai-kittle@ai-kittle` | `copilot plugin update ai-kittle` |
| Remove | `claude plugin uninstall ai-kittle@ai-kittle` | `copilot plugin uninstall ai-kittle` |

Instead of `<owner/repo>` you can give a folder path or a full git URL. A marketplace added from a folder is read live: your edits show up the next time you start the tool, with no reinstall.

## Good to know

- **Copilot only reads `com.github.copilot/`** for its agents and hooks. It ignores the root `agents/` folder. That is why the sub-agent exists twice.
- **Do not put anything else in `.claude-plugin/`.** Only the two JSON files belong there. A skill or agent saved in that folder does not load.
- **The first line of the root `plugin.json` matters.** Its `$schema` must be exactly `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`. This tells Copilot to use the "Agent Plugins 1.0" layout described on this page. Only these fields are allowed there: `$schema`, `name`, `version`, `description`, `author`, `homepage`, `repository`, `license`, `keywords`, `extensions`.
- **This plugin ships no hooks of its own.** The safety guard is written into each project by the `agent-scaffold` skill, not loaded from the plugin.
- **A project's own files win over the plugin's.** If a project has its own `git-reconciler` agent or `code-quality` skill, the tool uses that one. This is on purpose: the scaffold writes a version tuned to the project, and it replaces the general one from the plugin.
- **Claude Code can install per project**: add `--scope project` to the install command. Copilot CLI installs for the whole user account only.
- **Install with `plugin@marketplace`.** Copilot CLI still accepts a direct path or URL, but warns that this will stop working later.
- **Where Copilot stores installed plugins**: `~/.copilot/installed-plugins/<marketplace>/<plugin>/`.

## Where these facts come from

Checked in December 2026 with Claude Code 2.1.335 and Copilot CLI 1.0.88, against the official pages:

- Claude Code: <https://code.claude.com/docs/en/plugins/create>
- GitHub Copilot: <https://docs.github.com/en/copilot/concepts/customizations/plugins>

The tools change often. Read those pages again and test with the real commands before you change the layout or the manifests.
