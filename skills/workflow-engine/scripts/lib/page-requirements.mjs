/**
 * The requirements template: the page of `requirements-document.md`.
 *
 * It sits over the common page (`page.mjs`), which keeps the line, the
 * summary card and the foot; the template gains a clause on the line, gives
 * the page a title that carries the counts, replaces the tiles and puts its
 * views where the sections would be, in this order: the goal; the business
 * requirements and the technical requirements, one table each with the
 * priority as a mark; what is out of scope; the questions in two groups,
 * "Business and product" and "Technical", each question answered or open. A
 * band beside the tiles says how many questions need an answer. Every section
 * the template has no view for follows as written, in the document's order, and
 * so does a section whose shape departs: `shapeOf` prints what it expected.
 *
 * The view is drawn from the markdown alone; `readRequirements`
 * (`page-shape.mjs`) holds the rules the document is read by.
 */

import { escapeHtml } from '../../../mockup-studio/scripts/lib/render.mjs';
import { blocksHtml, inlineHtml } from './markdown.mjs';
import { plainText } from './page.mjs';
import { readRequirements } from './page-shape.mjs';

/** What each priority's mark looks like. */
const PRIORITY_KIND = { Must: 'acc', Should: 'info', Could: '' };

const attr = value => escapeHtml(String(value));
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const noLinks = options => ({ ...options, links: false });

/** The template for the requirements document. */
export function requirementsTemplate() {
  return {
    clause: () => 'requirements and questions as the document records them',
    compose,
  };
}

function compose({ blocks, options }) {
  const read = readRequirements(blocks);
  const consumed = new Set();
  const views = [];
  const rows = [];
  const plain = noLinks(options);

  if (read.goal) {
    consumed.add(read.goal);
    views.push(`<h2 class="t-sect" id="rq-goal">${numbered(views.length + 1, read.goal.heading.text, plain)}</h2>\n${blocksHtml(read.goal.blocks, options)}`);
    rows.push({ heading: { id: 'rq-goal', text: plainText(read.goal.heading.text) }, subs: [] });
  }

  for (const [key, id, hint] of [['business', 'rq-business', 'what the product must do'], ['technical', 'rq-technical', 'how it fits the code']]) {
    const table = read.tables[key];
    if (!table) continue;
    consumed.add(table.section);
    const text = plainText(table.section.heading.text);
    const extra = table.section.blocks.filter(block => block !== table.source);
    views.push([
      `<h2 class="t-sect" id="${id}">${numbered(views.length + 1, text, plain)} <span class="t-meta rq-hint">${escapeHtml(hint)}</span></h2>`,
      table.rows.length ? tableHtml(table.rows, plain) : '',
      extra.length ? blocksHtml(extra, options) : '',
    ].filter(Boolean).join('\n'));
    rows.push({ heading: { id, text }, subs: [], count: table.rows.length });
  }

  if (read.scope) {
    consumed.add(read.scope);
    views.push(`<h2 class="t-sect" id="rq-scope">${numbered(views.length + 1, read.scope.heading.text, plain)}</h2>\n${blocksHtml(read.scope.blocks, options)}`);
    rows.push({ heading: { id: 'rq-scope', text: plainText(read.scope.heading.text) }, subs: [] });
  }

  let open = 0;
  let answered = 0;
  if (read.groups && read.questions) {
    consumed.add(read.questions);
    const readable = read.groups.filter(group => group.questions !== null);
    for (const group of readable) {
      open += group.questions.filter(item => item.state === 'open').length;
      answered += group.questions.filter(item => item.state === 'answered').length;
    }
    const text = plainText(read.questions.heading.text);
    const firstGroup = read.questions.blocks.findIndex(block => block.type === 'heading' && block.level === 3);
    const lead = read.questions.blocks.slice(0, firstGroup === -1 ? 0 : firstGroup);
    // A group that departs is drawn as written, under its own heading.
    const groupsHtml = read.groups.map((group, at) => group.questions === null ? blocksHtml([group.heading, ...group.blocks], options) : groupHtml(group, at, plain));
    views.push(`<h2 class="t-sect" id="rq-questions">${numbered(views.length + 1, text, plain)} <span class="t-meta rq-hint">answered during the run, and still open</span></h2>\n${lead.length ? `${blocksHtml(lead, options)}\n` : ''}${groupsHtml.join('\n')}`);
    rows.push({
      heading: { id: 'rq-questions', text },
      subs: read.groups.map((group, at) => (group.questions === null ? null : { id: `rq-group-${at}`, text: group.name })).filter(Boolean),
      count: open + answered,
    });
  }

  const business = read.tables.business ? read.tables.business.rows.length : null;
  const technical = read.tables.technical ? read.tables.technical.rows.length : null;
  const head = open > 0 ? [needHtml(open)] : [];
  return { head, tiles: tilesOf({ business, technical, answered, open, drawn: Boolean(read.groups) }), views, consumed, rows, title: titleOf(blocks, (business ?? 0) + (technical ?? 0), open, Boolean(read.groups)) };
}

/** The heading's words behind a section number. */
function numbered(number, text, options) {
  return `<span class="doc-n">${number}</span> ${inlineHtml(text, options)}`;
}

/**
 * The page's title: the document's own, with the counts after it unless it
 * already says how many are open. Null keeps the title as written.
 */
function titleOf(blocks, requirements, open, drawn) {
  const first = blocks.find(block => block.type === 'heading');
  if (!first || !drawn || /\bopen\b/i.test(first.text)) return null;
  const counts = `${plural(requirements, 'requirement', 'requirements')}, ${open > 0 ? `${plural(open, 'question', 'questions')} still open` : 'no question open'}`;
  return `${first.text}: ${counts}`;
}

function tilesOf({ business, technical, answered, open, drawn }) {
  const tiles = [];
  // A table that reads has its tile, a table that says "None" one of 0.
  if (business !== null) tiles.push(['', business, 'business requirements', 'rq-business']);
  if (technical !== null) tiles.push(['', technical, 'technical requirements', 'rq-technical']);
  if (drawn) {
    tiles.push(['', answered, 'questions answered', 'rq-questions']);
    tiles.push([open > 0 ? 'rq-open' : '', open, 'questions open', 'rq-questions']);
  }
  if (!tiles.length) return null;
  const cell = ([kind, count, label, id]) => `<a${kind ? ` class="${kind}"` : ''} href="#${attr(id)}"><b>${count}</b>${escapeHtml(label)}</a>`;
  return `<div class="doc-tiles">${tiles.map(cell).join('')}</div>`;
}

/** The band that says how many questions wait for an answer. */
function needHtml(open) {
  return `<div class="band warn rq-need"><div class="t-row"><b><a href="#rq-questions">${plural(open, 'question needs', 'questions need')} an answer</a></b></div><p class="t-meta">Send ${open === 1 ? 'it' : 'them'} to whoever owns the decision. Each one names what it changes.</p></div>`;
}

function tableHtml(rows, options) {
  const body = rows.map(row => {
    const kind = PRIORITY_KIND[row.priority];
    return `<tr><td><span class="rq-id">${inlineHtml(row.id, options)}</span></td><td>${inlineHtml(row.requirement, options)}</td><td><span class="pill${kind ? ` ${kind}` : ''}">${escapeHtml(row.priority)}</span></td><td class="rq-src">${inlineHtml(row.source, options)}</td></tr>`;
  });
  return `<div class="scrollbox"><table class="doc-tbl rq-tbl">\n<thead><tr><th>Id</th><th>Requirement</th><th>Priority</th><th>Source</th></tr></thead>\n<tbody>\n${body.join('\n')}\n</tbody></table></div>`;
}

function groupHtml(group, at, options) {
  const open = group.questions.filter(item => item.state === 'open').length;
  const answered = group.questions.length - open;
  const items = group.questions.length ? group.questions.map(item => questionHtml(item, options)) : ['<p class="t-meta">No open questions</p>'];
  return `<div class="card flat rq-group" id="rq-group-${at}">\n<div class="rq-gh"><h3 class="t-row">${escapeHtml(group.name)}</h3><span class="t-meta">${answered} answered · ${open} open</span></div>\n${items.join('\n')}\n</div>`;
}

function questionHtml(item, options) {
  const done = item.state === 'answered';
  const state = `<span class="pill ${done ? 'ok' : 'warn'}">${done ? 'Answered' : 'Open'}</span>`;
  const detail = done
    ? `<div class="rq-a t-body"><b>Answer:</b> ${inlineHtml(item.answer ?? '', options)}</div>`
    : `<div class="rq-w t-body"><b>Why it matters:</b> ${inlineHtml(item.why ?? '', options)}${item.changes ? ` <b>What it changes:</b> ${inlineHtml(item.changes, options)}` : ''}</div>`;
  return `<div class="rq-q${done ? '' : ' rq-openq'}" id="rq-${attr(item.id.toLowerCase())}"><div class="rq-qt"><span class="rq-id">${escapeHtml(item.id)}</span>${state}<span>${inlineHtml(item.text, options)}</span></div>\n${detail}</div>`;
}
