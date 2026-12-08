#!/usr/bin/env node
/**
 * Writes the project's settings page and opens it in the browser.
 *
 *   node <plugin root>/skills/config/scripts/settings-page.mjs [--project=<root>] [--no-open]
 *
 * Reads `.maister/config.yml` and `.maister/workflows/development.overlay.yml`
 * as they are now, and writes one self-contained HTML file into a fresh
 * `.maister/scratch/settings-page-*` folder (git never sees it): the family's
 * look (`family.css` and `family.js` inlined), both files' text and owned
 * values, the agents and the engine's tables as data, and `lib/settings-edit.mjs`
 * as the page's one module script. Nothing is fetched, no server runs; the page
 * saves through the browser's own folder access, or hands back the files' text.
 *
 * Prints one JSON line: `{ok: true, page, opened, reason}` — `opened` false
 * with the `reason` when the browser could not be started or opening is turned
 * off (`--no-open`, or `MAISTER_NO_OPEN`) — or `{ok: false, error}` with exit
 * 1 when the project has no `.maister` folder or the page cannot be written.
 *
 * `node:` builtins and the plugin's own modules only, Node >= 20.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parseDefinition } from '../../workflow-engine/scripts/lib/definition.mjs';
import { DEPTHS, EFFORTS, OMIT, expandDepth, resolveAgent } from '../../workflow-engine/scripts/lib/subagents.mjs';
import { REVIEWER_STEMS } from '../../workflow-engine/scripts/lib/workflow-config.mjs';
import { scratchDir } from '../../workflow-engine/scripts/lib/scratch-dir.mjs';
import { openFile, optedOut } from '../../../lib/open-file.mjs';
import { readSettings, renderBody, escapeHtml } from './lib/settings-edit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.resolve(HERE, '../../..');
const ASSETS = path.join(PLUGIN, 'skills/orchestrator-framework/assets');
const EDITOR = path.join(HERE, 'lib/settings-edit.mjs');

/**
 * Claude Code's model aliases, as `subagents.mjs` judges a `claude` cell and a
 * pinned `model` (its `CLAUDE_ALIASES`, which it does not export): keep the two
 * in step.
 */
const CLAUDE_MODELS = ['haiku', 'sonnet', 'opus', 'fable'];

/** The two values `mockup_format` takes, as the freeze records it (`state.mjs`). */
const MOCKUP_FORMATS = ['html', 'ascii'];

/** The rows the agents table shows first, in this order; the rest follow by name. */
const FIRST_AGENTS = ['task-classifier', 'gap-analyzer', 'specification-creator', 'task-group-implementer', 'verification-runner'];

/** A short line under each agent's name; an agent not listed gets the first clause of its description. */
const AGENT_HINTS = {
  Explore: 'The codebase scouts dev-flow-lite starts',
  'ascii-mockup-generator': 'Draws mockups as terminal text',
  'bottleneck-analyzer': 'Finds performance bottlenecks in the code',
  'code-risk-review': 'Reviews the change for bugs and risks',
  'codebase-analysis-reporter': 'Merges the scouts’ findings into one report',
  'docs-operator': 'Keeps the project’s docs and standards',
  'explainer-writer': 'Writes the explainer pages',
  'gap-analyzer': 'Reads the code and finds what is missing',
  'grounding-pack-builder': 'Collects the project’s look for mockups',
  'html-companion-writer': 'Draws a document’s page',
  'implementation-planner': 'Splits the work into task groups',
  'implementation-runner': 'Runs the task groups wave by wave',
  'project-analyzer': 'Reads a project when it is set up',
  'question-reader': 'Second reader for a workflow question',
  'simplicity-review': 'Looks for complexity the project does not need',
  'spec-auditor': 'Checks the specification before building',
  'spec-conformance-review': 'Checks the code against the specification',
  'specification-creator': 'Writes the specification and the plan',
  'standards-scanner': 'Finds the project’s coding standards',
  'task-classifier': 'Picks the workflow for a task',
  'task-group-implementer': 'Writes the code, one group each',
  'test-suite-runner': 'Runs the full test suite',
  'verification-runner': 'Runs the tests and the reviewers',
};

/** The engine's tables the page judges and explains with, read from its own modules. */
export async function engineFacts() {
  return {
    reviewers: [...REVIEWER_STEMS],
    efforts: [...EFFORTS],
    models: [...CLAUDE_MODELS],
    mockupFormats: [...MOCKUP_FORMATS],
    maxGroups: { min: 1, max: 20, default: 4 },
    maxRechecks: { min: 0, max: 10, default: 2 },
    recheckScope: { values: ['failing', 'full'], default: 'failing' },
  };
}

/** The names the agents table gives a model. */
const MODEL_NAMES = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus', fable: 'Fable' };

/**
 * What each agent runs on with no pin of its own, on Claude Code, for every
 * depth and every strongest model the page can set: `{depth: {deep: {agent:
 * text}}}`, each answer the engine's own `resolveAgent` over the project's
 * block with that depth and that deep cell. An agent's own `model` pin is left
 * out, since the table shows it beside the default; an entry left with no
 * other pick drops out too. Every other part of the block stays as the file
 * has it, as the page never changes it.
 */
function agentDefaults(fileBlock, agents, facts) {
  const own = {};
  for (const [name, entry] of Object.entries(isMap(fileBlock.agents) ? fileBlock.agents : {})) {
    if (!isMap(entry)) continue;
    const { model: _pin, ...rest } = entry;
    if (['tier', 'preset', 'choose'].some(key => rest[key] !== undefined)) own[name] = rest;
  }
  const tiers = isMap(fileBlock.tiers) ? fileBlock.tiers : {};
  const table = {};
  for (const depth of Object.keys(DEPTHS)) {
    table[depth] = {};
    for (const deep of [...facts.models, 'inherit']) {
      const block = expandDepth({
        ...fileBlock,
        depth: Number(depth),
        agents: own,
        tiers: { ...tiers, deep: { ...(isMap(tiers.deep) ? tiers.deep : {}), claude: deep } },
      }).block;
      table[depth][deep] = Object.fromEntries(agents.map(({ name }) => {
        const answer = resolveAgent(name, { block, host: 'claude' });
        // a `choose: by-plan-tier` entry answers with its unassessed rung; the plan picks the real one
        if (/, unassessed: /.test(answer.source)) return [name, 'by plan tier'];
        return [name, answer.model === OMIT ? "the session's model" : MODEL_NAMES[answer.model] ?? answer.model];
      }));
    }
  }
  return table;
}

function isMap(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** One value's text as the engine's reader reads it; '' is null. */
function parseValue(raw) {
  if (raw === '' || raw === null) return null;
  const parsed = parseDefinition(`v: ${raw}\n`, 'settings');
  return parsed.doc === null ? undefined : parsed.doc.v;
}

/** The project's own `subagents` block, unexpanded, cut out as the engine cuts it; {} when absent or unreadable. */
function ownSubagents(text) {
  if (!text) return {};
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex(line => /^subagents\s*:/.test(line));
  if (start < 0) return {};
  let end = start + 1;
  while (end < lines.length && (lines[end].trim() === '' || /^\s/.test(lines[end]) || lines[end].startsWith('#'))) end++;
  const parsed = parseDefinition(lines.slice(start, end).join('\n'), 'config.yml');
  const block = parsed.doc?.subagents;
  return block && typeof block === 'object' && !Array.isArray(block) ? block : {};
}

/** The agents the table lists: the plugin's, `Explore`, and any the project names itself. */
function agentsOf(fileBlock) {
  const names = new Set(['Explore']);
  const dir = path.join(PLUGIN, 'agents');
  const hints = {};
  for (const entry of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!entry.endsWith('.md')) continue;
    const name = entry.slice(0, -3);
    names.add(name);
    const text = fs.readFileSync(path.join(dir, entry), 'utf8');
    const match = /^description:\s*"?([^\n"]*)/m.exec(text);
    if (match) hints[name] = firstClause(match[1]);
  }
  const own = fileBlock.agents && typeof fileBlock.agents === 'object' ? Object.keys(fileBlock.agents) : [];
  for (const name of own) names.add(name);
  const rest = [...names].filter(name => !FIRST_AGENTS.includes(name)).sort((a, b) => a.localeCompare(b));
  return [...FIRST_AGENTS.filter(name => names.has(name)), ...rest].map(name => ({
    name,
    label: name === 'Explore' ? 'Explore' : name.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()),
    hint: AGENT_HINTS[name] ?? hints[name] ?? 'An agent the project names',
  }));
}

function firstClause(text) {
  const clause = text.split(/(?<=[.;:—])\s/)[0].replace(/[.;:—]\s*$/, '').trim();
  return clause.length <= 60 ? clause : `${clause.slice(0, clause.lastIndexOf(' ', 57))}…`;
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/** The page's model from both files' text, as the page embeds it. */
export function buildModel({ config, overlay, facts, project, scratch = null }) {
  const strip = text => (text === null ? { text: null, bom: false } : { text: text.replace(/^﻿/, ''), bom: text.startsWith('﻿') });
  const c = strip(config);
  const o = strip(overlay);
  const fileBlock = ownSubagents(c.text);
  const agents = agentsOf(fileBlock);
  const defaults = agentDefaults(fileBlock, agents, facts);
  const model = readSettings({ config: c.text, overlay: o.text }, { parseValue, facts, agents, defaults, project });
  model.files.config.bom = c.bom;
  model.files.overlay.bom = o.bom;
  // the page's own folder under `.maister/scratch`, so a save can tell this project's `.maister` from another's
  model.scratch = scratch;
  return model;
}

/** The whole page: the family's look, the body, the data, the family's script and the page's module. */
export function pageHtml(model) {
  const css = fs.readFileSync(path.join(ASSETS, 'family.css'), 'utf8').replace(/\r\n?/g, '\n');
  const js = fs.readFileSync(path.join(ASSETS, 'family.js'), 'utf8').replace(/\r\n?/g, '\n');
  const editor = fs.readFileSync(EDITOR, 'utf8').replace(/\r\n?/g, '\n');
  const data = JSON.stringify(model).replace(/</g, '\\u003c');
  const noScriptEnd = text => text.replace(/<\/script/gi, '<\\/script');
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>Settings · ${escapeHtml(model.project)} · dev-flow-lite</title>`,
    `<style>\n${css.replace(/<\/style/gi, '<\\/style')}</style>`,
    '</head>',
    '<body class="fam cfg-page" data-fam-name="Settings" data-fam-title="dev-flow-lite">',
    renderBody(model),
    `<script type="application/json" id="cfg-data">${data}</script>`,
    `<script>\n${noScriptEnd(js)}</script>`,
    `<script type="module">\n${noScriptEnd(editor)}\nbootSettingsPage();\n</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** Writes the page for the project at `root`: `{ok, page}` or `{ok: false, error}`. */
export async function writeSettingsPage(root) {
  const maister = path.join(root, '.maister');
  if (!fs.existsSync(maister) || !fs.statSync(maister).isDirectory()) {
    return { ok: false, error: `${root} has no .maister folder, so there are no settings to show: /dev-flow-lite:init sets a project up` };
  }
  const made = scratchDir({ label: 'settings-page', root });
  if (!made.ok) return { ok: false, error: made.errors.map(error => error.message).join('; ') };
  const model = buildModel({
    config: readText(path.join(maister, 'config.yml')),
    overlay: readText(path.join(maister, 'workflows', 'development.overlay.yml')),
    facts: await engineFacts(),
    project: path.basename(path.resolve(root)),
    scratch: path.basename(made.path),
  });
  const page = path.join(made.path, 'settings.html');
  fs.writeFileSync(page, pageHtml(model));
  return { ok: true, page };
}

async function main(argv) {
  const flag = name => argv.find(arg => arg === `--${name}` || arg.startsWith(`--${name}=`));
  const projectFlag = flag('project');
  const root = path.resolve(projectFlag && projectFlag.includes('=') ? projectFlag.slice(projectFlag.indexOf('=') + 1) : process.env.CLAUDE_PROJECT_DIR || process.cwd());
  let result;
  try {
    result = await writeSettingsPage(root);
  } catch (err) {
    result = { ok: false, error: err.message };
  }
  if (!result.ok) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
    process.exitCode = 1;
    return;
  }
  let reason = null;
  if (flag('no-open')) reason = 'opening is turned off by --no-open';
  else if (optedOut()) reason = 'opening is turned off by MAISTER_NO_OPEN';
  else reason = await openFile(result.page);
  process.stdout.write(`${JSON.stringify({ ok: true, page: result.page, opened: reason === null, reason })}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main(process.argv.slice(2));
}
