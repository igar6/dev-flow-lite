/**
 * A small Mermaid-to-SVG renderer for the pages the engine draws.
 *
 * Zero dependencies, `node:` builtins only. The pages are self-contained and
 * load no script, so a ```mermaid fence is drawn here, at page-drawing time,
 * as inline SVG coloured by the page family's CSS variables (light and dark
 * mode both). Two diagram kinds are drawn — `flowchart`/`graph` and `gantt` —
 * which is what the architecture step writes. Anything else, or anything this
 * parser cannot read, returns null and the caller shows the source as before.
 *
 * Pure: same text, same bytes.
 */

const CHAR_W = 7;
const LINE_H = 16;
const PAD_X = 14;
const PAD_Y = 10;
const GAP_MAIN = 46;
const GAP_CROSS = 24;
const MARGIN = 12;

const BOX = 'fill:var(--surface-2,#f3f3f7);stroke:var(--border,#d6d6df);stroke-width:1';
const TEXT = 'fill:var(--text,#1d1d24);font:12px system-ui,-apple-system,"Segoe UI",sans-serif';
const DIM = 'fill:var(--dim,#6b6b78);font:11px system-ui,-apple-system,"Segoe UI",sans-serif';
const LINE = 'stroke:var(--dim,#6b6b78);stroke-width:1.2;fill:none';
const ACCENT = 'var(--accent,#4f46e5)';

export function renderMermaid(source) {
  try {
    const lines = String(source).split(/\r?\n/).map(l => l.replace(/%%.*$/, '').trim()).filter(Boolean);
    if (lines.length === 0) return null;
    const head = lines[0];
    if (/^(flowchart|graph)\b/i.test(head)) return flowchart(lines);
    if (/^gantt\b/i.test(head)) return gantt(lines.slice(1));
    return null;
  } catch {
    return null;
  }
}

function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function labelLines(raw) {
  return String(raw).replace(/^"|"$/g, '').split(/<br\s*\/?>/i).map(s => s.replace(/<[^>]+>/g, '').trim());
}

function textBlock(lines, cx, cy, style = TEXT) {
  const top = cy - ((lines.length - 1) * LINE_H) / 2;
  return lines.map((l, i) => `<text x="${cx}" y="${(top + i * LINE_H).toFixed(1)}" text-anchor="middle" dominant-baseline="central" style="${style}">${esc(l)}</text>`).join('');
}

function svgOpen(w, h, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" style="max-width:100%;height:auto" role="img" aria-label="${esc(label)}">` +
    `<defs><marker id="mm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" style="fill:var(--dim,#6b6b78)"/></marker></defs>`;
}

/* ---------- flowchart ---------- */

const SHAPE_RE = /^([A-Za-z0-9_\-.]+)\s*(\(\[.*?\]\)|\[\[.*?\]\]|\[\(.*?\)\]|\(\(.*?\)\)|\{\{.*?\}\}|\[.*?\]|\(.*?\)|\{.*?\}|>.*?\])?/;
const EDGE_RE = /^\s*(-->|---|-\.->|-\.-|==>|===|--[^->]+-->|--[^->]+---)\s*(\|([^|]*)\|)?\s*/;

function parseNode(text, nodes, classes) {
  const m = SHAPE_RE.exec(text);
  if (!m) return null;
  const id = m[1];
  let rest = text.slice(m[0].length);
  let shape = 'rect';
  let label = null;
  if (m[2]) {
    const s = m[2];
    if (s.startsWith('{{')) { shape = 'hex'; label = s.slice(2, -2); }
    else if (s.startsWith('{')) { shape = 'diamond'; label = s.slice(1, -1); }
    else if (s.startsWith('((')) { shape = 'round'; label = s.slice(2, -2); }
    else if (s.startsWith('([')) { shape = 'round'; label = s.slice(2, -2); }
    else if (s.startsWith('[[') || s.startsWith('[(')) { label = s.slice(2, -2); }
    else if (s.startsWith('(')) { shape = 'round'; label = s.slice(1, -1); }
    else if (s.startsWith('>')) { label = s.slice(1, -1); }
    else { label = s.slice(1, -1); }
  }
  const cls = /^:::([\w-]+)/.exec(rest);
  if (cls) { classes[id] = cls[1]; rest = rest.slice(cls[0].length); }
  if (!nodes.has(id)) nodes.set(id, { id, label: id, shape: 'rect', order: nodes.size });
  if (label !== null) Object.assign(nodes.get(id), { label, shape });
  return { id, rest };
}

function flowchart(lines) {
  const dir = (/^\S+\s+(TD|TB|BT|LR|RL)/i.exec(lines[0])?.[1] || 'TD').toUpperCase();
  const horizontal = dir === 'LR' || dir === 'RL';
  const nodes = new Map();
  const edges = [];
  const classes = {};
  const styles = {};
  for (const line of lines.slice(1)) {
    if (/^(subgraph|end$|direction|classDef|click|linkStyle)/.test(line)) continue;
    const st = /^style\s+(\S+)\s+(.*)$/.exec(line);
    if (st) { styles[st[1]] = st[2]; continue; }
    const cl = /^class\s+(\S+)\s+(\S+)/.exec(line);
    if (cl) { for (const id of cl[1].split(',')) classes[id] = cl[2]; continue; }
    {
      let first = parseNode(line, nodes, classes);
      if (!first) continue;
      let rest = first.rest;
      while (rest.trim()) {
        const e = EDGE_RE.exec(rest);
        if (!e) break;
        let label = e[3] ?? null;
        const inline = /^--([^->]+)-->|^--([^->]+)---/.exec(e[1]);
        if (inline) label = (inline[1] ?? inline[2]).trim();
        const next = parseNode(rest.slice(e[0].length), nodes, classes);
        if (!next) break;
        edges.push({ from: first.id, to: next.id, label, dashed: e[1].includes('.'), arrow: e[1].endsWith('>') });
        first = next;
        rest = next.rest;
      }
    }
  }
  if (nodes.size === 0) return null;

  // layers: longest path from the sources, back edges (cycles) ignored
  const list = [...nodes.values()];
  const out = new Map(list.map(n => [n.id, []]));
  for (const e of edges) if (e.from !== e.to) out.get(e.from).push(e.to);
  const layer = new Map(list.map(n => [n.id, 0]));
  const state = new Map();
  const order = [];
  const visit = id => {
    state.set(id, 1);
    for (const t of out.get(id)) if (!state.has(t)) visit(t);
    state.set(id, 2);
    order.push(id);
  };
  for (const n of list) if (!state.has(n.id)) visit(n.id);
  order.reverse();
  const pos = new Map(order.map((id, i) => [id, i]));
  for (const id of order) for (const t of out.get(id)) if (pos.get(t) > pos.get(id)) layer.set(t, Math.max(layer.get(t), layer.get(id) + 1));

  for (const n of list) {
    n.lines = labelLines(n.label);
    const tw = Math.max(...n.lines.map(l => l.length)) * CHAR_W;
    n.w = Math.max(60, tw + PAD_X * 2 + (n.shape === 'diamond' || n.shape === 'hex' ? 24 : 0));
    n.h = n.lines.length * LINE_H + PAD_Y * 2 + (n.shape === 'diamond' ? 12 : 0);
  }
  const layers = [];
  for (const n of list) (layers[layer.get(n.id)] ||= []).push(n);
  for (const l of layers) l.sort((a, b) => a.order - b.order);

  // main axis = down (TD) or right (LR)
  const mainSize = n => (horizontal ? n.w : n.h);
  const crossSize = n => (horizontal ? n.h : n.w);
  const layerMain = layers.map(l => Math.max(...l.map(mainSize)));
  const layerCross = layers.map(l => l.reduce((s, n) => s + crossSize(n), 0) + GAP_CROSS * (l.length - 1));
  const crossMax = Math.max(...layerCross);
  let m = MARGIN;
  layers.forEach((l, i) => {
    let c = MARGIN + (crossMax - layerCross[i]) / 2;
    for (const n of l) {
      const mc = m + layerMain[i] / 2;
      const cc = c + crossSize(n) / 2;
      n.cx = horizontal ? mc : cc;
      n.cy = horizontal ? cc : mc;
      c += crossSize(n) + GAP_CROSS;
    }
    m += layerMain[i] + GAP_MAIN;
  });
  const mainTotal = m - GAP_MAIN + MARGIN;
  const crossTotal = crossMax + MARGIN * 2;
  const W = Math.ceil(horizontal ? mainTotal : crossTotal);
  const H = Math.ceil(horizontal ? crossTotal : mainTotal);
  if (dir === 'BT' || dir === 'RL') for (const n of list) { if (horizontal) n.cx = W - n.cx; else n.cy = H - n.cy; }

  const edgeSvg = edges.map(e => {
    const a = nodes.get(e.from), b = nodes.get(e.to);
    const [x1, y1] = border(a, b.cx, b.cy), [x2, y2] = border(b, a.cx, a.cy);
    const dash = e.dashed ? ';stroke-dasharray:5 4' : '';
    let s = `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" style="${LINE}${dash}"${e.arrow ? ' marker-end="url(#mm-arrow)"' : ''}/>`;
    if (e.label) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, w = e.label.length * 6.2 + 10;
      s += `<rect x="${(mx - w / 2).toFixed(1)}" y="${(my - 9).toFixed(1)}" width="${w.toFixed(1)}" height="18" rx="4" style="fill:var(--surface,#fff)"/>` + textBlock([e.label], mx, my, DIM);
    }
    return s;
  }).join('');

  const nodeSvg = list.map(n => {
    const own = styles[n.id] || '';
    const fill = /fill:\s*([^,;]+)/.exec(own)?.[1];
    const color = /(?:^|,)\s*color:\s*([^,;]+)/.exec(own)?.[1];
    const boxStyle = fill ? `fill:${fill};stroke:${fill}` : (classes[n.id] ? `fill:var(--surface-2,#f3f3f7);stroke:${ACCENT};stroke-width:1.5` : BOX);
    const txt = color ? `fill:${color};font:600 12px system-ui,-apple-system,"Segoe UI",sans-serif` : TEXT;
    const x = n.cx - n.w / 2, y = n.cy - n.h / 2;
    let shape;
    if (n.shape === 'diamond') shape = `<polygon points="${n.cx},${y} ${x + n.w},${n.cy} ${n.cx},${y + n.h} ${x},${n.cy}" style="${boxStyle}"/>`;
    else if (n.shape === 'hex') { const k = 12; shape = `<polygon points="${x + k},${y} ${x + n.w - k},${y} ${x + n.w},${n.cy} ${x + n.w - k},${y + n.h} ${x + k},${y + n.h} ${x},${n.cy}" style="${boxStyle}"/>`; }
    else shape = `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h.toFixed(1)}" rx="${n.shape === 'round' ? n.h / 2 : 7}" style="${boxStyle}"/>`;
    return shape + textBlock(n.lines, n.cx, n.cy, txt);
  }).join('');

  return svgOpen(W, H, 'flowchart') + edgeSvg + nodeSvg + '</svg>';
}

/** Where the line from n's centre toward (tx, ty) leaves n's box. */
function border(n, tx, ty) {
  const dx = tx - n.cx, dy = ty - n.cy;
  if (dx === 0 && dy === 0) return [n.cx, n.cy];
  const sx = dx === 0 ? Infinity : (n.w / 2) / Math.abs(dx);
  const sy = dy === 0 ? Infinity : (n.h / 2) / Math.abs(dy);
  const s = Math.min(sx, sy);
  return [n.cx + dx * s, n.cy + dy * s];
}

/* ---------- gantt ---------- */

const UNIT = { ms: 1 / 86400000, s: 1 / 86400, m: 1 / 1440, h: 1 / 24, d: 1, w: 7 };

function gantt(lines) {
  let title = '';
  let numeric = false;
  let section = '';
  const tasks = [];
  const byId = new Map();
  const toNum = v => {
    if (numeric) { const n = Number(v); return Number.isFinite(n) ? n : null; }
    const t = Date.parse(v);
    return Number.isFinite(t) ? t / 86400000 : null;
  };
  const duration = v => {
    const m = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)?$/.exec(v);
    return m ? Number(m[1]) * (numeric && !m[2] ? 1 : UNIT[m[2] || 'd']) : null;
  };
  for (const line of lines) {
    let m;
    if ((m = /^title\s+(.*)$/.exec(line))) { title = m[1]; continue; }
    if ((m = /^dateFormat\s+(.*)$/.exec(line))) { numeric = /^x$/i.test(m[1].trim()); continue; }
    if (/^(axisFormat|tickInterval|excludes|todayMarker|weekday|includes)\b/.test(line)) continue;
    if ((m = /^section\s+(.*)$/.exec(line))) { section = m[1]; continue; }
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const name = line.slice(0, colon).trim();
    const parts = line.slice(colon + 1).split(',').map(s => s.trim()).filter(Boolean);
    const tags = [];
    while (parts.length && /^(done|active|crit|milestone)$/.test(parts[0])) tags.push(parts.shift());
    let id = null, startTok = null, endTok = null;
    if (parts.length >= 3) [id, startTok, endTok] = parts;
    else if (parts.length === 2) [startTok, endTok] = parts;
    else endTok = parts[0];
    const prev = tasks[tasks.length - 1];
    let start;
    if (startTok === null) start = prev ? prev.end : 0;
    else if ((m = /^after\s+(.+)$/.exec(startTok))) start = Math.max(...m[1].split(/\s+/).map(x => byId.get(x)?.end ?? 0));
    else start = toNum(startTok);
    if (start === null) return null;
    let end = duration(endTok ?? '');
    end = end !== null && !(numeric && /^\d+(\.\d+)?$/.test(endTok)) ? start + end : toNum(endTok);
    if (end === null) return null;
    const task = { name, section, tags, start, end };
    tasks.push(task);
    if (id) byId.set(id, task);
  }
  if (tasks.length === 0) return null;

  const t0 = Math.min(...tasks.map(t => t.start));
  const t1 = Math.max(...tasks.map(t => t.end));
  const span = t1 - t0 || 1;
  const sections = [...new Set(tasks.map(t => t.section))];
  const labelW = Math.max(80, ...sections.map(s => s.length * CHAR_W + 16));
  const chartW = 560;
  const rowH = 30;
  const top = MARGIN + (title ? 26 : 0) + 18;
  const W = MARGIN * 2 + labelW + chartW;
  const rows = sections.length;
  const H = top + rows * rowH + MARGIN;
  const x = v => MARGIN + labelW + ((v - t0) / span) * chartW;

  let svg = svgOpen(W, H, title || 'gantt chart');
  if (title) svg += `<text x="${W / 2}" y="${MARGIN + 10}" text-anchor="middle" style="${TEXT};font-weight:600">${esc(title)}</text>`;
  const step = niceStep(span);
  for (let v = Math.ceil(t0 / step) * step; v <= t1 + 1e-9; v += step) {
    const gx = x(v).toFixed(1);
    svg += `<line x1="${gx}" y1="${top - 4}" x2="${gx}" y2="${H - MARGIN}" style="stroke:var(--border,#e3e3ea);stroke-width:1;stroke-dasharray:3 3"/>`;
    svg += `<text x="${gx}" y="${top - 10}" text-anchor="middle" style="${DIM}">${esc(numeric ? fmt(v - t0) : fmt(v - t0) + 'd')}</text>`;
  }
  sections.forEach((s, i) => {
    const y = top + i * rowH;
    svg += `<text x="${MARGIN + labelW - 8}" y="${y + rowH / 2}" text-anchor="end" dominant-baseline="central" style="${TEXT}">${esc(s)}</text>`;
  });
  for (const t of tasks) {
    const i = sections.indexOf(t.section);
    const y = top + i * rowH + 4;
    const bx = x(t.start), bw = Math.max(2, x(t.end) - bx);
    const crit = t.tags.includes('crit');
    const style = crit
      ? 'fill:var(--surface-2,#ececf2);stroke:var(--dim,#9a9aa8);stroke-width:1;stroke-dasharray:3 2'
      : `fill:${ACCENT};opacity:${t.tags.includes('done') ? 0.55 : 0.9}`;
    svg += `<rect x="${bx.toFixed(1)}" y="${y}" width="${bw.toFixed(1)}" height="${rowH - 8}" rx="4" style="${style}"><title>${esc(t.name)}: ${fmt(t.start - t0)}–${fmt(t.end - t0)}</title></rect>`;
    if (t.name.length * 6.4 + 8 <= bw) {
      svg += `<text x="${(bx + bw / 2).toFixed(1)}" y="${y + (rowH - 8) / 2}" text-anchor="middle" dominant-baseline="central" style="${crit ? DIM : 'fill:#fff;font:600 11px system-ui,-apple-system,&quot;Segoe UI&quot;,sans-serif'}">${esc(t.name)}</text>`;
    }
  }
  return svg + '</svg>';
}

function niceStep(span) {
  const raw = span / 8;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const k of [1, 2, 5, 10]) if (raw <= k * p) return k * p;
  return 10 * p;
}

function fmt(v) {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
