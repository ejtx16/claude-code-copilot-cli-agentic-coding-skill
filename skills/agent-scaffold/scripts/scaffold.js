#!/usr/bin/env node
/*
 * agent-scaffold scaffold.js
 * Deterministic helpers for the agent-scaffold skill. No dependencies.
 *
 *   node scaffold.js detect  <repo> [--tools both|claude|copilot] [--force]
 *   node scaffold.js hooks   <repo> [--tools ...] [--force] [--dry-run]
 *   node scaffold.js agents  <repo> [--tools ...] [--force] [--dry-run]
 *   node scaffold.js mirror  <repo> [--force] [--dry-run]
 *   node scaffold.js fill    <template> <repo> [--vars KEY=value ...]
 *   node scaffold.js write   <repo> <relative-target> --from <file> [--force] [--dry-run]
 *   node scaffold.js report  <repo>
 *   node scaffold.js quality <repo>
 *   node scaffold.js init    <repo> [--tools ...] [--layers ...] [--with caveman]   (fast path, no analysis)
 *   node scaffold.js starters <repo> [--layers frontend,backend]
 *
 * No-clobber rule: an existing target is never overwritten unless --force; the new
 * content is written beside it as <name>.generated.<ext>. settings.json is the one
 * exception: it is merged additively (arrays unioned, nothing removed).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const SKILL_DIR = path.resolve(__dirname, '..');
const ASSETS = path.join(SKILL_DIR, 'assets');
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.angular', '.cache', 'uploads', 'logs', 'backups', '.next', 'out', 'tmp', 'vendor', '__pycache__', '.venv', 'venv']);

const FE_DEPS = ['@angular/core', 'react', 'vue', 'svelte', 'next', 'nuxt', '@sveltejs/kit', 'solid-js', 'preact'];
const BE_DEPS = ['express', '@nestjs/core', 'fastify', 'koa', '@hapi/hapi', 'hono', 'mongoose', 'prisma', '@prisma/client', 'sequelize', 'typeorm', 'knex', 'pg', 'mysql2'];

// Quality gates are package scripts, listed in the order they should run; the first script name found wins.
const GATE_SCRIPTS = [
  { gate: 'lint', names: ['lint', 'lint:check', 'eslint'] },
  { gate: 'format', names: ['format:check', 'prettier:check', 'fmt:check', 'format', 'prettier', 'fmt'] },
  { gate: 'typecheck', names: ['typecheck', 'type-check', 'check-types', 'tsc', 'types'] },
  { gate: 'test', names: ['test', 'test:unit', 'test:ci'] },
  { gate: 'build', names: ['build'] },
];

// A quality tool counts when its dependency, its config file, or its package.json key is present.
const QUALITY_TOOLS = [
  { name: 'ESLint', deps: ['eslint'], key: 'eslintConfig', files: ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', '.eslintrc.json', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.yml', '.eslintrc.yaml', '.eslintrc'] },
  { name: 'Prettier', deps: ['prettier'], key: 'prettier', files: ['.prettierrc', '.prettierrc.json', '.prettierrc.js', '.prettierrc.cjs', '.prettierrc.yml', '.prettierrc.yaml', 'prettier.config.js', 'prettier.config.cjs', 'prettier.config.mjs'] },
  { name: 'Biome', deps: ['@biomejs/biome'], files: ['biome.json', 'biome.jsonc'] },
  { name: 'TypeScript', deps: ['typescript'], files: ['tsconfig.json'] },
  { name: 'Stylelint', deps: ['stylelint'], key: 'stylelint', files: ['.stylelintrc.json', '.stylelintrc', 'stylelint.config.js'] },
  { name: 'Jest', deps: ['jest'], key: 'jest', files: ['jest.config.js', 'jest.config.ts', 'jest.config.cjs', 'jest.config.mjs', 'jest.config.json'] },
  { name: 'Vitest', deps: ['vitest'], files: ['vitest.config.ts', 'vitest.config.js', 'vitest.config.mts'] },
  { name: 'Mocha', deps: ['mocha'], key: 'mocha', files: ['.mocharc.json', '.mocharc.js', '.mocharc.cjs', '.mocharc.yml'] },
  { name: 'Karma', deps: ['karma'], files: ['karma.conf.js'] },
  { name: 'Playwright', deps: ['@playwright/test'], files: ['playwright.config.ts', 'playwright.config.js'] },
  { name: 'Cypress', deps: ['cypress'], files: ['cypress.config.ts', 'cypress.config.js'] },
  { name: 'Husky', deps: ['husky'], files: ['.husky'] },
  { name: 'lint-staged', deps: ['lint-staged'], key: 'lint-staged', files: ['.lintstagedrc', '.lintstagedrc.json', 'lint-staged.config.js'] },
  { name: 'commitlint', deps: ['@commitlint/cli'], key: 'commitlint', files: ['commitlint.config.js', '.commitlintrc.json'] },
  { name: 'EditorConfig', deps: [], files: ['.editorconfig'] },
  { name: 'pre-commit', deps: [], files: ['.pre-commit-config.yaml'] },
  { name: 'Ruff', deps: [], files: ['ruff.toml', '.ruff.toml'] },
  { name: 'Flake8', deps: [], files: ['.flake8'] },
  { name: 'pytest', deps: [], files: ['pytest.ini', 'conftest.py'] },
  { name: 'golangci-lint', deps: [], files: ['.golangci.yml', '.golangci.yaml'] },
  { name: 'RuboCop', deps: [], files: ['.rubocop.yml'] },
  { name: 'PHPUnit', deps: [], files: ['phpunit.xml', 'phpunit.xml.dist'] },
];
const CI_CONFIGS = ['.gitlab-ci.yml', 'azure-pipelines.yml', 'Jenkinsfile', '.circleci/config.yml', 'bitbucket-pipelines.yml'];

function parseArgs(argv) {
  const out = { _: [], tools: 'both', force: false, dryRun: false, vars: {}, from: '', layers: '', with: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') out.force = true;
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--tools') out.tools = argv[++i] || 'both';
    else if (a === '--from') out.from = argv[++i] || '';
    else if (a === '--layers') out.layers = argv[++i] || '';
    else if (a === '--with') out.with = argv[++i] || '';
    else if (a === '--vars') {
      while (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        const parts = argv[++i].split('=');
        out.vars[parts[0]] = parts.slice(1).join('=');
      }
    } else out._.push(a);
  }
  if (!['both', 'claude', 'copilot'].includes(out.tools)) out.tools = 'both';
  return out;
}

function sh(cmd, cwd) {
  try {
    return execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).trim();
  } catch (e) {
    return '';
  }
}

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    return null;
  }
}

function exists(p) {
  try {
    fs.accessSync(p);
    return true;
  } catch (e) {
    return false;
  }
}

function rel(root, p) {
  return path.relative(root, p).replace(/\\/g, '/');
}

function generatedName(p) {
  const ext = path.extname(p);
  const base = ext ? p.slice(0, -ext.length) : p;
  return base + '.generated' + (ext || '.txt');
}

function walk(root, opts) {
  const maxDepth = opts.maxDepth || 6;
  const limit = opts.limit || 5000;
  const out = [];
  const stack = [{ dir: root, depth: 0 }];
  while (stack.length && out.length < limit) {
    const item = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(item.dir, { withFileTypes: true });
    } catch (e) {
      continue;
    }
    for (const e of entries) {
      const full = path.join(item.dir, e.name);
      if (e.isDirectory()) {
        if (IGNORE_DIRS.has(e.name) || (e.name.startsWith('.') && !opts.includeDot)) continue;
        if (item.depth < maxDepth) stack.push({ dir: full, depth: item.depth + 1 });
      } else if (e.isFile()) {
        out.push(full);
      }
    }
  }
  return out;
}

// The target is the folder the user is in, never the git top level above it: .claude/ and .github/ belong to that folder.
function resolveRoot(arg) {
  return path.resolve(arg || '.');
}

// Git top level when the target folder sits inside a bigger repository, else ''.
function outerRepo(root) {
  const top = sh('git rev-parse --show-toplevel', root);
  if (!top) return '';
  const same = path.resolve(top).toLowerCase() === path.resolve(root).toLowerCase();
  return same ? '' : path.resolve(top).split(path.sep).join('/');
}

function detectKind(deps) {
  const names = Object.keys(deps);
  const fe = FE_DEPS.filter((d) => names.includes(d));
  const be = BE_DEPS.filter((d) => names.includes(d));
  const kind = fe.length && be.length ? 'fullstack' : fe.length ? 'frontend' : be.length ? 'backend' : 'unknown';
  return { kind, feFrameworks: fe, beFrameworks: be };
}

function packageInfo(dir) {
  const pkg = readJson(path.join(dir, 'package.json'));
  if (!pkg) return null;
  const deps = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {});
  return Object.assign({ dir, name: pkg.name || path.basename(dir), scripts: pkg.scripts || {}, deps, keys: Object.keys(pkg) }, detectKind(deps));
}

// Sub-folders of a directory, skipping ignored and dot folders.
function subDirs(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !IGNORE_DIRS.has(e.name) && !e.name.startsWith('.'))
      .map((e) => path.join(dir, e.name));
  } catch (e) {
    return [];
  }
}

// Root package, declared workspaces ("dir" or "dir/*"), the usual monorepo folders, and any top-level folder with its own package.json.
function findPackages(root) {
  const rootPkg = packageInfo(root);
  const raw = readJson(path.join(root, 'package.json')) || {};
  const declared = Array.isArray(raw.workspaces) ? raw.workspaces : (raw.workspaces && raw.workspaces.packages) || [];
  let dirs = [];
  for (const w of declared) {
    const clean = String(w).replace(/\\/g, '/').replace(/\/+$/, '');
    if (/\/\*\*?$/.test(clean)) dirs = dirs.concat(subDirs(path.join(root, clean.replace(/\/\*\*?$/, ''))));
    else if (!clean.includes('*')) dirs.push(path.join(root, clean));
  }
  for (const ws of ['packages', 'apps', 'services', 'libs']) dirs = dirs.concat(subDirs(path.join(root, ws)));
  dirs = dirs.concat(subDirs(root));
  const pkgs = rootPkg ? [rootPkg] : [];
  const seen = new Set([path.resolve(root)]);
  for (const d of dirs) {
    const key = path.resolve(d);
    if (seen.has(key)) continue;
    seen.add(key);
    const info = packageInfo(d);
    if (info) pkgs.push(info);
  }
  return pkgs;
}

function otherManifests(root) {
  const names = ['requirements.txt', 'pyproject.toml', 'go.mod', 'pom.xml', 'build.gradle', 'Cargo.toml', 'composer.json', 'Gemfile'];
  const csproj = walk(root, { maxDepth: 2, limit: 500 }).filter((f) => /\.csproj$/.test(f));
  return names.filter((n) => exists(path.join(root, n))).concat(csproj.map((f) => rel(root, f)));
}

function packageManager(root) {
  if (exists(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (exists(path.join(root, 'yarn.lock'))) return 'yarn';
  if (exists(path.join(root, 'bun.lockb')) || exists(path.join(root, 'bun.lock'))) return 'bun';
  if (exists(path.join(root, 'package-lock.json')) || exists(path.join(root, 'package.json'))) return 'npm';
  return '';
}

function gitFacts(root) {
  const remotesRaw = sh('git remote -v', root);
  const remotes = new Set();
  for (const line of remotesRaw.split('\n')) {
    const m = line.match(/github\.com[:/]([^/\s]+\/[^/\s]+?)(\.git)?(\s|$)/i);
    if (m) remotes.add(m[1]);
  }
  let defaultBranch = sh('git symbolic-ref --short refs/remotes/origin/HEAD', root).replace(/^origin\//, '');
  if (!defaultBranch) {
    const branches = sh('git branch --list main master', root);
    defaultBranch = /\bmain\b/.test(branches) ? 'main' : /\bmaster\b/.test(branches) ? 'master' : 'main';
  }
  return {
    isRepo: !!sh('git rev-parse --is-inside-work-tree', root),
    remotes: Array.from(remotes),
    currentBranch: sh('git branch --show-current', root),
    defaultBranch,
  };
}

function registryHost(root) {
  const candidates = [path.join(root, '.npmrc'), path.join(process.env.USERPROFILE || process.env.HOME || '', '.npmrc')];
  for (const p of candidates) {
    try {
      const m = fs.readFileSync(p, 'utf8').match(/^\s*registry\s*=\s*(\S+)/m);
      if (m) return new URL(m[1]).host;
    } catch (e) {
      // Not present or unreadable; fall through.
    }
  }
  return 'registry.npmjs.org';
}

function docCandidates(root) {
  const all = walk(root, { maxDepth: 3, limit: 4000 });
  const md = all.filter((f) => /\.(md|mdc|txt)$/i.test(f));
  const interesting = md.filter((f) => /readme|requirement|brd|prd|architecture|design|spec|domain|workflow|rule|guide|onboard|coding|style/i.test(path.basename(f)) || /[\\/]docs[\\/]/i.test(f));
  const fixed = ['AGENTS.md', 'CLAUDE.md', '.github/copilot-instructions.md', 'CLAUDE-AGENTS-template.md'].map((p) => path.join(root, p)).filter(exists);
  const ruleDirs = ['.claude/rules', '.cursor/rules', '.github/instructions'].map((d) => path.join(root, d)).filter(exists);
  const ruleFiles = [];
  for (const d of ruleDirs) ruleFiles.push.apply(ruleFiles, walk(d, { maxDepth: 3, limit: 100, includeDot: true }));
  return Array.from(new Set(fixed.concat(ruleFiles, interesting.slice(0, 40)))).map((f) => rel(root, f));
}

// Sample a few representative files per architectural layer so the skill can lift
// real snippets instead of inventing them. Files under a frontend package or folder are
// never offered as backend samples, and the other way round.
function sampleLayers(root, pkgs) {
  const SRC = '(js|ts|py|go|cs|java|php|rb|kt)';
  const files = walk(root, { maxDepth: 7, limit: 8000 }).filter((f) => /\.(js|ts|tsx|jsx|vue|svelte|html|scss|css|py|go|cs|java|php|rb|kt|prisma)$/i.test(f));
  const relFiles = files.map((f) => rel(root, f)).sort((a, b) => a.length - b.length);
  const prefix = (p) => rel(root, p.dir) + '/';
  const own = (pkgs || []).filter((p) => path.resolve(p.dir) !== path.resolve(root));
  const feDirs = own.filter((p) => p.kind === 'frontend').map(prefix);
  const beDirs = own.filter((p) => p.kind === 'backend').map(prefix);
  const FE_NAME = /^(frontend|front-end|client|web|ui|www)\//i;
  const BE_NAME = /^(backend|back-end|server|api)\//i;
  const isFe = (f) => feDirs.some((d) => f.startsWith(d)) || FE_NAME.test(f);
  const isBe = (f) => beDirs.some((d) => f.startsWith(d)) || BE_NAME.test(f);
  const feFiles = relFiles.filter((f) => !isBe(f));
  const beFiles = relFiles.filter((f) => !isFe(f));
  const pick = (list) => (re, n) => list.filter((f) => re.test(f)).slice(0, n || 3);
  const be = pick(beFiles);
  const fe = pick(feFiles);
  // Folder convention (controllers/x.ts) or file-name convention (x.controller.ts).
  const layer = (folders, suffixes) => new RegExp('(^|/)(' + folders + ')/.*\\.' + SRC + '$|\\.(' + suffixes + ')\\.' + SRC + '$', 'i');
  return {
    backend: {
      entry: be(new RegExp('^([^/]+/)?(src/)?(server|app|index|main|manage|program)\\.' + SRC + '$', 'i'), 2),
      models: be(new RegExp('(^|/)(models?|entities)/[^/]+\\.' + SRC + '$|\\.(model|entity)\\.' + SRC + '$|(^|/)schema\\.prisma$', 'i')),
      services: be(layer('services?', 'service')),
      controllers: be(layer('controllers?', 'controller')),
      routes: be(new RegExp('(^|/)(routes?|routers?)/.*\\.' + SRC + '$|\\.(routes?|router)\\.' + SRC + '$|(^|/)routes\\.' + SRC + '$', 'i')),
      middlewares: be(layer('middlewares?', 'middleware'), 2),
      dto: be(layer('dtos?|validators?|schemas?', 'dto|schema|validator'), 2),
      config: be(new RegExp('(^|/)config/[^/]+\\.' + SRC + '$', 'i'), 2),
      tests: be(new RegExp('\\.(test|spec)\\.' + SRC + '$|_test\\.' + SRC + '$|(^|/)test_[^/]+\\.py$', 'i'), 2),
      graphql: be(/schema\.(js|ts|graphql)$|(^|\/)types?\/.*\.(js|ts|py|go|cs|java|php|rb|kt)$/i, 2),
    },
    frontend: {
      components: fe(/\.component\.(ts|html|scss)$|(^|\/)components?\/.*\.(tsx|jsx|vue|svelte)$/i, 4).filter((f) => !/\.(test|spec)\./i.test(f)),
      pages: fe(/(^|\/)(pages?|views?|screens?)\/.*\.(ts|tsx|jsx|vue|svelte|html)$/i, 3),
      services: fe(/\.service\.ts$|(^|\/)(api|services?|hooks?)\/[^/]+\.(ts|tsx|js)$|(^|\/)api\.(ts|js)$/i).filter((f) => !/(^|\/)types?\//i.test(f)),
      routes: fe(/app\.routes\.ts$|routing\.module\.ts$|(^|\/)routes?\.(ts|tsx|js)$|(^|\/)router\//i, 2),
      forms: fe(/form[^/]*\.component\.ts$|(^|\/)forms?\/|Form\.(tsx|jsx|vue|svelte)$/, 2),
      styles: fe(/(^|\/)src\/(styles|index)\.(scss|css)$|theme[^/]*\.(scss|css)$|tailwind\.config\.(js|ts)$|variables\.(scss|css)$/i, 3),
      i18n: fe(/(^|\/)(i18n|locales?)\/[^/]+\.json$/i, 2),
      env: fe(/environments?\/environment[^/]*\.ts$/i, 2),
      tests: fe(/\.spec\.ts$|\.test\.(ts|tsx|jsx)$/i, 2),
    },
  };
}

function envVarNames(root) {
  const names = new Set();
  for (const f of ['.env.example', '.env.sample', '.env.template']) {
    try {
      for (const line of fs.readFileSync(path.join(root, f), 'utf8').split('\n')) {
        const m = line.match(/^\s*([A-Z][A-Z0-9_]+)\s*=/);
        if (m) names.add(m[1]);
      }
    } catch (e) {
      // Optional file.
    }
  }
  const files = walk(root, { maxDepth: 6, limit: 6000 }).filter((f) => /\.(js|ts|mjs|cjs)$/i.test(f)).slice(0, 300);
  for (const f of files) {
    try {
      const src = fs.readFileSync(f, 'utf8');
      const re = /process\.env\.([A-Z][A-Z0-9_]+)|import\.meta\.env\.([A-Z][A-Z0-9_]+)/g;
      let m;
      while ((m = re.exec(src))) names.add(m[1] || m[2]);
    } catch (e) {
      // Skip unreadable files.
    }
  }
  return Array.from(names).sort();
}

// Facts for the code-quality skill: runnable gates per package, tools with their config, CI files.
function qualityFacts(root, pkgs, pm) {
  const gates = [];
  const rootGates = new Set();
  for (const p of pkgs) {
    const isRoot = path.resolve(p.dir) === path.resolve(root);
    for (const g of GATE_SCRIPTS) {
      if (!isRoot && rootGates.has(g.gate)) continue;
      // The npm-init stub ("no test specified") is not a real gate.
      const script = g.names.find((n) => p.scripts[n] && !/no test specified/i.test(p.scripts[n]));
      if (script && isRoot) rootGates.add(g.gate);
      if (script) gates.push({ dir: rel(root, p.dir) || '.', gate: g.gate, command: (pm || 'npm') + (script === 'test' ? ' test' : ' run ' + script), runs: p.scripts[script] });
    }
  }
  const dirs = [root].concat(pkgs.map((p) => p.dir).filter((d) => d !== root));
  const tools = [];
  for (const t of QUALITY_TOOLS) {
    let config = '';
    for (const d of dirs) {
      const hit = t.files.find((f) => exists(path.join(d, f)));
      if (hit) {
        config = rel(root, path.join(d, hit));
        break;
      }
    }
    const keyed = t.key ? pkgs.find((p) => p.keys.includes(t.key)) : null;
    if (!config && keyed) config = rel(root, path.join(keyed.dir, 'package.json')) + '#' + t.key;
    if (config || pkgs.some((p) => t.deps.some((n) => p.deps[n] !== undefined))) tools.push({ name: t.name, config });
  }
  const ci = CI_CONFIGS.filter((f) => exists(path.join(root, f)));
  try {
    for (const f of fs.readdirSync(path.join(root, '.github', 'workflows')).sort()) {
      if (/\.ya?ml$/i.test(f)) ci.push('.github/workflows/' + f);
    }
  } catch (e) {
    // No workflows directory.
  }
  return { gates, tools, ci: ci.slice(0, 8) };
}

// Light read for the plugin's own code-quality skill: the gates plus the tailored skill when the repo has one.
function quality(root) {
  const pkgs = findPackages(root);
  const pm = packageManager(root);
  const tailored = '.claude/skills/code-quality/SKILL.md';
  return Object.assign({
    root: root.replace(/\\/g, '/'),
    projectName: pkgs[0] ? pkgs[0].name : path.basename(root),
    packageManager: pm,
    otherManifests: otherManifests(root),
    tailoredSkill: exists(path.join(root, tailored)) ? tailored : '',
  }, qualityFacts(root, pkgs, pm));
}

// Which layers this folder holds, and why. Signals: dependencies, other manifests, source files, sub-folder names, the folder's own name.
function detectLayers(root, pkgs, others) {
  const files = walk(root, { maxDepth: 7, limit: 8000 }).map((f) => rel(root, f));
  const count = (re) => files.filter((p) => re.test(p)).length;
  let tops = [];
  try {
    tops = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name.toLowerCase());
  } catch (e) { /* Unreadable root: no folder hints. */ }
  const name = path.basename(root).toLowerCase();
  const SRC = '(js|ts|py|go|cs|java|php|rb|kt)';
  const feDeps = Array.from(new Set([].concat.apply([], pkgs.map((p) => p.feFrameworks))));
  const beDeps = Array.from(new Set([].concat.apply([], pkgs.map((p) => p.beFrameworks))));
  const feFiles = count(/\.(tsx|jsx|vue|svelte)$|\.component\.(ts|html)$/i);
  const staticSite = count(/(^|\/)index\.html$/i) > 0 && count(/\.(css|scss)$/i) > 0;
  const beStrict = count(new RegExp('(^|/)(controllers?|migrations?|repositories|handlers|middlewares?)/.*\\.' + SRC + '$', 'i'));
  const beLoose = count(new RegExp('(^|/)(routes?|routers?|models?|entities|services?|api)/.*\\.' + SRC + '$', 'i'));
  const beEntry = count(new RegExp('^(src/)?(server|manage|program|main)\\.' + SRC + '$', 'i'));
  const otherSrc = others.length ? count(/\.(py|go|cs|java|php|rb|kt|rs)$/i) : 0;
  const feDir = tops.filter((t) => /^(frontend|front-end|client|web|ui|www)$/.test(t));
  const beDir = tops.filter((t) => /^(backend|back-end|server|api)$/.test(t));
  const feName = /(^|[-_. ])(client|frontend|front-end|front|web|ui)$/.test(name);
  const beName = /(^|[-_. ])(api|server|backend|back-end|back|service)$/.test(name);

  const fe = [];
  if (feDeps.length) fe.push('dependency: ' + feDeps.join(', '));
  if (feFiles) fe.push(feFiles + ' component files');
  else if (staticSite && !beDeps.length && !others.length) fe.push('index.html with stylesheets');
  if (feDir.length) fe.push('folder: ' + feDir.join(', '));
  if (feName) fe.push('folder name: ' + name);

  const be = [];
  if (beDeps.length) be.push('dependency: ' + beDeps.join(', '));
  if (others.length) be.push('manifest: ' + others.join(', '));
  if (beStrict) be.push(beStrict + ' files in controllers, migrations, handlers or middleware');
  if (beDir.length) be.push('folder: ' + beDir.join(', '));
  if (beName) be.push('folder name: ' + name);

  // Routes, models and services exist in frontends too, so they only count as backend code next to a backend signal.
  const beBacked = beDeps.length > 0 || others.length > 0 || beDir.length > 0 || beName;
  return {
    anyCode: count(/[.](js|ts|tsx|jsx|vue|svelte|html|py|go|cs|java|php|rb|kt|rs)$/i) > 0,
    frontend: { present: fe.length > 0, hasCode: feFiles > 0 || (fe.length > 0 && staticSite), signals: fe },
    backend: { present: be.length > 0, hasCode: beStrict > 0 || otherSrc > 0 || (beBacked && beLoose + beEntry > 0), signals: be },
  };
}

// Starter skill folder per layer, under assets/starters/.
const STARTERS = { frontend: 'frontend-design', backend: 'backend-design' };

// Per layer: 'mirror' when the folder has code to copy patterns from, 'starter' when the layer is planned but empty, null when absent.
// A folder with no signal at all gets both starters and `ask`, so the user picks.
function skillModes(layers) {
  const none = !layers.frontend.present && !layers.backend.present;
  const mode = (l) => (none ? 'starter' : !l.present ? null : l.hasCode ? 'mirror' : 'starter');
  return {
    frontend: mode(layers.frontend),
    backend: mode(layers.backend),
    ask: none,
    newProject: !layers.anyCode,
  };
}

function targetSpecs(root, tools, modes, force) {
  const wantClaude = tools === 'both' || tools === 'claude';
  const wantCopilot = tools === 'both' || tools === 'copilot';
  const specs = [];
  const add = (p, owner, when) => {
    if (when === false) return;
    const abs = path.join(root, p);
    const ex = exists(abs);
    // A file that still carries scaffold comments is an unfinished draft from a fast run: complete it in place.
    const draft = ex && /\.md$/i.test(p) && fs.readFileSync(abs, 'utf8').includes('<!-- agent-scaffold:');
    const spec = { path: p, owner, exists: ex, writeTo: ex && !force && !draft ? rel(root, generatedName(abs)) : p };
    if (draft) spec.draft = true;
    specs.push(spec);
  };
  add('AGENTS.md', 'shared');
  add('CLAUDE.md', 'claude', wantClaude);
  add('.github/copilot-instructions.md', 'copilot', wantCopilot);
  add('.claude/rules/tech-stack.md', 'shared');
  add('.claude/rules/design-notes.md', 'shared');
  add('.claude/rules/requirements.md', 'shared');
  add('.github/instructions/tech-stack.instructions.md', 'copilot', wantCopilot);
  add('.github/instructions/design-notes.instructions.md', 'copilot', wantCopilot);
  add('.github/instructions/requirements.instructions.md', 'copilot', wantCopilot);
  add('.claude/hooks/guard.js', 'shared');
  add('.claude/hooks/prompt-guard.js', 'shared');
  add('.claude/hooks/activity-logger.js', 'shared');
  add('.claude/settings.json', 'claude', wantClaude);
  add('.github/hooks/agent-guard.json', 'copilot', wantCopilot);
  for (const layer of ['frontend', 'backend']) {
    if (modes[layer] === 'mirror') add('.claude/skills/' + layer + '-skills/SKILL.md', 'shared');
    if (modes[layer] === 'starter' && STARTERS[layer]) add('.claude/skills/' + STARTERS[layer] + '/SKILL.md', 'shared');
  }
  add('.claude/skills/code-quality/SKILL.md', 'shared');
  add('.claude/agents/git-reconciler.md', 'claude', wantClaude);
  add('.github/agents/git-reconciler.agent.md', 'copilot', wantCopilot);
  return specs;
}

function detect(root, args) {
  const pkgs = findPackages(root);
  const primary = pkgs[0] || null;
  const others = otherManifests(root);
  const found = detectLayers(root, pkgs, others);
  const kind = found.frontend.present && found.backend.present ? 'fullstack' : found.frontend.present ? 'frontend' : found.backend.present ? 'backend' : 'unknown';
  const git = gitFacts(root);
  const today = new Date().toISOString().slice(0, 10);
  const pm = packageManager(root);
  const testCmd = primary && primary.scripts.test ? (pm || 'npm') + ' test' : '';
  const layers = sampleLayers(root, pkgs);
  // A layer the folder does not have offers no samples, so frontend files are never mistaken for backend ones.
  for (const side of ['frontend', 'backend']) {
    if (found[side].present || (!found.frontend.present && !found.backend.present)) continue;
    for (const k of Object.keys(layers[side])) layers[side][k] = [];
  }
  const modes = skillModes(found);
  return {
    root: root.replace(/\\/g, '/'),
    projectName: primary ? primary.name : path.basename(root),
    kind,
    outerRepo: outerRepo(root),
    skillModes: modes,
    layerSignals: { frontend: found.frontend.signals, backend: found.backend.signals },
    packageManager: pm,
    packages: pkgs.map((p) => ({ dir: rel(root, p.dir) || '.', name: p.name, kind: p.kind, feFrameworks: p.feFrameworks, beFrameworks: p.beFrameworks, scripts: p.scripts, deps: p.deps })),
    otherManifests: others,
    git,
    repoAllowlist: git.remotes.length ? git.remotes.join(', ') : '<REPO_ALLOWLIST>',
    registryHost: registryHost(root),
    testCommand: testCmd,
    quality: qualityFacts(root, pkgs, pm),
    date: today,
    envVarNames: envVarNames(root),
    docs: docCandidates(root),
    layers,
    targets: targetSpecs(root, args.tools, modes, args.force),
  };
}

function writeTarget(root, relPath, content, args, results) {
  const abs = path.join(root, relPath);
  const ex = exists(abs);
  let action = 'written';
  let dest = abs;
  if (ex) {
    const current = fs.readFileSync(abs, 'utf8');
    if (current === content) action = 'unchanged';
    else if (!args.force) {
      dest = generatedName(abs);
      action = 'generated';
    } else action = 'overwritten';
  }
  if (!args.dryRun && action !== 'unchanged') {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
  }
  results.push({ target: relPath, action: args.dryRun && action !== 'unchanged' ? 'dry-run:' + action : action, wroteTo: rel(root, dest) });
}

function unionArray(a, b) {
  const seen = new Set((a || []).map((x) => JSON.stringify(x)));
  const out = (a || []).slice();
  for (const x of b || []) {
    const k = JSON.stringify(x);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(x);
    }
  }
  return out;
}

// Extra plugins a repo can opt into with --with <name>; declared in repo settings so each tool offers them, never installed here.
const OPTIONAL_PLUGINS = {
  caveman: { id: 'caveman@caveman', marketplace: 'caveman', source: { source: 'github', repo: 'JuliusBrussee/caveman' } },
};

function wantedPlugins(args) {
  const names = String(args.with || '').split(',').map((n) => n.trim()).filter(Boolean);
  for (const n of names) {
    if (!OPTIONAL_PLUGINS[n]) throw new Error('unknown --with plugin: ' + n + '. Available: ' + Object.keys(OPTIONAL_PLUGINS).join(', '));
  }
  return names.map((n) => OPTIONAL_PLUGINS[n]);
}

function declarePlugins(settings, plugins) {
  for (const p of plugins) {
    settings.extraKnownMarketplaces = settings.extraKnownMarketplaces || {};
    if (!settings.extraKnownMarketplaces[p.marketplace]) settings.extraKnownMarketplaces[p.marketplace] = { source: p.source };
    settings.enabledPlugins = settings.enabledPlugins || {};
    if (settings.enabledPlugins[p.id] === undefined) settings.enabledPlugins[p.id] = true;
  }
}

// Copilot reads repo plugin defaults from .github/copilot/settings.json; merge, never replace.
function mergeCopilotPlugins(root, args, results) {
  const plugins = wantedPlugins(args);
  if (!plugins.length) return;
  const relPath = '.github/copilot/settings.json';
  const abs = path.join(root, relPath);
  const had = exists(abs);
  const current = had ? readJson(abs) : {};
  if (!current) {
    results.push({ target: relPath, action: 'skipped', wroteTo: relPath, note: 'existing file is not valid JSON; add enabledPlugins by hand' });
    return;
  }
  const merged = JSON.parse(JSON.stringify(current));
  declarePlugins(merged, plugins);
  const text = JSON.stringify(merged, null, 2) + '\n';
  if (had && fs.readFileSync(abs, 'utf8') === text) {
    results.push({ target: relPath, action: 'unchanged', wroteTo: relPath });
    return;
  }
  if (!args.dryRun) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, text);
  }
  results.push({ target: relPath, action: (args.dryRun ? 'dry-run:' : '') + (had ? 'merged' : 'written'), wroteTo: relPath });
}

function mergeSettings(root, args, results) {
  const fragment = readJson(path.join(ASSETS, 'hooks', 'claude.settings.fragment.json'));
  const relPath = '.claude/settings.json';
  const abs = path.join(root, relPath);
  let current = {};
  const had = exists(abs);
  if (had) {
    current = readJson(abs);
    if (!current) {
      writeTarget(root, relPath, JSON.stringify(fragment, null, 2) + '\n', Object.assign({}, args, { force: false }), results);
      results[results.length - 1].note = 'existing settings.json is not valid JSON; fragment written beside it';
      return;
    }
  }
  const merged = JSON.parse(JSON.stringify(current));
  merged.permissions = merged.permissions || {};
  for (const key of ['deny', 'ask']) merged.permissions[key] = unionArray(merged.permissions[key], fragment.permissions[key]);
  merged.hooks = merged.hooks || {};
  for (const event of Object.keys(fragment.hooks)) merged.hooks[event] = unionArray(merged.hooks[event], fragment.hooks[event]);
  declarePlugins(merged, wantedPlugins(args));
  const content = JSON.stringify(merged, null, 2) + '\n';
  const before = had ? fs.readFileSync(abs, 'utf8') : '';
  if (before === content) {
    results.push({ target: relPath, action: 'unchanged', wroteTo: relPath });
    return;
  }
  if (!args.dryRun) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  results.push({ target: relPath, action: (args.dryRun ? 'dry-run:' : '') + (had ? 'merged' : 'written'), wroteTo: relPath });
}

function hooks(root, args) {
  const results = [];
  const wantClaude = args.tools === 'both' || args.tools === 'claude';
  const wantCopilot = args.tools === 'both' || args.tools === 'copilot';
  for (const f of ['guard.js', 'prompt-guard.js', 'activity-logger.js']) {
    writeTarget(root, '.claude/hooks/' + f, fs.readFileSync(path.join(ASSETS, 'hooks', f), 'utf8'), args, results);
  }
  if (wantClaude) mergeSettings(root, args, results);
  if (wantCopilot) mergeCopilotPlugins(root, args, results);
  if (wantCopilot) writeTarget(root, '.github/hooks/agent-guard.json', fs.readFileSync(path.join(ASSETS, 'hooks', 'copilot.hooks.json'), 'utf8'), args, results);
  const logDir = path.join(root, 'docs', 'activity-log');
  if (!exists(logDir)) {
    if (!args.dryRun) fs.mkdirSync(logDir, { recursive: true });
    results.push({ target: 'docs/activity-log/', action: (args.dryRun ? 'dry-run:' : '') + 'created', wroteTo: 'docs/activity-log/' });
  }
  return results;
}

function fillVars(text, vars) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
}

function mechanicalVars(d, overrides) {
  const skillsList = [];
  const m = d.skillModes;
  if (m.frontend === 'mirror') skillsList.push('- `.claude/skills/frontend-skills/SKILL.md` - how to add components, pages, services, forms in this repo.');
  if (m.backend === 'mirror') skillsList.push('- `.claude/skills/backend-skills/SKILL.md` - how to add models, services, controllers, routes in this repo.');
  for (const layer of ['frontend', 'backend']) {
    if (m[layer] === 'starter' && STARTERS[layer]) skillsList.push('- `.claude/skills/' + STARTERS[layer] + '/SKILL.md` - starter ' + layer + ' guidance for a new codebase; re-run the scaffold once there is code to get a skill mirrored from it.');
  }
  skillsList.push('- `.claude/skills/code-quality/SKILL.md` - quality gates (lint, format, typecheck, test, build), review checklist and refactor rules for this repo.');
  const pm = d.packageManager || 'npm';
  const scripts = d.packages[0] ? Object.entries(d.packages[0].scripts).map((kv) => pm + ' run ' + kv[0] + '    # ' + kv[1]).join('\n') : '';
  // Gates grouped by package; the directory heading only appears when more than one package has gates.
  const q = d.quality;
  const manyDirs = new Set(q.gates.map((g) => g.dir)).size > 1;
  const gateLines = [];
  q.gates.forEach((g, i) => {
    if (manyDirs && (i === 0 || q.gates[i - 1].dir !== g.dir)) gateLines.push('# in ' + (g.dir === '.' ? 'the repo root' : g.dir));
    gateLines.push(g.command + '    # ' + g.gate + ': ' + g.runs);
  });
  return Object.assign({
    PROJECT_NAME: d.projectName,
    PROJECT_KIND: d.kind,
    REPO_ALLOWLIST: d.repoAllowlist,
    REGISTRY_HOST: d.registryHost,
    DATE: d.date,
    DEFAULT_BRANCH: d.git.defaultBranch || 'main',
    TEST_CMD: d.testCommand || '(no test script found)',
    PACKAGE_MANAGER: pm,
    SCRIPTS: scripts,
    ENV_VARS: d.envVarNames.length ? d.envVarNames.map((n) => '- `' + n + '`').join('\n') : '- (none detected)',
    QUALITY_GATES: gateLines.length ? gateLines.join('\n') : '# none detected - add the lint, format, typecheck, test and build commands this repo uses',
    QUALITY_TOOLS: q.tools.length ? q.tools.map((t) => '- ' + t.name + ': ' + (t.config ? '`' + t.config + '`' : 'dependency only, no config file found')).join('\n') : '- (none detected)',
    CI_FILES: q.ci.length ? q.ci.map((f) => '- `' + f + '`').join('\n') : '- (none detected)',
    RULES_IMPORTS: ['@.claude/rules/tech-stack.md', '@.claude/rules/requirements.md'].join('\n'),
    SKILLS_LIST: skillsList.join('\n') || '- (none generated)',
    AGENTS_LIST: '- `git-reconciler` - merge conflicts, diverged branches, PR mergeability via git + gh. Claude: `.claude/agents/git-reconciler.md`; Copilot: `.github/agents/git-reconciler.agent.md`.',
    HOOKS_SUMMARY: [
      '- Deny: reading, editing or writing `.env*` (except `.env.example`), keys, `.npmrc`, `secrets/`, `credentials*`; writing connection strings or API tokens; `git push --force`, `reset --hard`, history rewrite, `--no-verify`; `rm -r*`, `Remove-Item -Recurse`, `dd`, `mkfs`; database drops and unfiltered mass deletes.',
      '- Ask: plain `rm`/`del`/`Remove-Item`, `git branch -D`, `git clean`, `git checkout --`, `git restore`, `git rm`, `git add -A`, stash drop, remote branch delete, `aws s3 rm`, filtered mass DB writes, DB shells, env dumps.',
      '- Scripts: `.claude/hooks/guard.js` (decision), `.claude/hooks/prompt-guard.js` (reminder), `.claude/hooks/activity-logger.js` (writes `docs/activity-log/`).',
      '- Claude Code wiring: `.claude/settings.json` (permissions.deny / permissions.ask run before hooks). Copilot CLI wiring: `.github/hooks/agent-guard.json` (start `copilot` from this folder).',
    ].join('\n'),
  }, overrides || {});
}

function agents(root, args) {
  const d = detect(root, args);
  const vars = mechanicalVars(d, args.vars);
  const results = [];
  const wantClaude = args.tools === 'both' || args.tools === 'claude';
  const wantCopilot = args.tools === 'both' || args.tools === 'copilot';
  if (wantClaude) writeTarget(root, '.claude/agents/git-reconciler.md', fillVars(fs.readFileSync(path.join(ASSETS, 'templates', 'git-reconciler.claude.md'), 'utf8'), vars), args, results);
  if (wantCopilot) writeTarget(root, '.github/agents/git-reconciler.agent.md', fillVars(fs.readFileSync(path.join(ASSETS, 'templates', 'git-reconciler.copilot.agent.md'), 'utf8'), vars), args, results);
  return results;
}

// Mirror .claude/rules/*.md into .github/instructions/*.instructions.md with applyTo.
function mirror(root, args) {
  const d = detect(root, args);
  const rulesDir = path.join(root, '.claude', 'rules');
  const results = [];
  if (!exists(rulesDir)) return [{ target: '.claude/rules', action: 'missing', wroteTo: '' }];
  const applyToFor = (name) => {
    if (/design-notes/i.test(name)) {
      if (d.kind === 'frontend') return '**/*.{ts,tsx,jsx,js,vue,svelte,html,scss,css}';
      if (d.kind === 'backend') return '**/*.{js,ts,html,css}';
      return '**/*.{ts,tsx,jsx,js,vue,svelte,html,scss,css}';
    }
    return '**';
  };
  for (const f of fs.readdirSync(rulesDir)) {
    if (!/\.md$/i.test(f) || /\.generated\.md$/i.test(f)) continue;
    const body = fs.readFileSync(path.join(rulesDir, f), 'utf8').replace(/^---[\s\S]*?---\s*/, '');
    const name = f.replace(/\.md$/i, '');
    const content = '---\napplyTo: "' + applyToFor(name) + '"\n---\n<!-- Generated from .claude/rules/' + f + ' by agent-scaffold. Edit the source, then re-run: scaffold.js mirror -->\n\n' + body;
    const target = '.github/instructions/' + name + '.instructions.md';
    let own = false;
    try {
      own = fs.readFileSync(path.join(root, target), 'utf8').includes('<!-- Generated from .claude/rules/');
    } catch (e) {
      // Not there yet.
    }
    writeTarget(root, target, content, own ? Object.assign({}, args, { force: true }) : args, results);
  }
  return results;
}

function fill(templateName, root, args) {
  const d = detect(root, args);
  const vars = mechanicalVars(d, args.vars);
  const p = path.join(ASSETS, 'templates', templateName);
  if (!exists(p)) throw new Error('template not found: ' + templateName + '. Available: ' + fs.readdirSync(path.join(ASSETS, 'templates')).join(', '));
  return fillVars(fs.readFileSync(p, 'utf8'), vars);
}

// Fast path: everything the script can do without analysis, in one call. Content files are written as filled drafts.
function init(root, args) {
  const d = detect(root, args);
  const wantClaude = args.tools === 'both' || args.tools === 'claude';
  const wantCopilot = args.tools === 'both' || args.tools === 'copilot';
  const results = hooks(root, args).concat(agents(root, args), starters(root, args));
  const drafts = [
    ['tech-stack.md.tpl', '.claude/rules/tech-stack.md', true],
    ['design-notes.md.tpl', '.claude/rules/design-notes.md', true],
    ['requirements.md.tpl', '.claude/rules/requirements.md', true],
    ['code-quality.SKILL.md.tpl', '.claude/skills/code-quality/SKILL.md', true],
    ['frontend-skills.SKILL.md.tpl', '.claude/skills/frontend-skills/SKILL.md', d.skillModes.frontend === 'mirror'],
    ['backend-skills.SKILL.md.tpl', '.claude/skills/backend-skills/SKILL.md', d.skillModes.backend === 'mirror'],
    ['AGENTS.md.tpl', 'AGENTS.md', true],
    ['CLAUDE.md.tpl', 'CLAUDE.md', wantClaude],
    ['copilot-instructions.md.tpl', '.github/copilot-instructions.md', wantCopilot],
  ];
  for (const row of drafts) {
    if (row[2]) writeTarget(root, row[1], fill(row[0], root, args), args, results);
  }
  return wantCopilot && !args.dryRun ? results.concat(mirror(root, args)) : results;
}

// Copy the bundled starter skill (every file, licence included) for each layer that has no code yet.
function starters(root, args) {
  const d = detect(root, args);
  const only = args.layers ? String(args.layers).split(',') : ['frontend', 'backend'];
  const results = [];
  for (const layer of only) {
    const name = STARTERS[layer];
    if (d.skillModes[layer] !== 'starter' || !name) continue;
    const src = path.join(ASSETS, 'starters', name);
    for (const f of fs.readdirSync(src).sort()) {
      writeTarget(root, '.claude/skills/' + name + '/' + f, fs.readFileSync(path.join(src, f), 'utf8'), args, results);
    }
  }
  return results;
}

function write(root, relTarget, args) {
  if (!args.from) throw new Error('write requires --from <file>');
  if (!relTarget) throw new Error('write requires a relative target path');
  const results = [];
  writeTarget(root, relTarget, fs.readFileSync(path.resolve(args.from), 'utf8'), args, results);
  return results;
}

function report(root, args) {
  const d = detect(root, Object.assign({}, args, { force: true }));
  const lines = ['# agent-scaffold report for ' + d.projectName + ' (' + d.kind + ')', ''];
  for (const t of d.targets) {
    const gen = path.join(root, generatedName(t.path));
    const mark = t.exists ? 'x' : ' ';
    const extra = exists(gen) ? '  <- merge pending: ' + rel(root, gen) : '';
    lines.push('- [' + mark + '] ' + t.path + ' (' + t.owner + ')' + extra);
  }
  const settings = readJson(path.join(root, '.claude', 'settings.json'));
  const hasGuard = !!(settings && settings.hooks && settings.hooks.PreToolUse && JSON.stringify(settings.hooks.PreToolUse).includes('guard.js'));
  lines.push('', '- Claude PreToolUse guard wired: ' + (hasGuard ? 'yes' : 'no'));
  const copilotHooks = readJson(path.join(root, '.github', 'hooks', 'agent-guard.json'));
  lines.push('- Copilot preToolUse guard wired: ' + (copilotHooks && copilotHooks.hooks && copilotHooks.hooks.preToolUse ? 'yes' : 'no'));
  lines.push('- Activity log dir: ' + (exists(path.join(root, 'docs', 'activity-log')) ? 'present' : 'missing'));
  lines.push('- Git remotes: ' + (d.git.remotes.length ? d.git.remotes.join(', ') : 'none (REPO_ALLOWLIST placeholder left for you to fill)'));
  return lines.join('\n');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  try {
    if (cmd === 'detect') {
      process.stdout.write(JSON.stringify(detect(resolveRoot(args._[1]), args), null, 2) + '\n');
    } else if (cmd === 'hooks') {
      process.stdout.write(JSON.stringify(hooks(resolveRoot(args._[1]), args), null, 2) + '\n');
    } else if (cmd === 'agents') {
      process.stdout.write(JSON.stringify(agents(resolveRoot(args._[1]), args), null, 2) + '\n');
    } else if (cmd === 'mirror') {
      process.stdout.write(JSON.stringify(mirror(resolveRoot(args._[1]), args), null, 2) + '\n');
    } else if (cmd === 'fill') {
      process.stdout.write(fill(args._[1], resolveRoot(args._[2]), args));
    } else if (cmd === 'write') {
      process.stdout.write(JSON.stringify(write(resolveRoot(args._[1]), args._[2], args), null, 2) + '\n');
    } else if (cmd === 'report') {
      process.stdout.write(report(resolveRoot(args._[1]), args) + '\n');
    } else if (cmd === 'init') {
      process.stdout.write(JSON.stringify(init(resolveRoot(args._[1]), args), null, 2) + '\n');
    } else if (cmd === 'starters') {
      process.stdout.write(JSON.stringify(starters(resolveRoot(args._[1]), args), null, 2) + '\n');
    } else if (cmd === 'quality') {
      process.stdout.write(JSON.stringify(quality(resolveRoot(args._[1])), null, 2) + '\n');
    } else {
      process.stderr.write('usage: scaffold.js <detect|init|hooks|agents|mirror|fill|write|report|quality|starters> ... (see file header)\n');
      process.exit(1);
    }
  } catch (e) {
    process.stderr.write('scaffold.js error: ' + e.message + '\n');
    process.exit(1);
  }
}

main();
