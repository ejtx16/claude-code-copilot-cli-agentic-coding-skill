#!/usr/bin/env node
/*
 * rebrand.js - white-label this plugin.
 *
 *   node scripts/rebrand.js --name acme-kit --owner "Acme Corp" --repo acme/acme-kit
 *   node scripts/rebrand.js --name acme-kit --dry-run
 *
 * Options (each one is optional, an option left out keeps its current value):
 *   --name <kebab-case>     plugin and marketplace name, also the command prefix (/<name>:agent-scaffold)
 *   --owner <text>          author / owner shown in the manifests
 *   --repo <owner/repo|url> where people install from (used in the README commands)
 *   --copyright <text>      copyright holder in LICENSE
 *   --overview <url|none>   link to a plain-English overview page; "none" removes the line from the README
 *   --dry-run               list the files that would change, write nothing
 *
 * The current values live in brand.json. The script replaces them in every text file, then updates brand.json.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BRAND_FILE = path.join(ROOT, 'brand.json');
const FIELDS = ['name', 'owner', 'repo', 'copyright', 'overview'];
const TEXT_EXT = new Set(['.json', '.md', '.tpl', '.js', '.txt', '.yml', '.yaml', '']);
const SKIP_DIRS = new Set(['.git', 'node_modules']);
// Third-party content and the files this script owns are never rewritten.
const SKIP_PATHS = ['skills/agent-scaffold/assets/starters/frontend-design/', 'scripts/rebrand.js', 'brand.json'];

function parseArgs(argv) {
  const out = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--') && FIELDS.includes(a.slice(2))) {
      if (i + 1 >= argv.length) fail('missing value for ' + a);
      out[a.slice(2)] = argv[++i];
    } else fail('unknown option: ' + a);
  }
  return out;
}

function fail(msg) {
  console.error('rebrand: ' + msg);
  process.exit(1);
}

function walk(dir, files) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(full, files);
    } else if (TEXT_EXT.has(path.extname(e.name).toLowerCase())) {
      files.push(full);
    }
  }
  return files;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const args = parseArgs(process.argv.slice(2));
const brand = JSON.parse(fs.readFileSync(BRAND_FILE, 'utf8'));
const next = Object.assign({}, brand);
for (const f of FIELDS) if (args[f] !== undefined) next[f] = args[f].trim();
if (next.overview.toLowerCase() === 'none') next.overview = '';

if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(next.name)) fail('--name must be kebab-case (letters, digits, hyphens), got "' + next.name + '"');
if (!next.owner) fail('--owner must not be empty');
if (!next.repo || /\s/.test(next.repo)) fail('--repo must be owner/repo or a git URL without spaces');
if (!next.copyright) fail('--copyright must not be empty');

// One pass over each file, longest value first, so a new value that contains an old one is not replaced twice.
// Unchanged values stay in the list: that keeps a name inside the repo URL from being renamed on its own.
const pairs = FIELDS
  .filter((f) => brand[f] && next[f])
  .map((f) => [brand[f], next[f]])
  .sort((a, b) => b[0].length - a[0].length);
const map = new Map(pairs);
const re = pairs.length ? new RegExp(pairs.map((p) => escapeRe(p[0])).join('|'), 'g') : null;
const dropOverview = Boolean(brand.overview) && !next.overview;

const changed = [];
for (const file of walk(ROOT, [])) {
  const relPath = path.relative(ROOT, file).split(path.sep).join('/');
  if (SKIP_PATHS.some((p) => relPath === p || relPath.startsWith(p))) continue;
  const before = fs.readFileSync(file, 'utf8');
  let after = before;
  if (dropOverview) after = after.split('\n').filter((line) => !line.includes(brand.overview)).join('\n').replace(/\n{3,}/g, '\n\n');
  if (re) after = after.replace(re, (m) => map.get(m));
  if (after === before) continue;
  changed.push(relPath);
  if (!args.dryRun) fs.writeFileSync(file, after);
}

if (JSON.stringify(next) !== JSON.stringify(brand)) {
  changed.push('brand.json');
  if (!args.dryRun) fs.writeFileSync(BRAND_FILE, JSON.stringify(next, null, 2) + '\n');
}

if (!changed.length) {
  console.log('Nothing to change.');
} else {
  console.log((args.dryRun ? 'Would change ' : 'Changed ') + changed.length + ' file(s):');
  for (const c of changed) console.log('  ' + c);
  if (!args.dryRun) console.log('\nNow run: node skills/agent-scaffold/scripts/verify.js --self');
}
if (brand.name !== next.name) console.log('\nCommands are now /' + next.name + ':agent-scaffold and /' + next.name + ':code-quality; install id is ' + next.name + '@' + next.name + '.');
