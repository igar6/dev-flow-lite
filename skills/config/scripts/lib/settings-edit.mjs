/**
 * The settings page's logic: the line editor that writes `.maister/config.yml`
 * and the development overlay, the page's checks of each value, and the page
 * itself — its markup, its form and its save.
 *
 * Why one file. The page is a single self-contained HTML file with no build
 * step and no server: `settings-page.mjs` inlines this module whole as the
 * page's one module script, and node checks import the same file. So it imports
 * nothing and touches `document` and `window` only inside `bootSettingsPage`.
 * Everything the engine knows — the reviewers, the efforts, the depth table,
 * the shipped ladder — arrives as `model.facts`, built by the generator from
 * the engine's own modules, so the page's checks never drift from them.
 *
 * The line editor's contract. It owns a fixed set of paths (`CONFIG_PATHS`,
 * `OVERLAY_PATHS`) and edits only their lines: every other line, comment and
 * key stays byte for byte, line endings included. A value is written
 * flow-style on its key's line, any comment after it kept. A value set back to
 * its default removes its line, and a parent mapping left with no key is
 * removed after it. An owned value written as a block, with an anchor, a tag
 * or over several lines — or under a parent written flow-style — is read-only:
 * the page shows it and never writes it. A setting nobody changed is never
 * touched, so an unchanged page writes both files exactly as they were.
 *
 * The overlay's rule: `disable` is never written without the `tune` its
 * removal needs, and an overlay left with only `extends` and `version` is
 * deleted.
 *
 * Zero dependencies, no imports; runs in Node >= 20 and in a current browser.
 */

// ---------------------------------------------------------------------------
// the owned paths
// ---------------------------------------------------------------------------

/** The settings this page owns in `config.yml`, by the path of their key. */
export const CONFIG_PATHS = Object.freeze({
  depth: ['subagents', 'depth'],
  deep: ['subagents', 'tiers', 'deep'],
  maxGroups: ['workflows', 'development', 'max_task_groups'],
  reviewers: ['workflows', 'development', 'reviewers'],
  reviewersPerf: ['workflows', 'performance', 'reviewers'],
  maxRechecks: ['workflows', 'development', 'max_rechecks'],
  recheckScope: ['workflows', 'development', 'recheck_scope'],
  archStep: ['workflows', 'development', 'arch_step'],
  archApproval: ['workflows', 'development', 'arch_approval'],
  autoContinue: ['workflows', 'development', 'auto_continue'],
  htmlOutput: ['html_output'],
  mockupFormat: ['mockup_format'],
});

/** One agent's entry, `subagents.agents.<name>`. */
export const agentPath = name => ['subagents', 'agents', name];

/** The settings this page owns in the development overlay. */
export const OVERLAY_PATHS = Object.freeze({
  disable: ['disable'],
  tune: ['tune', 'specification', 'with', 'design_index'],
});

/** What a new overlay starts with. */
export const OVERLAY_HEAD = 'extends: builtin:development\nversion: 1\n';

/** The tune removing the mockups needs: the specification reads the design index from intake instead. */
export const MOCKUP_TUNE = '${intake.artifacts.design_index}';

/** The stretches of the development workflow a project may remove, and the node ids each removes. */
export const STRETCHES = Object.freeze({
  mockupsOff: ['ui-mockups', 'mockup-approval'],
  tddOff: ['tdd-red', 'tdd-red-approval', 'tdd-green'],
});

/** The checkpoints a project may continue without asking, with the stretch that removes each, if any. */
export const GATES = Object.freeze([
  { id: 'planning-approval', label: 'Approve the plan', stretch: null },
  { id: 'mockup-approval', label: 'Approve the mockups', stretch: 'mockupsOff' },
  { id: 'tdd-red-approval', label: 'Approve the failing test', stretch: 'tddOff' },
]);

/** The keys an agent's entry may hold for its row to be edited here. */
const AGENT_KEYS = ['tier', 'model', 'effort'];

// ---------------------------------------------------------------------------
// the line editor
// ---------------------------------------------------------------------------

/** A text as lines, each `{body, eol}`, the line ending kept per line so nothing is normalised. */
export function splitLines(text) {
  const lines = [];
  let at = 0;
  while (at < text.length) {
    const nl = text.indexOf('\n', at);
    if (nl < 0) {
      lines.push({ body: text.slice(at), eol: '' });
      break;
    }
    const cr = nl > at && text[nl - 1] === '\r';
    lines.push({ body: text.slice(at, cr ? nl - 1 : nl), eol: cr ? '\r\n' : '\n' });
    at = nl + 1;
  }
  return lines;
}

function joinLines(lines) {
  return lines.map(line => line.body + line.eol).join('');
}

function indentOf(body) {
  return /^ */.exec(body)[0].length;
}

function isBlank(body) {
  return body.trim() === '';
}

function isComment(body) {
  return body.trimStart().startsWith('#');
}

const KEY = /^( *)([A-Za-z0-9_][A-Za-z0-9_.-]*)[ \t]*:(?=[ \t]|$)/;

/**
 * A `key: value` line: its indent, key, where the value starts and ends (any
 * comment after it left out) and the value's text; null for any other line.
 */
function keyLine(body) {
  if (isBlank(body) || isComment(body)) return null;
  const match = KEY.exec(body);
  if (!match) return null;
  const colon = match[0].length;
  let start = colon;
  while (start < body.length && (body[start] === ' ' || body[start] === '\t')) start++;
  let end = commentAt(body, start);
  while (end > start && (body[end - 1] === ' ' || body[end - 1] === '\t')) end--;
  return { indent: match[1].length, key: match[2], colon, start, end, raw: body.slice(start, end) };
}

/** Where a comment begins on a line, from `from`: a `#` after whitespace, outside quotes. */
function commentAt(body, from) {
  let quote = null;
  for (let i = from; i < body.length; i++) {
    const c = body[i];
    if (quote) {
      if (quote === '"' && c === '\\') i++;
      else if (c === quote) {
        if (quote === "'" && body[i + 1] === "'") i++;
        else quote = null;
      }
      continue;
    }
    if ((c === '"' || c === "'") && (i === from || /[\s[{,:]/.test(body[i - 1]))) {
      quote = c;
      continue;
    }
    if (c === '#' && (i === from || body[i - 1] === ' ' || body[i - 1] === '\t')) return i;
  }
  return body.length;
}

/**
 * The block a key line opens (or the whole file, for `at` -1): the last line
 * it owns, its children's indent and its children — the lines at that indent
 * that are not comments, each with its key, `key` null for a list item.
 */
function blockOf(lines, at) {
  const parent = at < 0 ? -1 : indentOf(lines[at].body);
  let last = at;
  let childIndent = null;
  const children = [];
  for (let j = at + 1; j < lines.length; j++) {
    const body = lines[j].body;
    if (isBlank(body)) continue;
    const indent = indentOf(body);
    if (isComment(body)) {
      if (indent > parent) last = j;
      continue;
    }
    if (indent <= parent) break;
    last = j;
    if (childIndent === null) childIndent = indent;
    if (indent === childIndent) {
      const line = keyLine(body);
      children.push({ index: j, key: line ? line.key : null });
    }
  }
  return { last, childIndent, children };
}

/** Why an owned value cannot be edited line by line, or null when it can. */
function formOf(raw, block) {
  if (block.children.length) return raw === '' ? 'block' : 'lines';
  if (raw === '') return null;
  if (/^[&*!]/.test(raw) || /[\s[{,][&*][A-Za-z0-9]/.test(raw)) return 'anchor';
  if (/^[|>]/.test(raw)) return 'lines';
  if (/^[[{]/.test(raw) && !balanced(raw)) return 'lines';
  if (/^["']/.test(raw) && !closed(raw)) return 'lines';
  return null;
}

function balanced(raw) {
  let depth = 0;
  let quote = null;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (quote) {
      if (quote === '"' && c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0 && i !== raw.length - 1) return false;
    }
  }
  return depth === 0 && quote === null;
}

function closed(raw) {
  const quote = raw[0];
  for (let i = 1; i < raw.length; i++) {
    if (quote === '"' && raw[i] === '\\') {
      i++;
      continue;
    }
    if (raw[i] === quote) {
      if (quote === "'" && raw[i + 1] === "'") {
        i++;
        continue;
      }
      return i === raw.length - 1;
    }
  }
  return false;
}

/**
 * Where `path` stands in the lines: `{state: 'value', index, line, parents}`
 * for a value the editor owns (`line.raw` '' for an empty value), `{state:
 * 'absent', parent, block, rest, parents}` when a key on the way is missing,
 * or `{state: 'readonly', reason}` when the value or a parent on the way is
 * not in a form the editor writes.
 */
function find(lines, path) {
  let parent = -1;
  const parents = [];
  for (let s = 0; s < path.length; s++) {
    const block = blockOf(lines, parent);
    if (block.children.some(child => child.key === null)) return { state: 'readonly', reason: 'block' };
    const hits = block.children.filter(child => child.key === path[s]);
    if (hits.length > 1) return { state: 'readonly', reason: 'twice' };
    if (!hits.length) return { state: 'absent', parent, block, rest: path.slice(s), parents };
    const index = hits[0].index;
    const line = keyLine(lines[index].body);
    if (s < path.length - 1) {
      if (line.raw !== '') return { state: 'readonly', reason: 'flow' };
      parents.push(index);
      parent = index;
      continue;
    }
    const reason = formOf(line.raw, blockOf(lines, index));
    if (reason) return { state: 'readonly', reason };
    return { state: 'value', index, line, parents };
  }
  return { state: 'readonly', reason: 'path' };
}

/** `{state, raw, reason}` for `path` in `text`: `value` with its text, `absent`, or `readonly` with why. */
export function locatePath(text, path) {
  const found = find(splitLines(text ?? ''), path);
  return { state: found.state, raw: found.state === 'value' ? found.line.raw : null, reason: found.reason ?? null };
}

function dominantEol(lines) {
  return lines.some(line => line.eol === '\r\n') ? '\r\n' : '\n';
}

/**
 * `text` with the value at `path` set to `raw`, a flow-style value: its own
 * line rewritten when the key is there, any comment after it kept; else the
 * missing keys added at the end of the nearest parent that exists — or, with
 * `first`, as the parent's first line. Throws on a read-only value.
 */
export function setPath(text, path, raw, { first = false } = {}) {
  const lines = splitLines(text ?? '');
  const found = find(lines, path);
  if (found.state === 'readonly') throw new Error(`${path.join('.')} is written as ${found.reason}, which the page does not edit`);
  if (found.state === 'value') {
    const { line } = found;
    const body = lines[found.index].body;
    lines[found.index].body = line.raw === ''
      ? `${body.slice(0, line.colon)} ${raw}${body.slice(line.colon)}`
      : `${body.slice(0, line.start)}${raw}${body.slice(line.end)}`;
    return joinLines(lines);
  }
  const eol = dominantEol(lines);
  const { parent, block, rest } = found;
  const indent = block.childIndent ?? (parent < 0 ? 0 : indentOf(lines[parent].body) + 2);
  const added = rest.map((key, n) => ({
    body: `${' '.repeat(indent + 2 * n)}${key}:${n === rest.length - 1 ? ` ${raw}` : ''}`,
    eol,
  }));
  const at = parent < 0 ? lines.length : first ? parent + 1 : block.last + 1;
  if (at > 0 && lines[at - 1].eol === '') {
    lines[at - 1].eol = eol;
    if (at === lines.length) added[added.length - 1].eol = '';
  }
  lines.splice(at, 0, ...added);
  return joinLines(lines);
}

/**
 * `text` without the value at `path`: its line removed, then each parent
 * left with no key, innermost first. Unchanged when the key is absent; throws
 * on a read-only value.
 */
export function removePath(text, path) {
  const lines = splitLines(text ?? '');
  const found = find(lines, path);
  if (found.state === 'absent') return text ?? '';
  if (found.state === 'readonly') throw new Error(`${path.join('.')} is written as ${found.reason}, which the page does not edit`);
  dropLine(lines, found.index);
  for (const parent of [...found.parents].reverse()) {
    if (blockOf(lines, parent).children.length) break;
    dropLine(lines, parent);
  }
  return joinLines(lines);
}

function dropLine(lines, index) {
  const [gone] = lines.splice(index, 1);
  if (gone.eol === '' && index > 0 && index === lines.length) lines[index - 1].eol = '';
}

/** The keys at the top of a YAML text. */
export function topKeys(text) {
  const lines = splitLines(text ?? '');
  return blockOf(lines, -1).children.map(child => child.key);
}

const RESERVED = /^(true|false|yes|no|on|off|y|n|null|~)$/i;

/** A value written flow-style: `[a, b]`, `{ k: v }`, a plain scalar where safe, else double-quoted. */
export function toFlow(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return `[${value.map(toFlow).join(', ')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    return entries.length ? `{ ${entries.map(([key, item]) => `${key}: ${toFlow(item)}`).join(', ')} }` : '{}';
  }
  const text = String(value);
  if (/^[A-Za-z_][A-Za-z0-9_./-]*$/.test(text) && !RESERVED.test(text)) return text;
  return JSON.stringify(text);
}

// ---------------------------------------------------------------------------
// reading the settings
// ---------------------------------------------------------------------------

/**
 * The page's model of both files: their text, each owned value as the file
 * holds it and whether the page may edit it. `parseValue` turns one value's
 * text into data (the generator passes the engine's reader); `facts` are the
 * engine's tables; `agents` the rows of the agents table; `defaults` what
 * each agent runs on unpinned, `{depth: {deepModel: {agent: text}}}`, as the
 * generator worked it out with the engine's own resolution.
 */
export function readSettings({ config, overlay }, { parseValue, facts, agents = [], defaults = {}, project = '' }) {
  const values = {};
  const editable = {};
  const take = (key, text, path) => {
    const at = locatePath(text, path);
    editable[key] = at.state !== 'readonly';
    values[key] = at.state === 'value' ? parseValue(at.raw) : null;
  };
  for (const [key, path] of Object.entries(CONFIG_PATHS)) take(key, config, path);
  take('disable', overlay, OVERLAY_PATHS.disable);
  take('tune', overlay, OVERLAY_PATHS.tune);
  values.agents = {};
  editable.agents = {};
  for (const agent of agents) {
    const at = locatePath(config, agentPath(agent.name));
    const entry = at.state === 'value' ? parseValue(at.raw) : null;
    values.agents[agent.name] = entry;
    editable.agents[agent.name] = at.state !== 'readonly' && agentEditable(entry);
  }
  // a value of a shape the page's control cannot hold is shown, never written
  if (values.deep !== null && !isMap(values.deep)) editable.deep = false;
  for (const key of ['reviewers', 'reviewersPerf', 'autoContinue', 'disable']) {
    if (values[key] !== null && !Array.isArray(values[key])) editable[key] = false;
  }
  return {
    project,
    files: { config: { path: 'config.yml', text: config }, overlay: { path: 'workflows/development.overlay.yml', text: overlay } },
    facts,
    agents,
    defaults,
    values,
    editable,
  };
}

function agentEditable(entry) {
  if (entry === null) return true;
  if (!isMap(entry)) return false;
  return Object.keys(entry).every(key => AGENT_KEYS.includes(key)) && (entry.tier === undefined || typeof entry.tier === 'string');
}

/** Whether the page may edit `field`: a key of the form state, `gates`, `steps` or `agent:<name>`. */
export function editableOf(model, field) {
  const e = model.editable;
  if (field.startsWith('agent:')) return e.agents[field.slice(6)] !== false;
  if (field === 'reviewers') return e.reviewers && e.reviewersPerf;
  if (field === 'gates' || field.startsWith('gate:')) return e.autoContinue;
  if (field === 'steps' || field === 'mockupsOff' || field === 'tddOff') return e.disable && e.tune;
  if (field === 'deepModel') return e.deep;
  return e[field] !== false;
}

// ---------------------------------------------------------------------------
// the form's state
// ---------------------------------------------------------------------------

/** The form as the files leave it. */
export function initialState(model) {
  const v = model.values;
  const facts = model.facts;
  const number = value => (typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value);
  const disable = Array.isArray(v.disable) ? v.disable : [];
  const auto = Array.isArray(v.autoContinue) ? v.autoContinue : [];
  const agents = {};
  for (const agent of model.agents) {
    const entry = isMap(v.agents[agent.name]) ? v.agents[agent.name] : {};
    agents[agent.name] = { model: entry.model ?? null, effort: entry.effort ?? null };
  }
  return {
    depth: v.depth === null ? 3 : number(v.depth),
    deepModel: isMap(v.deep) && v.deep.claude !== undefined ? v.deep.claude : 'opus',
    agents,
    maxGroups: v.maxGroups === null ? facts.maxGroups.default : number(v.maxGroups),
    reviewers: Array.isArray(v.reviewers) ? facts.reviewers.filter(stem => v.reviewers.includes(stem)) : [...facts.reviewers],
    maxRechecks: v.maxRechecks === null ? facts.maxRechecks.default : number(v.maxRechecks),
    recheckScope: v.recheckScope === null ? facts.recheckScope.default : v.recheckScope,
    mockupsOff: disable.includes('ui-mockups'),
    tddOff: disable.includes('tdd-red'),
    archStep: v.archStep === true,
    archApproval: v.archApproval === true,
    gates: Object.fromEntries(GATES.map(gate => [gate.id, auto.includes(gate.id)])),
    htmlOutput: v.htmlOutput !== false,
    mockupFormat: v.mockupFormat === null ? 'html' : v.mockupFormat,
  };
}

/** The fields of the form, each one control the unsaved count counts. */
function fieldsOf(model) {
  return [
    'depth', 'deepModel', ...model.agents.map(agent => `agent:${agent.name}`), 'maxGroups', 'reviewers', 'maxRechecks', 'recheckScope',
    'mockupsOff', 'tddOff', 'archStep', 'archApproval', ...GATES.map(gate => `gate:${gate.id}`), 'htmlOutput', 'mockupFormat',
  ];
}

function valueOf(state, field) {
  if (field.startsWith('agent:')) return state.agents[field.slice(6)];
  if (field.startsWith('gate:')) return state.gates[field.slice(5)];
  return state[field];
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The fields whose value differs from what the files hold, read-only ones left out. */
export function changedFields(state, model) {
  const start = initialState(model);
  return fieldsOf(model).filter(field => editableOf(model, field) && !same(valueOf(state, field), valueOf(start, field)));
}

/** How many settings the person changed and has not saved. */
export function unsavedCount(state, model) {
  return changedFields(state, model).length;
}

// ---------------------------------------------------------------------------
// the page's checks: the rules `workflow-config.mjs` and `subagents.mjs` judge
// ---------------------------------------------------------------------------

/**
 * Each field whose value the engine would refuse, with the rule it breaks:
 * `{field: message}`. A field the page cannot edit is not judged here; the
 * engine's own warnings report it at the next run and in `show`.
 */
export function checkState(state, model) {
  const facts = model.facts;
  const bad = {};
  const judge = (field, wrong, message) => {
    if (editableOf(model, field) && wrong) bad[field] = message;
  };
  const whole = value => (typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN);
  const depth = whole(state.depth);
  judge('depth', !(Number.isInteger(depth) && depth >= 1 && depth <= 5), 'Choose a depth from 1 to 5.');
  judge('deepModel', !isModel(state.deepModel, facts), `Choose ${listOf(facts.models.map(modelName))}.`);
  for (const agent of model.agents) {
    const pick = state.agents[agent.name];
    judge(`agent:${agent.name}:model`, pick.model !== null && !isModel(pick.model, facts), `Choose Default, ${listOf(facts.models.map(modelName))} or the session's model.`);
    judge(`agent:${agent.name}:effort`, pick.effort !== null && !(facts.efforts.includes(pick.effort) || pick.effort === 'inherit'), `Choose Default or ${listOf(facts.efforts)}.`);
  }
  const max = whole(state.maxGroups);
  const { min: low, max: high } = facts.maxGroups;
  judge('maxGroups', !(Number.isInteger(max) && max >= low && max <= high), `Choose a whole number from ${low} to ${high}.`);
  judge('reviewers', !(state.reviewers.length && state.reviewers.every(stem => facts.reviewers.includes(stem))), 'Keep at least one reviewer on. With none, the engine ignores the setting and all three review.');
  const rechecks = whole(state.maxRechecks);
  judge('maxRechecks', !(Number.isInteger(rechecks) && rechecks >= facts.maxRechecks.min && rechecks <= facts.maxRechecks.max), `Choose a whole number from ${facts.maxRechecks.min} to ${facts.maxRechecks.max}.`);
  judge('recheckScope', !facts.recheckScope.values.includes(state.recheckScope), 'Choose Failing only or Full panel.');
  for (const gate of GATES) {
    if (!state.gates[gate.id] || !gate.stretch || !state[gate.stretch]) continue;
    judge(`gate:${gate.id}`, true, `That step is off under Workflow steps, so this checkpoint never comes. Set it back to Ask me.`);
  }
  judge('archStep', typeof state.archStep !== 'boolean', 'Choose on or off.');
  judge('archApproval', typeof state.archApproval !== 'boolean', 'Choose on or off.');
  judge('htmlOutput', typeof state.htmlOutput !== 'boolean', 'Choose on or off.');
  judge('mockupFormat', !facts.mockupFormats.includes(state.mockupFormat), 'Choose HTML or Text (ASCII). A written scope is chosen per mockup turn, never here.');
  return bad;
}

function isModel(value, facts) {
  return value === 'inherit' || facts.models.includes(value);
}

function listOf(items) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

// ---------------------------------------------------------------------------
// the edits a save makes
// ---------------------------------------------------------------------------

/**
 * Both files as the form would leave them: `{config, overlay, values}`, each
 * file `{before, after, changed}`, the overlay's `after` null when it is to
 * be deleted, and `values` the owned values the files then hold. Only the
 * fields the person changed are written, and only if the page may edit them.
 */
export function planEdits(model, state) {
  const v = model.values;
  const facts = model.facts;
  const changed = new Set(changedFields(state, model));
  const values = { ...v, agents: { ...v.agents } };
  let config = model.files.config.text ?? '';
  const set = (path, value, options) => { config = setPath(config, path, toFlow(value), options); };
  const unset = path => { config = removePath(config, path); };

  if (changed.has('depth')) {
    values.depth = Number(state.depth) === 3 ? null : state.depth;
    if (values.depth === null) unset(CONFIG_PATHS.depth);
    else set(CONFIG_PATHS.depth, numberOr(state.depth), { first: true });
  }
  if (changed.has('deepModel')) {
    const next = { ...(isMap(v.deep) ? v.deep : {}), claude: state.deepModel };
    const bare = Object.keys(next).length === 1;
    values.deep = state.deepModel === 'opus' && bare ? null : next;
    if (values.deep === null) unset(CONFIG_PATHS.deep);
    else set(CONFIG_PATHS.deep, next);
  }
  for (const agent of model.agents) {
    if (!changed.has(`agent:${agent.name}`)) continue;
    const pick = state.agents[agent.name];
    const next = { ...(isMap(v.agents[agent.name]) ? v.agents[agent.name] : {}) };
    if (pick.model !== null) {
      delete next.tier;
      next.model = pick.model;
    } else delete next.model;
    if (pick.effort !== null) next.effort = pick.effort;
    else delete next.effort;
    values.agents[agent.name] = Object.keys(next).length ? next : null;
    if (values.agents[agent.name] === null) unset(agentPath(agent.name));
    else set(agentPath(agent.name), next);
  }
  if (changed.has('maxGroups')) {
    values.maxGroups = Number(state.maxGroups) === facts.maxGroups.default ? null : numberOr(state.maxGroups);
    if (values.maxGroups === null) unset(CONFIG_PATHS.maxGroups);
    else set(CONFIG_PATHS.maxGroups, values.maxGroups);
  }
  if (changed.has('maxRechecks')) {
    values.maxRechecks = Number(state.maxRechecks) === facts.maxRechecks.default ? null : numberOr(state.maxRechecks);
    if (values.maxRechecks === null) unset(CONFIG_PATHS.maxRechecks);
    else set(CONFIG_PATHS.maxRechecks, values.maxRechecks);
  }
  if (changed.has('recheckScope')) {
    values.recheckScope = state.recheckScope === facts.recheckScope.default ? null : state.recheckScope;
    if (values.recheckScope === null) unset(CONFIG_PATHS.recheckScope);
    else set(CONFIG_PATHS.recheckScope, values.recheckScope);
  }
  if (changed.has('reviewers')) {
    const all = facts.reviewers.every(stem => state.reviewers.includes(stem));
    const list = facts.reviewers.filter(stem => state.reviewers.includes(stem));
    values.reviewers = all ? null : list;
    values.reviewersPerf = values.reviewers;
    for (const path of [CONFIG_PATHS.reviewers, CONFIG_PATHS.reviewersPerf]) {
      if (all) unset(path);
      else set(path, list);
    }
  }
  if (GATES.some(gate => changed.has(`gate:${gate.id}`))) {
    const ids = GATES.map(gate => gate.id);
    const before = Array.isArray(v.autoContinue) ? v.autoContinue : [];
    const next = before.filter(id => !ids.includes(id) || state.gates[id]);
    for (const id of ids) if (state.gates[id] && !next.includes(id)) next.push(id);
    values.autoContinue = next.length ? next : null;
    if (values.autoContinue === null) unset(CONFIG_PATHS.autoContinue);
    else set(CONFIG_PATHS.autoContinue, next);
  }
  for (const key of ['archStep', 'archApproval']) {
    if (!changed.has(key)) continue;
    values[key] = state[key] ? true : null;
    if (values[key] === null) unset(CONFIG_PATHS[key]);
    else set(CONFIG_PATHS[key], true);
  }
  if (changed.has('htmlOutput')) {
    values.htmlOutput = state.htmlOutput ? null : false;
    if (values.htmlOutput === null) unset(CONFIG_PATHS.htmlOutput);
    else set(CONFIG_PATHS.htmlOutput, false);
  }
  if (changed.has('mockupFormat')) {
    values.mockupFormat = state.mockupFormat === 'html' ? null : state.mockupFormat;
    if (values.mockupFormat === null) unset(CONFIG_PATHS.mockupFormat);
    else set(CONFIG_PATHS.mockupFormat, state.mockupFormat);
  }

  const overlayBefore = model.files.overlay.text;
  let overlay = overlayBefore;
  if (changed.has('mockupsOff') || changed.has('tddOff')) {
    overlay = overlay ?? OVERLAY_HEAD;
    const before = Array.isArray(v.disable) ? v.disable : [];
    let next = [...before];
    for (const [stretch, ids] of Object.entries(STRETCHES)) {
      if (!changed.has(stretch)) continue;
      if (state[stretch]) for (const id of ids) { if (!next.includes(id)) next.push(id); }
      else next = next.filter(id => !ids.includes(id));
    }
    values.disable = next.length ? next : null;
    overlay = values.disable === null ? removePath(overlay, OVERLAY_PATHS.disable) : setPath(overlay, OVERLAY_PATHS.disable, toFlow(next));
    // `disable` never goes without its tune: the tune follows the mockups' state, whatever the file held
    if (next.includes('ui-mockups')) {
      if (v.tune !== MOCKUP_TUNE) overlay = setPath(overlay, OVERLAY_PATHS.tune, toFlow(MOCKUP_TUNE));
      values.tune = MOCKUP_TUNE;
    } else if (changed.has('mockupsOff')) {
      overlay = removePath(overlay, OVERLAY_PATHS.tune);
      values.tune = null;
    }
    if (topKeys(overlay).every(key => key === 'extends' || key === 'version')) overlay = null;
  }
  const configBefore = model.files.config.text;
  const configAfter = configBefore === null && config === '' ? null : config;
  return {
    config: { before: configBefore, after: configAfter, changed: configAfter !== configBefore },
    overlay: { before: overlayBefore, after: overlay, changed: overlay !== overlayBefore },
    values,
  };
}

function numberOr(value) {
  return typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
}

/** The model once a save wrote `plan`: the files' new text and values are the new starting point. */
export function rebase(model, plan) {
  const files = {
    config: { ...model.files.config, text: plan.config.after },
    overlay: { ...model.files.overlay, text: plan.overlay.after },
  };
  const next = readSettings({ config: files.config.text, overlay: files.overlay.text }, {
    parseValue: () => null, facts: model.facts, agents: model.agents, defaults: model.defaults, project: model.project,
  });
  return { ...model, files, values: plan.values, editable: next.editable };
}

/**
 * The lines of `after`, each `{text, changed}`, `changed` on a line `before`
 * does not hold at that place — by a longest common subsequence of lines.
 */
export function markLines(before, after) {
  const a = (before ?? '').replace(/\r\n?/g, '\n').split('\n');
  const b = (after ?? '').replace(/\r\n?/g, '\n').split('\n');
  if (b[b.length - 1] === '') b.pop();
  if (a[a.length - 1] === '') a.pop();
  const n = a.length;
  const m = b.length;
  const table = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (j < m) {
    if (i < n && a[i] === b[j]) {
      out.push({ text: b[j], changed: false });
      i++;
      j++;
    } else if (i < n && table[i + 1][j] >= table[i][j + 1]) i++;
    else out.push({ text: b[j++], changed: true });
  }
  return out;
}

// ---------------------------------------------------------------------------
// the defaults the agents table names
// ---------------------------------------------------------------------------

const MODEL_NAMES = { haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus', fable: 'Fable', inherit: "the session's model" };

export function modelName(model) {
  return MODEL_NAMES[model] ?? String(model);
}

/**
 * What an agent runs on with no pin of its own, on Claude Code, as the page
 * shows it after "Default · ": looked up in the table the generator worked
 * out for the form's depth and strongest model; depth 3 and Opus when the form
 * holds a value the table has no column for.
 */
export function agentDefault(name, state, model) {
  const byDepth = model.defaults[String(numberOr(state.depth))] ?? model.defaults['3'] ?? {};
  const table = byDepth[state.deepModel] ?? byDepth.opus ?? {};
  return table[name] ?? modelName('inherit');
}

// ---------------------------------------------------------------------------
// the page's markup
// ---------------------------------------------------------------------------

export const SECTIONS = Object.freeze([
  { id: 'agents', title: 'Agents and models', lead: 'Which model each agent runs on. "Default" follows the depth below.' },
  { id: 'plan', title: 'Planning', lead: 'How many implementer agents a plan may use at once.' },
  { id: 'rev', title: 'Verification reviewers', lead: 'Which reviewers check the finished code.' },
  { id: 'steps', title: 'Workflow steps', lead: 'Which optional steps of the development workflow run.' },
  { id: 'gates', title: 'Checkpoints', lead: 'Where the run stops to ask you, and where it continues on its own.' },
  { id: 'pages', title: 'Pages and mockups', lead: 'What the run writes for you to read.' },
]);

const DEPTH_NOTES = {
  1: 'Cheapest: reviewers on Haiku, analysis, specification and plan on Sonnet.',
  2: 'Cheaper: reviewers, analysis and plan on Sonnet; implementers up to Sonnet.',
  3: "The default: reviewers on the strongest model, analysis and plan on your session's model.",
  4: 'More careful: reviewers, analysis and plan on the strongest model, effort high.',
  5: 'Most careful: everything on the strongest model, effort max.',
};

const REVIEWER_COPY = {
  'spec-conformance': ['Spec conformance', 'Checks the code does what the specification says.'],
  'code-risk': ['Code risk', 'Looks for bugs, security and error-handling gaps.'],
  simplicity: ['Simplicity', 'Flags complexity the project does not need.'],
};

/** How many agent rows show before "Show all". */
const AGENTS_SHOWN = 5;

const READ_ONLY = 'Written in a form this page does not edit (a block, an anchor or several lines), so the page leaves it as it is. Change it in the file or with <code>/dev-flow-lite:config</code>.';

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function row(field, label, hint, control, extra = '') {
  return `<div class="cfg-row" data-row="${field}"><div class="cfg-l"><b>${label}</b>${hint ? `<span>${hint}</span>` : ''}</div><div class="cfg-c">${control}</div>${extra}<div class="cfg-err" hidden></div></div>`;
}

function seg(field, options) {
  return `<span class="seg cfg-seg" role="radiogroup">${options.map(([value, label]) => `<button type="button" role="radio" aria-checked="false" data-k="${field}" data-v="${escapeHtml(value)}">${escapeHtml(label)}</button>`).join('')}</span>`;
}

function toggle(field, label, value = '') {
  return `<button type="button" class="cfg-tg" role="switch" aria-checked="false" aria-label="${escapeHtml(label)}" data-k="${field}"${value ? ` data-v="${value}"` : ''}></button>`;
}

function readOnly() {
  return '<span class="pill warn">Set in the file</span>';
}

function select(field, label, options, cls = '') {
  return `<select class="ctl cfg-sel${cls}" data-k="${field}" aria-label="${escapeHtml(label)}">${options.map(([value, text]) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`).join('')}</select>`;
}

function sub(field, text) {
  return `<div class="cfg-sub t-meta" data-sub="${field}" hidden>${text}</div>`;
}

function agentsTable(model) {
  const facts = model.facts;
  const start = initialState(model);
  const models = name => [['', `Default · ${agentDefault(name, start, model)}`], ...facts.models.map(m => [m, modelName(m)]), ['inherit', "Session's model"]];
  const efforts = [['', 'Default'], ...facts.efforts.map(e => [e, e[0].toUpperCase() + e.slice(1)]), ['inherit', 'None sent']];
  const rows = model.agents.map((agent, n) => {
    const more = n >= AGENTS_SHOWN ? ' class="cfg-more" hidden' : '';
    const name = `<td>${escapeHtml(agent.label)}<small>${escapeHtml(agent.hint)}</small></td>`;
    if (!editableOf(model, `agent:${agent.name}`)) {
      return `<tr${more} data-row="agent:${agent.name}">${name}<td colspan="2">${readOnly()}<small>Set per host or as a block in config.yml; change it there or with <code>/dev-flow-lite:config</code>.</small></td></tr>`;
    }
    return `<tr${more} data-row="agent:${agent.name}">${name}<td>${select(`agent:${agent.name}:model`, `${agent.label} model`, models(agent.name))}</td><td>${select(`agent:${agent.name}:effort`, `${agent.label} effort`, efforts)}</td></tr>`;
  });
  const hidden = Math.max(0, model.agents.length - AGENTS_SHOWN);
  const foot = hidden ? `<tr class="cfg-all"><td colspan="3" class="t-meta">+ ${hidden} more agents · <button type="button" class="cfg-link" data-act="all">Show all</button></td></tr>` : '';
  return `<div class="scrollbox"><table class="cfg-agents"><thead><tr><th>Agent</th><th>Model</th><th>Effort</th></tr></thead><tbody>${rows.join('')}${foot}</tbody></table></div>`;
}

function sectionBody(id, model) {
  const facts = model.facts;
  const can = field => editableOf(model, field);
  const ro = `<div class="cfg-sub t-meta">${READ_ONLY}</div>`;
  if (id === 'agents') {
    const deepModels = [...new Set([...['sonnet', 'opus', 'fable'].filter(m => facts.models.includes(m)), model.values.deep?.claude].filter(Boolean))];
    return [
      '<div class="cfg-rows">',
      row('depth', 'Depth', 'How hard every agent thinks unless you pin one.',
        can('depth') ? seg('depth', [1, 2, 3, 4, 5].map(n => [String(n), String(n)])) : readOnly(),
        can('depth') ? sub('depth', '') : ro),
      row('deepModel', 'Strongest model', 'The top model a deep step may use.',
        can('deepModel') ? select('deepModel', 'Strongest model', deepModels.map(m => [m, modelName(m)])) : readOnly(),
        can('deepModel') ? `${sub('deepModel-fable', 'Your account must offer Fable: <code>/model</code> lists the models it has.')}${sub('deepModel-low', 'At depth 1 and 2 no agent reaches the top model, so this changes nothing there.')}` : ro),
      '</div>',
      agentsTable(model),
    ].join('');
  }
  if (id === 'plan') {
    const control = `<span class="cfg-step"><button type="button" data-k="maxGroups" data-step="-1" aria-label="One fewer">&minus;</button><input type="number" inputmode="numeric" min="${facts.maxGroups.min}" max="${facts.maxGroups.max}" data-k="maxGroups" aria-label="Implementer agents per plan"><button type="button" data-k="maxGroups" data-step="1" aria-label="One more">+</button></span>`;
    return [
      '<div class="cfg-rows">',
      row('maxGroups', 'Implementer agents per plan', 'The most task groups a plan may have; each group gets its own agent.', can('maxGroups') ? control : readOnly(),
        `<div class="cfg-sub t-meta">Groups with no dependency between them run side by side, so more agents can finish sooner, but each agent starts cold and adds cost; fewer agents mean bigger groups that run one after another.</div>${can('maxGroups') ? '' : ro}`),
      row('sequential', 'One group at a time', 'Run the groups one after another instead of side by side.', '<span class="pill">Per run</span>',
        '<div class="cfg-sub t-meta">No setting holds this: start a run with <code>/dev-flow-lite:development --sequential</code>.</div>'),
      row('budget', 'Implementer ceiling and budget', 'The strongest model a retried group may climb to, and how many groups may use it.', '<span class="pill">Terminal</span>',
        '<div class="cfg-sub t-meta">Change these with <code>/dev-flow-lite:config "implementer ceiling: standard"</code>.</div>'),
      '</div>',
    ].join('');
  }
  if (id === 'rev') {
    const rechecks = [
      row('maxRechecks', 'Re-checks after a fix', 'How many times the reviewers check again after a fix. Zero: none.',
        can('maxRechecks') ? `<span class="cfg-step"><button type="button" data-k="maxRechecks" data-step="-1" aria-label="One fewer">&minus;</button><input type="number" inputmode="numeric" min="${facts.maxRechecks.min}" max="${facts.maxRechecks.max}" data-k="maxRechecks" aria-label="Re-checks after a fix"><button type="button" data-k="maxRechecks" data-step="1" aria-label="One more">+</button></span>` : readOnly(),
        can('maxRechecks') ? '' : ro),
      row('recheckScope', 'Re-check scope', 'Failing only: the reviewers with open findings. Full panel: all of them.',
        can('recheckScope') ? seg('recheckScope', [['failing', 'Failing only'], ['full', 'Full panel']]) : readOnly(),
        can('recheckScope') ? '' : ro),
    ].join('');
    if (!can('reviewers')) return `<div class="cfg-rows">${row('reviewers', 'Reviewers', '', readOnly(), ro)}</div><div class="cfg-rows">${rechecks}</div>`;
    const cards = facts.reviewers.map(stem => {
      const [title, text] = REVIEWER_COPY[stem] ?? [stem, ''];
      return `<div class="card cfg-rev" data-rev="${stem}"><div class="cfg-rev-h">${escapeHtml(title)}${toggle('reviewer', title, stem)}</div><p>${escapeHtml(text)}</p></div>`;
    });
    return `<div class="cfg-revs" data-row="reviewers">${cards.join('')}<div class="cfg-err" hidden></div></div><p class="t-meta cfg-foot">The tests and the project's other checks always run. With one reviewer left, keep Code risk. Applies to development and performance.</p><div class="cfg-rows">${rechecks}</div>`;
  }
  if (id === 'steps') {
    const steps = can('steps');
    return [
      '<div class="cfg-rows">',
      row('mockupsOff', 'UI mockups', 'Draw screens before the specification.', steps ? seg('mockupsOff', [['false', 'When needed'], ['true', 'Never']]) : readOnly(), steps ? '' : ro),
      row('tddOff', 'Failing test first', 'For a bug, write a test that fails before fixing it.', steps ? seg('tddOff', [['false', 'When needed'], ['true', 'Never']]) : readOnly(), steps ? '' : ro),
      row('archStep', 'Architecture diagrams', 'Draw Mermaid architecture diagrams before the specification.', can('archStep') ? seg('archStep', [['false', 'Off'], ['true', 'On']]) : readOnly(), can('archStep') ? '' : ro),
      '</div>',
      '<p class="t-meta cfg-foot">UI mockups and the failing test are saved in <code>.maister/workflows/development.overlay.yml</code>; the diagrams in <code>.maister/config.yml</code>.</p>',
    ].join('');
  }
  if (id === 'gates') {
    const gates = can('gates');
    const rows = GATES.map(gate => row(`gate:${gate.id}`, gate.label, '',
      gates ? seg(`gate:${gate.id}`, [['false', 'Ask me'], ['true', 'Continue on its own']]) : readOnly(),
      gate.id === 'planning-approval' && gates ? sub('gate:planning-approval', 'The plan is then built without anyone reading it.') : gates ? '' : ro));
    rows.push(row('archApproval', 'Approve the diagrams', 'Only when the architecture diagrams are on.', can('archApproval') ? seg('archApproval', [['true', 'Ask me'], ['false', 'Continue on its own']]) : readOnly(), can('archApproval') ? '' : ro));
    rows.push(row('verification', 'Approve the verification', 'It can send the run back to fix findings, so it is always asked.', '<span class="pill">Always asked</span>'));
    return `<div class="cfg-rows">${rows.join('')}</div>`;
  }
  return [
    '<div class="cfg-rows">',
    row('htmlOutput', 'HTML pages', 'A readable page beside each document, and the dashboard.', can('htmlOutput') ? toggle('htmlOutput', 'HTML pages') : readOnly(), can('htmlOutput') ? '' : ro),
    row('mockupFormat', 'Mockup format', '', can('mockupFormat') ? seg('mockupFormat', [...new Set(['html', 'ascii', model.values.mockupFormat].filter(Boolean))].map(f => [f, f === 'html' ? 'HTML' : f === 'ascii' ? 'Text (ASCII)' : f])) : readOnly(), can('mockupFormat') ? '' : ro),
    row('companions', "One step's pages and explainers", 'Turn off the page or the explainer of one step.', '<span class="pill">Terminal</span>',
      '<div class="cfg-sub t-meta">Change these with <code>/dev-flow-lite:config "no plan page"</code>.</div>'),
    '</div>',
  ].join('');
}

/** The page's body below the bar: the heading, the contents beside the six sections, the notes and the fallback. */
export function renderBody(model) {
  const side = SECTIONS.map(s => `<a class="row" href="#${s.id}" data-section="${s.id}"><span class="doc-w">${escapeHtml(s.title)}</span></a>`).join('\n');
  const fold = SECTIONS.map(s => `<a class="row" href="#${s.id}"><span class="doc-w">${escapeHtml(s.title)}</span></a>`).join('\n');
  const sections = SECTIONS.map(s => `<section class="cfg-sec" id="${s.id}"><header><h2 class="t-sect">${escapeHtml(s.title)}</h2><p>${escapeHtml(s.lead)}</p></header>${sectionBody(s.id, model)}</section>`).join('\n');
  return [
    '<header class="cfg-hero">',
    `<div class="cfg-hero-top t-meta"><span>Project: ${escapeHtml(model.project)}</span><span>Settings apply to the next run</span></div>`,
    '<h1 class="t-title">Plugin settings</h1>',
    '<p class="t-read">Choose which agents run, on which model, how many work at once, which reviewers check the work and where the run stops to ask you.</p>',
    '</header>',
    '<div class="doc-split">',
    `<nav class="side fs-toc" aria-label="Settings">\n<div class="over">Settings</div>\n${side}\n</nav>`,
    '<main class="doc-main cfg-body">',
    `<details class="fs-tocfold">\n<summary class="fold"><span class="caret">▸</span><span class="doc-w">Settings</span><span class="end">${SECTIONS.length} sections</span></summary>\n<div class="foldbody">\n${fold}\n</div>\n</details>`,
    '<div class="band cfg-note" id="cfg-note" hidden></div>',
    '<div class="band crit cfg-note" id="cfg-bad" hidden></div>',
    '<div id="cfg-fallback" hidden></div>',
    '<noscript><div class="band warn cfg-note"><div class="cfg-grow"><h3 class="t-sect">This page needs JavaScript</h3><p>Turn it on to change settings here, or use <code>/dev-flow-lite:config</code> in the terminal.</p></div></div></noscript>',
    sections,
    '</main>',
    '</div>',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// the page at work
// ---------------------------------------------------------------------------

/**
 * Starts the page: reads the model from `#cfg-data`, puts the file status and
 * Save into the family's bar, binds every control and keeps the bar, the
 * notes and the fallback in step with the form. Saving connects once to the
 * project's `.maister` folder (`showDirectoryPicker`), re-reads both files and
 * refuses when either changed since it was last read, then writes only what
 * changed. A browser without file access gets each changed file's text, its
 * changed lines marked, to copy or download.
 */
export function bootSettingsPage(doc = document, win = window) {
  let model = JSON.parse(doc.getElementById('cfg-data').textContent);
  let state = initialState(model);
  const known = { config: model.files.config.text, overlay: model.files.overlay.text };
  const canWrite = typeof win.showDirectoryPicker === 'function';
  let dir = null;
  let saved = null;
  let note = canWrite ? { kind: 'connect' } : null;
  let fallbackOpen = false;
  let busy = false;

  const bar = doc.querySelector('.fam-bar');
  const file = doc.createElement('span');
  file.className = 'cfg-file';
  file.setAttribute('role', 'status');
  const save = doc.createElement('button');
  save.type = 'button';
  save.className = 'ctl primary cfg-bar-save';
  if (bar) {
    const flip = bar.querySelector('.fam-switch');
    bar.insertBefore(file, flip);
    bar.insertBefore(save, flip);
  } else {
    doc.body.insertBefore(save, doc.body.firstChild);
    doc.body.insertBefore(file, save);
  }

  const $ = (selector, root = doc) => root.querySelector(selector);
  const $$ = (selector, root = doc) => [...root.querySelectorAll(selector)];

  function set(field, value) {
    if (field.startsWith('agent:')) {
      const [, name, part] = field.split(':');
      state.agents[name] = { ...state.agents[name], [part]: value === '' ? null : value };
    } else if (field.startsWith('gate:')) state.gates[field.slice(5)] = value === 'true';
    else if (field === 'mockupsOff' || field === 'tddOff' || field === 'archStep' || field === 'archApproval') state[field] = value === 'true';
    else if (field === 'depth') state.depth = Number(value);
    else if (field === 'maxGroups' || field === 'maxRechecks') state[field] = /^\d+$/.test(String(value).trim()) ? Number(value) : value;
    else state[field] = value;
    saved = null;
    if (note && (note.kind === 'saved' || note.kind === 'error')) note = null;
    refresh();
  }

  function current(field) {
    if (field.startsWith('agent:')) {
      const [, name, part] = field.split(':');
      return state.agents[name][part] ?? '';
    }
    return String(valueOf(state, field));
  }

  doc.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target === save) return void onSave();
    const act = target.getAttribute('data-act');
    if (act === 'all') {
      $$('tr.cfg-more').forEach(tr => { tr.hidden = false; });
      target.closest('tr').hidden = true;
      return;
    }
    if (act) return void actions[act]?.(target);
    const field = target.getAttribute('data-k');
    if (!field) return;
    if (field === 'reviewer') {
      const stem = target.getAttribute('data-v');
      const on = state.reviewers.includes(stem);
      return void set('reviewers', model.facts.reviewers.filter(s => (s === stem ? !on : state.reviewers.includes(s))));
    }
    if (field === 'htmlOutput') return void set('htmlOutput', !state.htmlOutput);
    if (target.hasAttribute('data-step')) {
      const now = Number(state[field]);
      const base = Number.isInteger(now) ? now : model.facts[field].default;
      return void set(field, base + Number(target.getAttribute('data-step')));
    }
    if (target.hasAttribute('data-v')) set(field, target.getAttribute('data-v'));
  });
  doc.addEventListener('change', event => {
    const field = event.target.getAttribute && event.target.getAttribute('data-k');
    if (field && event.target.tagName === 'SELECT') set(field, event.target.value);
  });
  doc.addEventListener('input', event => {
    const field = event.target.getAttribute && event.target.getAttribute('data-k');
    if ((field === 'maxGroups' || field === 'maxRechecks') && event.target.tagName === 'INPUT') set(field, event.target.value.trim());
  });
  win.addEventListener('beforeunload', event => {
    if (unsavedCount(state, model)) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  const actions = {
    connect: () => connect(true),
    copy: async target => {
      const text = fileText(target.getAttribute('data-file'));
      try {
        await win.navigator.clipboard.writeText(text);
        target.textContent = 'Copied';
      } catch {
        target.textContent = 'Select the text and copy it';
      }
    },
    download: target => {
      const which = target.getAttribute('data-file');
      const blob = new win.Blob([fileText(which)], { type: 'text/yaml' });
      const link = doc.createElement('a');
      link.href = win.URL.createObjectURL(blob);
      link.download = which === 'config' ? 'config.yml' : 'development.overlay.yml';
      doc.body.appendChild(link);
      link.click();
      link.remove();
      win.setTimeout(() => win.URL.revokeObjectURL(link.href), 1000);
    },
  };

  function fileText(which) {
    const plan = planEdits(model, state);
    return plan[which].after ?? '';
  }

  // ----- reading and writing the folder -----

  async function readFile(handle, parts) {
    try {
      let at = handle;
      for (const part of parts.slice(0, -1)) at = await at.getDirectoryHandle(part);
      const fileHandle = await at.getFileHandle(parts[parts.length - 1]);
      const text = await (await fileHandle.getFile()).text();
      return text.replace(/^﻿/, '');
    } catch (err) {
      if (err && err.name === 'NotFoundError') return null;
      throw err;
    }
  }

  async function readBoth(handle) {
    return {
      config: await readFile(handle, ['config.yml']),
      overlay: await readFile(handle, ['workflows', 'development.overlay.yml']),
    };
  }

  /** The file whose text on disk differs from what the page last read, or null. */
  function staleOf(now) {
    if (now.config !== known.config) return '.maister/config.yml';
    if (now.overlay !== known.overlay) return '.maister/workflows/development.overlay.yml';
    return null;
  }

  async function writeFile(handle, parts, text) {
    let at = handle;
    for (const part of parts.slice(0, -1)) at = await at.getDirectoryHandle(part, { create: true });
    const fileHandle = await at.getFileHandle(parts[parts.length - 1], { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(text);
    await writable.close();
  }

  /** Whether `handle` is the `.maister` folder this page was written into: it holds the page's own scratch folder. */
  async function isThisProject(handle) {
    if (!model.scratch) return true;
    try {
      const scratch = await (await handle.getDirectoryHandle('scratch')).getDirectoryHandle(model.scratch);
      await scratch.getFileHandle('settings.html');
      return true;
    } catch (err) {
      if (err && (err.name === 'NotFoundError' || err.name === 'TypeMismatchError')) return false;
      throw err;
    }
  }

  async function removeFile(handle, parts) {
    try {
      const at = await handle.getDirectoryHandle(parts[0]);
      await at.removeEntry(parts[1]);
    } catch (err) {
      if (!err || err.name !== 'NotFoundError') throw err;
    }
  }

  async function connect(thenSave) {
    let handle;
    try {
      handle = await win.showDirectoryPicker({ id: 'maister-settings', mode: 'readwrite' });
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      note = { kind: 'error', text: err && err.message ? err.message : String(err) };
      refresh();
      return false;
    }
    if (handle.name !== '.maister') {
      note = { kind: 'folder', name: handle.name };
      refresh();
      return false;
    }
    try {
      if (!(await isThisProject(handle))) {
        note = { kind: 'other' };
        refresh();
        return false;
      }
      const stale = staleOf(await readBoth(handle));
      dir = handle;
      if (stale) {
        note = { kind: 'stale', file: stale };
        refresh();
        return false;
      }
    } catch (err) {
      note = { kind: 'error', text: err && err.message ? err.message : String(err) };
      refresh();
      return false;
    }
    note = null;
    refresh();
    if (thenSave && unsavedCount(state, model) && !Object.keys(checkState(state, model)).length) await write();
    return true;
  }

  async function onSave() {
    if (busy || !unsavedCount(state, model) || Object.keys(checkState(state, model)).length) return;
    if (!canWrite) {
      fallbackOpen = true;
      refresh();
      $('#cfg-fallback').scrollIntoView({ block: 'start' });
      return;
    }
    if (!dir) {
      await connect(true);
      return;
    }
    await write();
  }

  async function write() {
    busy = true;
    refresh();
    const wrote = [];
    try {
      const stale = staleOf(await readBoth(dir));
      if (stale) {
        note = { kind: 'stale', file: stale };
        return;
      }
      const plan = planEdits(model, state);
      const bom = name => (model.files[name].bom ? '﻿' : '');
      if (plan.config.changed) {
        await writeFile(dir, ['config.yml'], bom('config') + plan.config.after);
        known.config = plan.config.after;
        wrote.push('config.yml');
      }
      if (plan.overlay.changed) {
        if (plan.overlay.after === null) await removeFile(dir, ['workflows', 'development.overlay.yml']);
        else await writeFile(dir, ['workflows', 'development.overlay.yml'], bom('overlay') + plan.overlay.after);
        known.overlay = plan.overlay.after;
      }
      const files = [plan.config.changed && 'config.yml', plan.overlay.changed && (plan.overlay.after === null ? 'the overlay (deleted, nothing was left in it)' : 'the development overlay')].filter(Boolean);
      model = rebase(model, plan);
      state = initialState(model);
      saved = new Date();
      note = { kind: 'saved', files };
    } catch (err) {
      note = { kind: 'error', text: err && err.message ? err.message : String(err), wrote };
    } finally {
      busy = false;
      refresh();
    }
  }

  // ----- drawing the state -----

  function refresh() {
    const bad = checkState(state, model);
    const changed = changedFields(state, model);
    const plan = planEdits(model, state);

    for (const button of $$('[data-k][data-v]')) {
      const field = button.getAttribute('data-k');
      let on;
      if (field === 'reviewer') on = state.reviewers.includes(button.getAttribute('data-v'));
      else on = current(field) === button.getAttribute('data-v');
      button.classList.toggle('on', on);
      button.setAttribute('aria-checked', String(on));
    }
    for (const rev of $$('[data-rev]')) rev.classList.toggle('on', state.reviewers.includes(rev.getAttribute('data-rev')));
    const html = $('.cfg-tg[data-k="htmlOutput"]');
    if (html) {
      html.classList.toggle('on', state.htmlOutput === true);
      html.setAttribute('aria-checked', String(state.htmlOutput === true));
    }
    for (const input of $$('input[data-k="maxGroups"], input[data-k="maxRechecks"]')) {
      if (doc.activeElement !== input) input.value = String(state[input.getAttribute('data-k')]);
    }
    for (const sel of $$('select[data-k]')) {
      const field = sel.getAttribute('data-k');
      const value = current(field);
      if (field.endsWith(':model')) {
        const name = field.split(':')[1];
        sel.options[0].textContent = `Default · ${agentDefault(name, state, model)}`;
      }
      if (![...sel.options].some(option => option.value === value)) {
        const option = doc.createElement('option');
        option.value = value;
        option.textContent = value;
        sel.appendChild(option);
      }
      sel.value = value;
      sel.classList.toggle('cfg-dflt', value === '');
    }
    const depthSub = $('[data-sub="depth"]');
    if (depthSub) {
      depthSub.textContent = DEPTH_NOTES[state.depth] ?? '';
      depthSub.hidden = !DEPTH_NOTES[state.depth];
    }
    const fable = $('[data-sub="deepModel-fable"]');
    if (fable) fable.hidden = state.deepModel !== 'fable';
    const low = $('[data-sub="deepModel-low"]');
    if (low) low.hidden = !(state.depth === 1 || state.depth === 2) || state.deepModel === 'opus';
    const planSub = $('[data-sub="gate:planning-approval"]');
    if (planSub) planSub.hidden = !state.gates['planning-approval'];

    // each row marked with the rule it breaks
    const badRows = new Map();
    for (const [field, message] of Object.entries(bad)) {
      const rowField = field.startsWith('agent:') ? field.split(':').slice(0, 2).join(':') : field;
      if (!badRows.has(rowField)) badRows.set(rowField, message);
    }
    for (const el of $$('[data-row]')) {
      const message = badRows.get(el.getAttribute('data-row'));
      el.classList.toggle('cfg-bad', Boolean(message));
      el.classList.toggle('cfg-changed', changed.includes(el.getAttribute('data-row')));
      const err = $(':scope > .cfg-err', el);
      if (err) {
        err.hidden = !message;
        err.textContent = message ? `${message} Nothing is saved until this is fixed.` : '';
      } else if (message && el.tagName === 'TR') {
        el.title = message;
      }
    }

    // the bar
    const count = changed.length;
    const nBad = badRows.size;
    const fileName = [plan.config.changed && 'config.yml', plan.overlay.changed && 'development overlay'].filter(Boolean).join(' and ') || 'config.yml';
    let text;
    let cls;
    if (nBad) [text, cls] = [`${fileName} · ${nBad} ${nBad === 1 ? 'setting' : 'settings'} to fix`, 'bad'];
    else if (count) [text, cls] = [`${fileName} · ${count} unsaved ${count === 1 ? 'change' : 'changes'}`, ''];
    else if (saved) [text, cls] = [`Saved ${String(saved.getHours()).padStart(2, '0')}:${String(saved.getMinutes()).padStart(2, '0')} · the next run uses it`, 'ok'];
    else if (!canWrite) [text, cls] = ['This browser cannot save files', 'off'];
    else if (!dir) [text, cls] = ['Not connected to .maister', 'off'];
    else [text, cls] = ['config.yml · no changes', 'clean'];
    file.className = `cfg-file${cls ? ` ${cls}` : ''}`;
    file.innerHTML = `<i></i><span>${escapeHtml(text)}</span>`;
    save.textContent = busy ? 'Saving…' : saved && !count ? 'Saved' : canWrite && !dir ? 'Save…' : 'Save';
    save.disabled = busy || !count || nBad > 0;

    // the notes
    const box = $('#cfg-note');
    const shown = noteHtml(note);
    box.hidden = !shown;
    box.className = `band cfg-note${shown ? ` ${shown.kind}` : ''}`;
    box.innerHTML = shown ? shown.html : '';
    const badBox = $('#cfg-bad');
    badBox.hidden = !nBad;
    if (nBad) {
      const first = [...badRows.keys()][0];
      const where = $(`[data-row="${first}"]`)?.closest('section')?.id ?? '';
      const lines = [...badRows.entries()].map(([field, message]) => `<li><b>${escapeHtml(labelOf(field))}:</b> ${escapeHtml(message)}</li>`).join('');
      badBox.innerHTML = `<div class="cfg-grow"><h3 class="t-sect">${nBad} ${nBad === 1 ? 'setting needs' : 'settings need'} fixing before you can save</h3><ul>${lines}</ul></div>${where ? `<a class="ctl" href="#${where}">Go to it</a>` : ''}`;
    }

    // the fallback: each changed file's text, its changed lines marked
    const fallback = $('#cfg-fallback');
    fallback.hidden = !(fallbackOpen && !canWrite);
    if (!fallback.hidden) fallback.innerHTML = fallbackHtml(plan, count, nBad);
  }

  function labelOf(field) {
    const el = $(`[data-row="${field}"]`);
    if (!el) return field;
    const label = el.tagName === 'TR' ? el.querySelector('td') : el.querySelector('.cfg-l b');
    return label ? label.firstChild.textContent : field;
  }

  function noteHtml(current) {
    if (!current) return null;
    if (current.kind === 'connect' && !dir) {
      return { kind: '', html: '<div class="cfg-grow"><h3 class="t-sect">Connect this page to your .maister folder</h3><p>The first time you save, your browser asks once for access to the project\'s <code>.maister</code> folder, which holds <code>config.yml</code> and the development overlay. After that, Save writes them directly. On a Mac, press Cmd+Shift+. in the folder picker to show the hidden folder.</p></div><button type="button" class="ctl primary" data-act="connect">Choose the .maister folder…</button>' };
    }
    if (current.kind === 'folder') {
      return { kind: 'warn', html: `<div class="cfg-grow"><h3 class="t-sect">That folder is not .maister</h3><p>You chose <code>${escapeHtml(current.name)}</code>. Choose the <code>.maister</code> folder at your project's root.</p></div><button type="button" class="ctl primary" data-act="connect">Choose again…</button>` };
    }
    if (current.kind === 'other') {
      return { kind: 'warn', html: '<div class="cfg-grow"><h3 class="t-sect">That .maister folder is another project’s</h3><p>This page was made for a different project, so nothing was written. Choose the <code>.maister</code> folder of the project you ran <code>/dev-flow-lite:config</code> in.</p></div><button type="button" class="ctl primary" data-act="connect">Choose again…</button>' };
    }
    if (current.kind === 'stale') {
      return { kind: 'crit', html: `<div class="cfg-grow"><h3 class="t-sect">${escapeHtml(current.file)} changed on disk</h3><p>It changed after this page was made, so nothing was written. Run <code>/dev-flow-lite:config</code> again to load the settings as they are now.</p></div>` };
    }
    if (current.kind === 'saved') {
      return { kind: 'ok', html: `<div class="cfg-grow"><h3 class="t-sect">Saved</h3><p>Wrote ${escapeHtml(current.files.join(' and ') || 'nothing new')}. The next run uses these settings; a run already going keeps the ones it started with. Back in Claude Code, say you are done and the settings are checked.</p></div>` };
    }
    if (current.kind === 'error') {
      return { kind: 'crit', html: `<div class="cfg-grow"><h3 class="t-sect">Could not save</h3><p>${escapeHtml(current.text)}. ${current.wrote && current.wrote.length ? `${escapeHtml(current.wrote.join(' and '))} was saved; the development overlay was not.` : 'Nothing was changed.'}</p></div>` };
    }
    return null;
  }

  function fallbackHtml(plan, count, nBad) {
    const head = '<div class="band warn cfg-note"><div class="cfg-grow"><h3 class="t-sect">This browser cannot write the files directly</h3><p>Firefox and Safari do not let a page save to your project. Copy each file below into place, or download it and replace the old one. Changed lines are marked.</p></div></div>';
    if (!count) return `${head}<p class="t-meta">No setting has changed yet.</p>`;
    if (nBad) return `${head}<p class="t-meta">Fix the settings marked above first.</p>`;
    const parts = [];
    for (const [which, path] of [['config', '.maister/config.yml'], ['overlay', '.maister/workflows/development.overlay.yml']]) {
      const f = plan[which];
      if (!f.changed) continue;
      if (f.after === null) {
        parts.push(`<div class="cfg-file-h"><b><code>${path}</code></b><span class="pill warn">Delete this file</span></div><p class="t-meta">Nothing is left in it but <code>extends</code> and <code>version</code>.</p>`);
        continue;
      }
      const lines = markLines(f.before, f.after).map(line => (line.changed ? `<span class="cfg-ch">${escapeHtml(line.text) || ' '}</span>` : `${escapeHtml(line.text)}\n`)).join('');
      parts.push(`<div class="cfg-file-h"><b><code>${path}</code></b>${f.before === null ? '<span class="pill">New file</span>' : ''}<span class="cfg-grow"></span><button type="button" class="ctl" data-act="copy" data-file="${which}">Copy</button><button type="button" class="ctl primary" data-act="download" data-file="${which}">Download ${which === 'config' ? 'config.yml' : 'development.overlay.yml'}</button></div><pre class="cfg-code">${lines}</pre>`);
    }
    return head + parts.join('');
  }

  refresh();
}

function isMap(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
