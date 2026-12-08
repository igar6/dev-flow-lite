// family:bar
/*
 * The family's script. It defines one global, MAISTER_FAMILY, and starts by itself only on a page
 * whose <body> carries data-fam-name, which a drawn document page and a filled explainer do. A page
 * is complete with no script: this only draws the bar (the run's title, the page's name, the "Pages"
 * control and the light and dark switch), adds the dark side when the system is set to dark, marks
 * the contents entry of the section being read and shows that entry's third-level headings alone,
 * rewrites each <time> to the reader's local time and opens every fold for printing. It reads the
 * run's data once by a script element, the way the dashboard reads it: when the data lists the run's
 * pages, the title links to the dashboard, the menu lists the pages and the spans naming a sibling
 * page or file become links; when it does not, each link to a sibling file becomes plain text. On
 * the implementation plan's page it also hides the "Progress as recorded" line and reloads the page
 * once the run's progress has moved. Anywhere else it starts nothing until its caller calls
 * MAISTER_FAMILY.bar(options). It fetches nothing, keeps nothing and makes no network call.
 */
var MAISTER_FAMILY = (function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /** The dark side when the system is set to dark; the page is light otherwise, and nothing is stored. */
  function setSide(root) {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) root.classList.add('dark');
  }

  /** The bar drawn so far, whether the first call has set the side, and whether the pages menu is open. */
  var drawn = { bar: null, sided: false, open: false, close: null, anchor: null, listening: false };

  function part(doc, tag, cls, text) {
    var el = doc.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  /** Whether the run's data lists its pages, which is how a page tells its siblings are there. */
  function hasPages(data) {
    return !!(data && Object.prototype.toString.call(data.pages) === '[object Array]');
  }

  /**
   * The pages menu's lines from the data's `pages`, written entries only, in their order: the
   * dashboard; each phase's title as a group label over its document rows; the group
   * "Explainers"; the group "Mockups". A line is `{group}` or `{name, href, current}`, `current`
   * on the row whose address is `page`.
   */
  function menuOf(data, page) {
    var lines = [];
    if (!hasPages(data)) return lines;
    var titles = {};
    var phases = data.phases || [];
    for (var i = 0; i < phases.length; i++) {
      if (phases[i] && phases[i].id !== undefined) titles[phases[i].id] = phases[i].name || phases[i].id;
    }
    var label = null;
    for (var j = 0; j < data.pages.length; j++) {
      var entry = data.pages[j];
      if (!entry || !entry.written || typeof entry.href !== 'string') continue;
      var group = null;
      if (entry.kind === 'explainer') group = 'Explainers';
      else if (entry.kind === 'mockups') group = 'Mockups';
      else if (entry.kind !== 'dashboard') group = titles[entry.phase] || entry.phase || '';
      if (group !== null && group !== label) lines.push({ group: group });
      label = group;
      lines.push({ name: entry.name || entry.href, href: entry.href, current: entry.href === page });
    }
    return lines;
  }

  /** The prefix that turns an address from the run directory into one from this page: the dashboard's folder. */
  function prefixOf(home) {
    if (typeof home !== 'string' || home === '') return '';
    var at = home.lastIndexOf('/');
    return at === -1 ? '' : home.slice(0, at + 1);
  }

  /** Whether `node` is `el` or sits inside it. */
  function inside(node, el) {
    for (var at = node; at; at = at.parentNode) {
      if (at === el) return true;
    }
    return false;
  }

  /**
   * The "Pages" control and its menu, closed unless it was open before this draw. The menu takes
   * the keys its role names: opened by the control, or by the down arrow on it, it puts the focus
   * on its first row, and on its last when the up arrow opened it; the arrows move between the
   * rows and go round the ends, Home and End go to the first and the last row, Space follows a row
   * as Enter does, Tab closes the menu and moves on, and Escape closes it with the focus back on
   * the control, as closing it by the control does; a click anywhere outside the control and the menu
   * closes it and leaves the focus where the click put it.
   */
  function pagesControl(doc, lines, prefix) {
    var anchor = part(doc, 'div', 'fam-anchor');
    var button = part(doc, 'button', 'fam-pages', 'Pages ');
    button.setAttribute('type', 'button');
    button.setAttribute('aria-haspopup', 'true');
    button.appendChild(part(doc, 'span', 'fam-caret', '▾'));
    var menu = part(doc, 'div', 'fam-menu');
    menu.setAttribute('role', 'menu');
    var rows = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line.group !== undefined) {
        menu.appendChild(part(doc, 'div', 'fam-group', line.group));
        continue;
      }
      var row = part(doc, 'a', line.current ? 'fam-row fam-cur' : 'fam-row', line.name);
      row.setAttribute('href', prefix + line.href);
      row.setAttribute('role', 'menuitem');
      row.setAttribute('tabindex', '-1');
      if (line.current) {
        row.setAttribute('aria-current', 'page');
        row.appendChild(part(doc, 'span', 'fam-end', 'this page'));
      }
      rows.push(row);
      menu.appendChild(row);
    }
    function show(open) {
      drawn.open = open;
      menu.hidden = !open;
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    /** The focus on the row at `at`, counted round the ends. */
    function reach(at) {
      if (rows.length) rows[(at + rows.length) % rows.length].focus();
    }
    drawn.close = function () {
      if (drawn.open) show(false);
    };
    drawn.anchor = anchor;
    show(drawn.open);
    button.addEventListener('click', function () {
      show(!drawn.open);
      if (drawn.open) reach(0);
      else button.focus();
    });
    anchor.addEventListener('keydown', function (event) {
      var key = event ? event.key : '';
      var open = drawn.open;
      var on = rows.indexOf(doc.activeElement);
      if (key === 'Tab') {
        if (open) show(false);
        return;
      }
      if (key === 'Escape' && open) {
        show(false);
        button.focus();
      } else if (key === 'ArrowDown' || key === 'ArrowUp') {
        var step = key === 'ArrowDown' ? 1 : -1;
        if (!open) show(true);
        reach(on === -1 ? (step === 1 ? 0 : -1) : on + step);
      } else if (key === 'Home' && open) reach(0);
      else if (key === 'End' && open) reach(-1);
      else if ((key === ' ' || key === 'Spacebar') && on !== -1) rows[on].click();
      else return;
      // The key was the menu's: the page does not scroll by it, and nothing around the bar takes it too.
      event.preventDefault();
      event.stopPropagation();
    });
    anchor.appendChild(button);
    anchor.appendChild(menu);
    return anchor;
  }

  /**
   * What in the bar holds the focus, to hand it back once the bar is drawn again: the element's
   * class, its address when it is a link, and how far the menu is scrolled; null when the focus
   * is anywhere else.
   */
  function heldIn(doc, el) {
    var at = doc.activeElement;
    if (!el || !at || at === el || !inside(at, el)) return null;
    var cls = String(at.className).split(' ')[0];
    if (!cls) return null;
    var menu = el.querySelector('.fam-menu');
    return { cls: cls, href: at.getAttribute('href'), top: menu ? menu.scrollTop : 0 };
  }

  /**
   * The focus handed back after a draw, the page left where it is scrolled: to the same menu row
   * by its address, and to the menu's first row when that row is no longer listed; to the title,
   * the control or the switch when one of them held it.
   */
  function handBack(el, held) {
    var menu = el.querySelector('.fam-menu');
    if (menu && held.top) menu.scrollTop = held.top;
    var same = el.querySelectorAll('.' + held.cls);
    var to = same[0] || null;
    for (var i = 0; i < same.length; i++) {
      if (same[i].getAttribute('href') === held.href) to = same[i];
    }
    if (to) to.focus({ preventScroll: true });
  }

  /**
   * The bar at the top of the page: the run's title, the page's name, the "Pages" control and the
   * light and dark switch. `options` are `data` (the run's data, or null), `name` (the page's
   * name), `title` (the run's title, else the data's), `page` and `home` (the page's address and
   * the dashboard's: `page` from the run directory, `home` from this page) and `theme` (false
   * draws no switch). Once `data` lists the run's pages the title links to `home`, when there is
   * one, and the menu lists the pages; before that the title is text and the control is absent.
   * Called again it draws the bar again in place, the menu as open as it was and the focus where
   * it was: on the same row of the menu, or on its first row when that row is gone. The first
   * call sets the dark side by the system's setting; the switch changes the page while it is open
   * and stores nothing. Inside another page's frame the bar is the "Pages" control only.
   */
  function bar(options) {
    var opts = options || {};
    var doc = document;
    var root = doc.body;
    if (!drawn.sided) {
      drawn.sided = true;
      setSide(root);
    }
    var data = opts.data || null;
    var listed = hasPages(data);
    var framed = window.self !== window.top;
    if (framed && !listed) return null;
    var title = opts.title || (data && data.task && data.task.title) || opts.name || '';
    var el = drawn.bar;
    if (!el) {
      el = part(doc, 'div', 'fam-bar');
      root.insertBefore(el, root.firstChild);
      drawn.bar = el;
    }
    if (!drawn.listening) {
      drawn.listening = true;
      // A click anywhere outside the control and its menu closes the menu; the focus stays where the click put it.
      window.addEventListener('click', function (event) {
        if (drawn.open && drawn.close && !(event && inside(event.target, drawn.anchor))) drawn.close();
      });
    }
    var held = heldIn(doc, el);
    el.className = framed ? 'fam-bar fam-slim' : 'fam-bar';
    el.textContent = '';
    var prefix = prefixOf(opts.home);
    if (framed) {
      el.appendChild(pagesControl(doc, menuOf(data, opts.page), prefix));
      el.appendChild(part(doc, 'span', 'fam-grow'));
      if (held) handBack(el, held);
      return el;
    }
    var home = listed && typeof opts.home === 'string' && opts.home !== '';
    var run = part(doc, home ? 'a' : 'span', 'fam-run', title);
    if (home) run.setAttribute('href', opts.home);
    el.appendChild(run);
    if (opts.name && opts.name !== title) {
      el.appendChild(part(doc, 'span', 'fam-sep', '›'));
      el.appendChild(part(doc, 'span', 'fam-here', opts.name));
    }
    if (listed) el.appendChild(pagesControl(doc, menuOf(data, opts.page), prefix));
    el.appendChild(part(doc, 'span', 'fam-grow'));
    if (opts.theme !== false) {
      var flip = part(doc, 'button', 'fam-switch', '\u25D0');
      flip.setAttribute('type', 'button');
      flip.setAttribute('aria-label', 'Light or dark');
      flip.setAttribute('title', 'Light or dark');
      flip.addEventListener('click', function () {
        root.classList.toggle('dark');
      });
      el.appendChild(flip);
    }
    if (held) handBack(el, held);
    return el;
  }

  function two(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /** Each <time datetime> as the reader's local "D Mon, HH:MM", without the zone. */
  function localTimes(doc) {
    var times = doc.querySelectorAll('time[datetime]');
    for (var i = 0; i < times.length; i++) {
      var at = new Date(times[i].getAttribute('datetime'));
      if (isNaN(at.getTime())) continue;
      times[i].textContent = at.getDate() + ' ' + MONTHS[at.getMonth()] + ', ' + two(at.getHours()) + ':' + two(at.getMinutes());
    }
  }

  /**
   * The contents entry of the section being read is marked, and only its third-level headings
   * show; with no script every entry shows its own.
   */
  function markContents(doc) {
    var toc = doc.querySelector('.fs-toc');
    if (!toc) return;
    var rows = toc.querySelectorAll('a.row[data-section]');
    var subs = toc.querySelectorAll('a.row[data-under]');
    var heads = [];
    for (var i = 0; i < rows.length; i++) {
      var head = doc.getElementById(rows[i].getAttribute('data-section'));
      if (head) heads.push({ row: rows[i], head: head, id: rows[i].getAttribute('data-section') });
    }
    if (!heads.length) return;
    var current = null;
    function update() {
      var at = heads[0];
      for (var j = 0; j < heads.length; j++) {
        if (heads[j].head.getBoundingClientRect().top <= 80) at = heads[j];
      }
      if (at === current) return;
      current = at;
      for (var k = 0; k < heads.length; k++) heads[k].row.classList.toggle('cur', heads[k] === at);
      for (var m = 0; m < subs.length; m++) subs[m].hidden = subs[m].getAttribute('data-under') !== at.id;
    }
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
  }

  /** Every fold opened for printing, and closed again after, as each was. */
  function foldsForPrint(doc) {
    var opened = [];
    window.addEventListener('beforeprint', function () {
      var folds = doc.querySelectorAll('details:not([open])');
      for (var i = 0; i < folds.length; i++) {
        folds[i].open = true;
        opened.push(folds[i]);
      }
    });
    window.addEventListener('afterprint', function () {
      while (opened.length) opened.pop().open = false;
    });
  }

  /**
   * The progress a plan's page is drawn with, from the run's data: the implementation phase's count
   * of groups done and the last wave started, as "<done>:<wave>"; null when no phase carries one.
   */
  function progressOf(data) {
    var phases = data && data.phases;
    if (!phases || !phases.length) return null;
    for (var i = 0; i < phases.length; i++) {
      var p = phases[i] && phases[i].progress;
      if (!p || typeof p.groups_done !== 'number') continue;
      var last = 0;
      var waves = p.waves || [];
      for (var j = 0; j < waves.length; j++) {
        if (waves[j] && waves[j].started !== null && waves[j].wave > last) last = waves[j].wave;
      }
      return p.groups_done + ':' + last;
    }
    return null;
  }

  /** The run's data read once, by a script element for <root>/dashboard-data.js; `done` gets it, or null. */
  function readData(doc, root, done) {
    var tag = doc.createElement('script');
    tag.src = root + '/dashboard-data.js?t=' + Date.now();
    tag.onload = function () {
      tag.remove();
      done(window.MAISTER_DATA || null);
    };
    tag.onerror = function () {
      tag.remove();
      done(null);
    };
    doc.body.appendChild(tag);
  }

  /**
   * On the plan's page: the "Progress as recorded" line hidden, the run's data read every five
   * seconds, and the page reloaded when the progress there no longer matches the page's own, since
   * the engine has by then drawn the page again.
   */
  function followProgress(doc) {
    var drawn = doc.body.getAttribute('data-fam-progress');
    if (drawn === null) return;
    var lines = doc.querySelectorAll('.pl-asof');
    for (var i = 0; i < lines.length; i++) lines[i].hidden = true;
    var root = doc.body.getAttribute('data-fam-root') || '.';
    setInterval(function () {
      readData(doc, root, function (data) {
        var now = progressOf(data);
        if (now !== null && now !== drawn) window.location.reload();
      });
    }, 5000);
  }

  /**
   * Whether an address leads to a sibling file: a relative path, neither an in-page anchor nor
   * an address with a scheme (a web address among them), nor one from the root of a host.
   */
  function isSibling(href) {
    if (typeof href !== 'string') return false;
    var value = href.replace(/^\s+|\s+$/g, '');
    if (value === '' || value.charAt(0) === '#' || value.charAt(0) === '/' || value.charAt(0) === '\\') return false;
    return !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(value);
  }

  /** One element put in place of another, the old one's children moved into it. */
  function swap(old, el) {
    while (old.firstChild) el.appendChild(old.firstChild);
    old.parentNode.replaceChild(el, old);
  }

  /** A span carrying a link turned into the link, in a new tab with the new-tab mark. */
  function linkSpan(doc, span) {
    var a = part(doc, 'a', span.className);
    a.setAttribute('href', span.getAttribute('data-href'));
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
    swap(span, a);
    a.appendChild(doc.createTextNode(' '));
    a.appendChild(part(doc, 'span', 'fam-nt', '↗'));
  }

  /** The spans of the given kinds turned into links. */
  function linkSpans(doc, kinds) {
    var spans = doc.querySelectorAll('span.fam-link[data-href]');
    for (var i = 0; i < spans.length; i++) {
      if (kinds.indexOf(spans[i].getAttribute('data-kind')) !== -1) linkSpan(doc, spans[i]);
    }
  }

  /** Each link to a sibling file turned into its own text, for a page that cannot tell its siblings are there. */
  function plainSiblings(doc) {
    var links = doc.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      if (isSibling(links[i].getAttribute('href'))) swap(links[i], part(doc, 'span', 'fs-plain'));
    }
  }

  function start() {
    var doc = document;
    var body = doc.body;
    var root = body.getAttribute('data-fam-root');
    var facts = {
      data: null,
      name: body.getAttribute('data-fam-name'),
      title: body.getAttribute('data-fam-title'),
      page: body.getAttribute('data-fam-page'),
      home: root === null ? null : root + '/dashboard.html',
    };
    bar(facts);
    linkSpans(doc, ['web']);
    localTimes(doc);
    markContents(doc);
    foldsForPrint(doc);
    followProgress(doc);
    function arrived(data) {
      if (!hasPages(data)) {
        plainSiblings(doc);
        return;
      }
      facts.data = data;
      bar(facts);
      linkSpans(doc, ['page', 'file', 'source']);
    }
    if (root === null) arrived(null);
    else readData(doc, root, arrived);
  }

  if (typeof document !== 'undefined' && document.body && document.body.hasAttribute('data-fam-name')) start();

  return { start: start, bar: bar, progressOf: progressOf, menuOf: menuOf, isSibling: isSibling };
})();
// /family:bar

/*
 * The workflow dashboard's own code. It reads the run's data from dashboard-data.js beside the page
 * by adding a script element every five seconds and, when the data changed, draws the page from it
 * alone and the family's bar with it. It makes no network call and stores nothing; open rows and
 * the open description are kept only while the page is open. This file is maintained in the plugin's
 * orchestrator-framework assets and copied into each run; do not edit a run's copy.
 */

let lastSnapshot = null;   // the data last drawn, as JSON: a change is a change of content
let lastChangeTs = 0;      // when the data last changed
let lastReadTs = 0;        // when the data file was last read
let lastData = null;
let picked = null;          // the phase a reader picked: an id, "" for the whole run, null for the page's own choice
let descOpen = false;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fileName(p) { const seg = String(p).split("/"); return seg[seg.length - 1]; }
function list(value) { return Array.isArray(value) ? value : []; }
function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }

/* Risks and decisions arrive typed ({risk, tag, change}, {decision, by}); a data
   file projected before they were is still read, as plain strings. */
function riskOf(r) {
  if (r && typeof r === "object") return { risk: r.risk || "", tag: r.tag || "open", change: r.change || null, step: r.step_title || r.step || null };
  const text = String(r);
  return { risk: text, tag: (/^resolved:/i.test(text.trim()) || /\(resolved\b/i.test(text)) ? "resolved" : "open", change: null };
}
function isResolvedRisk(r) { return riskOf(r).tag === "resolved"; }
const TAG_ORDER = ["stop", "open", "later", "tradeoff", "followup", "resolved"];
const TAG_LABEL = { stop: "stop", open: "open", later: "later", tradeoff: "trade-off", followup: "follow-up", resolved: "resolved" };
const TAG_TONE = { stop: "crit", open: "warn", later: "info", resolved: "ok" };
const SOURCE_LABEL = { run: "Analysis", audit: "Audit", default: "Default", operator: "You", config: "Project config" };
/* A question a host answered while nobody was there: the host's own name, by its actor id. */
const HOST_LABEL = { copilot: "Copilot" };
/* A triage class as a reader names it, by the policy's class id; an unknown id reads as itself. */
const CLASS_WORDS = { "decide-alone": "the run decides it alone", record: "recorded for you", consult: "needs advice", approve: "needs your approval" };
function byTag(risks) {
  return risks.map(riskOf).sort((a, b) => TAG_ORDER.indexOf(a.tag) - TAG_ORDER.indexOf(b.tag));
}
function riskHtml(r) {
  /* A later item names the step of the run that settles it. */
  const label = (TAG_LABEL[r.tag] || r.tag) + (r.tag === "later" && r.step ? ": " + r.step : "");
  return '<span class="pill' + (TAG_TONE[r.tag] ? " " + TAG_TONE[r.tag] : "") + '">' + esc(label) + '</span> ' + esc(r.risk) +
    (r.change ? ' <span class="dim">→ ' + esc(r.change) + '</span>' : "");
}
/* A fix the run applied without asking, {finding, change} or a string: what was wrong → what changed. */
function fixHtml(f) {
  if (typeof f === "string") return esc(f);
  const finding = f.finding || f.issue || f.description || "";
  const change = f.change || f.fix || "";
  if (finding && change) return esc(finding) + ' <span class="dim">→ ' + esc(change) + '</span>';
  return esc(finding || change || JSON.stringify(f));
}
/* A relayed answer names the person it came from: "lee (via dana)", the machine's operator after "via". */
function onBehalf(name, via) {
  return typeof name === "string" && name.trim() ? name.trim() + " (via " + (via || "operator") + ")" : null;
}
function sourceChip(x) {
  if (!x || typeof x !== "object" || !SOURCE_LABEL[x.by]) return "";
  if (x.by === "run" && x.actor && x.actor.kind === "host") return '<span class="src host">' + esc(HOST_LABEL[x.actor.id] || x.actor.id || "Host") + '</span>';
  const named = x.answered_by && x.answered_by !== "operator" ? x.answered_by : null;
  const who = x.by === "operator" ? (onBehalf(x.on_behalf_of, named) || named || SOURCE_LABEL[x.by]) : SOURCE_LABEL[x.by];
  return '<span class="src ' + esc(x.by) + '">' + esc(who) + '</span>';
}
/* A choice the run held for approval: "Approved by …" once a checkpoint approved it, else "Held", or
   "Held — no choice yet" for a question no choice was taken for; then its class. */
function triageMarks(x) {
  if (!x || typeof x !== "object") return "";
  const t = x.triage && typeof x.triage === "object" ? x.triage : {};
  let html = "";
  if (x.approved && typeof x.approved === "object") html += '<span class="src approved">Approved by ' + esc(onBehalf(x.approved.on_behalf_of, x.approved.by) || (x.approved.by && x.approved.by !== "operator" ? x.approved.by : "you")) + '</span>';
  else if (t.held === true) html += '<span class="src held">' + (x.no_choice === true ? "Held — no choice yet" : "Held") + '</span>';
  if (typeof t.class === "string" && t.class) html += '<span class="src cls">' + esc(Object.prototype.hasOwnProperty.call(CLASS_WORDS, t.class) ? CLASS_WORDS[t.class] : t.class) + '</span>';
  return html;
}
/* An answer an earlier attempt gave to a question asked again: shown as history, never counted. */
function earlierNote(x) {
  return x && x.earlier ? ' <span class="pill">earlier answer' + (x.attempt ? ' · attempt ' + esc(x.attempt) : '') + '</span>' : '';
}

/* ===== times: every one shown is elapsed or a moment that passed ===== */

function two(n) { return n < 10 ? "0" + n : String(n); }
function stampOf(value) { const at = Date.parse(value); return isNaN(at) ? null : at; }
/* A moment as the reader's local "D Mon, HH:MM". */
function fmtWhen(value) {
  const at = stampOf(value);
  if (at === null) return null;
  const d = new Date(at);
  return d.getDate() + " " + MONTHS[d.getMonth()] + ", " + two(d.getHours()) + ":" + two(d.getMinutes());
}
/* A moment's clock time, "HH:MM", or the stamp as written when it is not a time. */
function fmtClock(value) {
  const at = stampOf(value);
  if (at === null) return String(value);
  const d = new Date(at);
  return two(d.getHours()) + ":" + two(d.getMinutes());
}
/* A span of time in words: "6 min", "1 h 12 min". */
function fmtSpan(ms) {
  if (!(ms >= 0)) return null;
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1 min";
  if (m < 60) return m + " min";
  return Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
}
/* A phase's duration as its row shows it: "43m", "1h 12m". */
function fmtDur(ms) {
  if (!(ms > 0)) return null;
  const m = Math.round(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return m + "m";
  return Math.floor(m / 60) + "h " + (m % 60) + "m";
}
/* How long ago the data last changed: "4 s ago", "3 min ago". */
function fmtAgo(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return s + " s ago";
  const m = Math.round(s / 60);
  if (m < 60) return m + " min ago";
  return Math.round(m / 60) + " h ago";
}
/* An elapsed time kept current while the page is open, from its first stamp. */
function elapsed(since, now) {
  const at = stampOf(since);
  return '<span class="db-elapsed" data-since="' + esc(since) + '">' + esc(fmtSpan(at === null ? NaN : now - at) || "") + '</span>';
}

/* ===== the data's parts ===== */

function phasesOf(d) { return list(d && d.phases); }
function isEnded(ph) { return ph.status === "completed" || ph.status === "skipped" || ph.status === "failed"; }
function doneCount(phases) { return phases.filter(p => p.status === "completed" || p.status === "skipped").length; }
function phaseName(d, id) { const ph = phasesOf(d).find(p => p.id === id); return ph ? (ph.name || ph.id) : id; }
function pagesOf(d) { return list(d && d.pages).filter(p => p && typeof p === "object" && typeof p.href === "string"); }
function pageAt(d, suffix) { return pagesOf(d).find(p => p.written && p.href.split("#")[0].endsWith(suffix)) || null; }

/* md links always open in a new tab (the dashboard stays put) */
function aLink(href, text, cls) {
  return '<a href="' + esc(href) + '" target="_blank" rel="noopener"' + (cls ? ' class="' + cls + '"' : '') + '>' + text + '</a>';
}
function pageLink(href, name) { return aLink(href, esc(name) + ' <span class="fs-nt">↗</span>'); }
function notWritten(page) { return esc(page.name) + ' — not written yet'; }

function findArtifact(phases, suffix) {
  for (const ph of phases) {
    for (const a of (ph.artifacts || [])) {
      if (a && a.path && String(a.path).endsWith(suffix)) return { art: a, phase: ph };
    }
  }
  return null;
}

function findAbsence(phases, suffix) {
  for (const ph of phases) {
    for (const x of (ph.absent || [])) {
      if (x && x.path && String(x.path).endsWith(suffix)) return x;
    }
  }
  return null;
}

/* interior progress reported by the skill owning a long phase; absent on older data files */
function progressLine(ph) {
  const p = ph.progress;
  if (!p || !(p.groups_total > 0)) return null;
  const done = p.groups_done > 0 ? p.groups_done : 0;
  const wave = p.current_wave != null && p.current_wave !== "" ? " · wave " + p.current_wave : "";
  return done + "/" + p.groups_total + " groups" + wave;
}

function progressNotes(ph) {
  const p = ph.progress || {};
  const out = [];
  for (const s of list(p.skipped)) out.push({ kind: "skipped", text: s });
  for (const r of list(p.reverted)) out.push({ kind: "sent back", text: r });
  return out;
}

/* The mockups folder a mockups page lives in, so the files it registered are its own. */
function mockupFolder(href) {
  const file = href.split("#")[0];
  const at = file.indexOf("/versions/");
  return at >= 0 ? file.slice(0, at) : file.slice(0, file.lastIndexOf("/"));
}

/* Whether a registered file is one of the pages the data lists: the page itself, its document's, or a mockups folder's. */
function coveredBy(d, ph, a) {
  return pagesOf(d).some(p => p.href === a.html || p.href.split("#")[0] === a.path ||
    (p.kind === "mockups" && p.phase === ph.id && (a.path === mockupFolder(p.href) || String(a.path).indexOf(mockupFolder(p.href) + "/") === 0)));
}

/* ===== kept helpers ===== */

const GROUP_TONE = { done: "ok", skipped: "skip", running: "run", reverted: "warn" };
function words(ids) { return ids.length < 2 ? ids.join("") : ids.slice(0, -1).join(", ") + " and " + ids[ids.length - 1]; }

/* The implementation phase's groups and the wave sentence, each part only when the data holds it. */
function waveParts(d, ph) {
  const p = ph.progress;
  if (!p || !Array.isArray(p.groups) || !p.groups.length) return "";
  const strip = '<div class="strip db-groups">' + p.groups.map(g => '<i class="' + (GROUP_TONE[g.state] || "") + '" title="Group ' + esc(g.group) + '"></i>').join("") + '</div>';
  const said = [];
  const wave = p.running_wave != null ? p.running_wave : p.current_wave;
  const lead = wave != null && p.waves_total > 0 ? '<b>Wave ' + esc(wave) + ' of ' + esc(p.waves_total) + '.</b> ' : "";
  const running = p.groups.filter(g => g.state === "running").map(g => String(g.group));
  if (running.length === 1) said.push("Group " + esc(running[0]) + " is running");
  if (running.length > 1) said.push("Groups " + esc(words(running)) + " are running side by side");
  const back = p.groups.filter(g => g.state === "reverted").map(g => "group " + esc(g.group) + " was sent back" + (g.at ? " at " + esc(fmtClock(g.at)) : ""));
  if (back.length) said.push(back.join(", "));
  let text = said.length ? said.join("; ") + ". " : "";
  text = text.charAt(0).toUpperCase() + text.slice(1);
  const count = p.groups_total > 0 ? esc(p.groups_done > 0 ? p.groups_done : 0) + " of " + esc(p.groups_total) + " groups are done. " : "";
  const plan = pageAt(d, "implementation-plan.html");
  return strip + '<p class="t-body">' + lead + text + count + (plan ? pageLink(plan.href, plan.name) : "") + '</p>';
}

/* The answer a checkpoint was stopped with: the gate card's, else the last answer recorded among the phase's decisions (a run asked in the terminal has no gate card). */
function stopAnswer(ph) {
  if (ph.gate && ph.gate.answer) return ph.gate.answer;
  const answered = list(ph.decisions).filter(x => x && typeof x === "object" && typeof x.option === "string" && x.decision);
  return answered.length ? answered[answered.length - 1].decision : "";
}

const STATUS_TONE = { in_progress: "acc", completed: "ok", failed: "crit", stopped: "crit", blocked: "warn" };
function updatedText(d, now) {
  const t = d.task || {};
  if (t.status === "completed" || t.status === "failed" || t.status === "stopped") return "updated " + (fmtWhen(d.generated) || "");
  return "updated " + fmtAgo(now - (lastChangeTs || now));
}
function phaseTime(ph, now) {
  const st = stampOf(ph.started);
  const en = stampOf(ph.completed);
  if (ph.status === "completed" && st !== null && en !== null) return fmtDur(en - st);
  if (ph.status === "in_progress" && st !== null) return fmtDur(now - st);
  return null;
}

/* Whether the cycle's full test suite ran: verification.suite_run, null when the run never recorded it. */
const SUITE_RUN_TEXT = {
  passed: "Test suite: ran and passed",
  failed: "Test suite: ran, with failures",
  skipped: "Test suite: not run again; it passed during implementation",
  not_run: "Test suite: not run"
};
function suiteRunText(v) {
  return SUITE_RUN_TEXT[v.suite_run] || "Test suite: whether it ran is not recorded";
}
const VERDICT_TONE = { passed: "ok", passed_with_issues: "warn", failed: "crit" };
function hasVerification(v) { return !!(v && (v.status || v.suite_run || list(v.issues).length)); }
function severityCounts(v) {
  const sev = {};
  for (const i of list(v.issues)) { const s = i.severity || "info"; sev[s] = (sev[s] || 0) + 1; }
  return Object.keys(sev).map(s => sev[s] + " " + s);
}

/* ===== the run as one story: the hero, its timeline, the phase a reader picks ===== */

/* A checkpoint: marked by the data, or, in a data file written before the mark, a node named for approving. */
function isCheckpoint(ph) { return ph.checkpoint === true || (ph.checkpoint === undefined && /approv/i.test(String(ph.id || ""))); }

/* Each phase that ran or is running, at its true place in time: a phase with no start of its own starts where the one before it ended. */
function spans(d, now) {
  const out = [];
  let prevEnd = null;
  const waitingNode = d.waiting && typeof d.waiting === "object" ? d.waiting.node : null;
  for (const ph of phasesOf(d)) {
    const st = ph.status || "pending";
    const ended = stampOf(ph.completed);
    if (st === "skipped") { if (ended !== null) prevEnd = Math.max(prevEnd === null ? ended : prevEnd, ended); continue; }
    const waiting = waitingNode === ph.id;
    let s = stampOf(ph.started);
    let e = ended;
    if (st === "in_progress" || waiting) { e = now; if (s === null) s = (waiting && stampOf(d.waiting.since)) || prevEnd; }
    if (s === null && e !== null) s = prevEnd === null ? e : prevEnd;
    out.push({ ph, s, e, st, waiting, gate: isCheckpoint(ph) });
    if (e !== null && (st === "completed" || st === "failed")) prevEnd = e;
  }
  return out;
}

/* Clock ticks a few apart, on round minutes. */
function ticksOf(t0, t1) {
  const steps = [1, 2, 5, 10, 15, 20, 30, 60, 120, 240, 480, 1440].map(m => m * 60000);
  const step = steps.find(x => (t1 - t0) / x <= 6) || steps[steps.length - 1];
  const out = [];
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) out.push(t);
  return out;
}

/* The picture: every phase a row, its bar at true scale; the run's work solid, a person's answer hatched. */
function timeline(d, now, sel) {
  const all = spans(d, now);
  const timed = all.filter(x => x.s !== null && x.e !== null);
  if (!timed.length) return "";
  const t0 = Math.min.apply(null, timed.map(x => x.s));
  let t1 = Math.max.apply(null, timed.map(x => x.e));
  if (t1 - t0 < 60000) t1 = t0 + 60000;
  const at = t => ((t - t0) / (t1 - t0) * 100).toFixed(3) + "%";
  const ticks = ticksOf(t0, t1);
  const lines = ticks.map(t => '<i class="g-line" style="left:' + at(t) + '"></i>').join("");
  const axis = '<div class="g-row g-axis" aria-hidden="true"><span></span><span class="g-track">' +
    ticks.map(t => '<span class="g-tick" style="left:' + at(t) + '">' + esc(fmtClock(new Date(t).toISOString())) + '</span>').join("") + '</span><span></span></div>';
  const rows = all.map(x => {
    const id = String(x.ph.id || x.ph.name);
    const on = sel && sel.id === x.ph.id;
    const kind = x.st === "failed" ? "bad" : x.waiting ? "wait" : x.gate ? "you" : x.st === "in_progress" ? "live" : "run";
    const bar = x.s !== null && x.e !== null
      ? '<i class="g-bar ' + kind + '" style="left:' + at(x.s) + ';width:max(4px,' + ((x.e - x.s) / (t1 - t0) * 100).toFixed(3) + '%)"></i>' : "";
    const dur = x.st === "in_progress" || x.waiting ? elapsed(x.ph.started || (x.waiting && d.waiting.since) || "", now)
      : x.s !== null && x.e !== null ? esc(fmtDur(x.e - x.s) || "<1m") : "";
    return '<button type="button" class="g-row' + (on ? " on" : "") + (x.st === "pending" && !x.waiting ? " todo" : "") + (x.gate ? " gate" : "") +
      '" data-ph="' + esc(id) + '" aria-pressed="' + on + '">' +
      '<span class="g-name">' + esc(x.ph.name || x.ph.id) + '</span>' +
      '<span class="g-track">' + lines + bar + '</span>' +
      '<span class="g-dur">' + dur + '</span></button>';
  }).join("");
  const skipped = phasesOf(d).filter(p => p.status === "skipped" && !isCheckpoint(p)).map(p => p.name || p.id);
  return '<div class="gantt">' + axis + rows + '</div>' +
    '<div class="g-foot"><span class="g-key"><i class="g-bar run"></i>the run worked</span><span class="g-key"><i class="g-bar you"></i>waited for your answer</span>' +
    (skipped.length ? '<span class="g-skip">Skipped: ' + esc(skipped.join(", ")) + '</span>' : "") + '</div>';
}

/* The figures under the title, each only when the data holds it. */
function figures(d, now) {
  const all = spans(d, now).filter(x => x.s !== null && x.e !== null);
  const out = [];
  if (all.length) {
    const total = Math.max.apply(null, all.map(x => x.e)) - Math.min.apply(null, all.map(x => x.s));
    const running = d.task && d.task.status !== "completed" && d.task.status !== "failed" && d.task.status !== "stopped";
    out.push([fmtSpan(total) || "–", running ? "so far" : "start to finish"]);
    const gates = all.filter(x => x.gate);
    if (gates.length) out.push([fmtSpan(gates.reduce((n, x) => n + (x.e - x.s), 0)) || "–", "your answers, at " + plural(gates.length, "checkpoint")]);
  }
  const decs = [];
  for (const ph of phasesOf(d)) for (const x of list(ph.decisions)) if (!x.earlier) decs.push(x);
  if (decs.length) out.push([String(decs.length), "decisions, " + decs.filter(x => x.by === "operator").length + " by you"]);
  const v = d.verification;
  if (hasVerification(v) && v.status) {
    const word = { passed: "Passed", passed_with_issues: "Passed", failed: "Failed" }[v.status] || String(v.status).replace(/_/g, " ");
    const left = severityCounts(v);
    out.push([word, "verification" + (left.length ? ", " + left.join(", ") : ""), VERDICT_TONE[v.status]]);
  }
  let open = 0;
  for (const ph of phasesOf(d)) for (const r of list(ph.risks)) if (!isResolvedRisk(r)) open += 1;
  if (open) out.push([String(open), open === 1 ? "open question or risk" : "open questions and risks"]);
  if (!out.length) return "";
  return '<div class="figs">' + out.map(f => '<div class="fig' + (f[2] ? " " + f[2] : "") + '"><b>' + esc(f[0]) + '</b><span>' + esc(f[1]) + '</span></div>').join("") + '</div>';
}

/* A headline the engine cut at its 120 characters ends in "…": shown up to its last whole clause instead, when one is long enough. */
function whole(text) {
  const t = String(text || "").trim();
  if (!t.endsWith("…")) return t;
  const body = t.slice(0, -1).trimEnd();
  let at = -1;
  for (const mark of ["; ", ". ", ": ", ", ", " — ", " - "]) at = Math.max(at, body.lastIndexOf(mark));
  return at >= body.length * 0.4 ? body.slice(0, at).replace(/[\s;:,.—-]+$/, "") : t;
}

/* What the hero says, by the moment: stopped, done, a checkpoint waits, a phase runs, nothing started. */
function heroText(d, now) {
  const t = d.task || {};
  const phases = phasesOf(d);
  const count = doneCount(phases) + " of " + phases.length + " phases";
  if (t.status === "stopped" || t.status === "failed") {
    const failed = phases.find(p => p.status === "failed");
    if (failed) return { chip: "Stopped", tone: "crit", title: failed.name + " failed", lead: whole(failed.headline), meta: count };
    const first = phases.findIndex(p => p.stopped === true);
    const at = first < 0 ? null : phases.slice(0, first).filter(p => p.status === "completed").pop();
    return { chip: "Stopped", tone: "crit", title: at ? "Stopped after " + (at.name || at.id) : "Stopped", lead: at && stopAnswer(at) ? "Answered: " + stopAnswer(at) : "", meta: count };
  }
  if (t.status === "completed") {
    const ended = phases.map(p => stampOf(p.completed)).filter(x => x !== null);
    const outcome = phases.filter(p => p.status === "completed" && p.headline).pop();
    return { chip: "Done", tone: "ok", title: outcome ? whole(outcome.headline) : (t.title || "Done"),
      meta: ended.length ? "finished " + fmtWhen(new Date(Math.max.apply(null, ended)).toISOString()) : "" };
  }
  const waiting = d.waiting && typeof d.waiting === "object" ? d.waiting : null;
  if (waiting) {
    const first = list(waiting.read_first).find(entry => entry && entry.href);
    const named = first ? (pagesOf(d).find(p => p.href === first.href) || { name: fileName(first.path || first.href) }).name : null;
    return { chip: "Needs you", tone: "warn", title: waiting.question || "A checkpoint waits for your answer",
      lead: '<b>Answer in the terminal.</b>' + (first ? ' Read first: ' + pageLink(first.href, named) : ""), leadHtml: true,
      meta: esc(waiting.title || waiting.node) + ", waiting " + elapsed(waiting.since, now), metaHtml: true };
  }
  const running = phases.find(p => p.status === "in_progress");
  if (running) return { chip: "Running", tone: "acc", title: t.title || "Running", lead: "Now: " + (running.name || running.id) + (t.current_activity ? ". " + t.current_activity : ""), meta: count };
  if (phases.some(p => p.status !== "pending")) {
    const next = phases.find(p => !isEnded(p));
    return { chip: "Running", tone: "acc", title: t.title || "Running", lead: next ? "Next: " + (next.name || next.id) : "", meta: count };
  }
  return { chip: "Starting", tone: "acc", title: t.title || "Starting", lead: phases.length ? "First: " + (phases[0].name || phases[0].id) : "", meta: esc(t.type || "workflow") };
}

function hero(d, now, sel) {
  const t = d.task || {};
  const h = heroText(d, now);
  return '<header class="hero" data-state="' + esc(h.chip) + '"><div class="wrap">' +
    '<div class="hero-top"><span class="chip ' + h.tone + '">' + esc(h.chip) + '</span>' +
      '<span class="hero-meta">' + esc(t.type || "workflow") + '</span>' +
      (h.meta ? '<span class="hero-meta">' + (h.metaHtml ? h.meta : esc(h.meta)) + '</span>' : "") +
      '<span class="hero-meta hero-upd" id="dbUpdated">' + esc(updatedText(d, now)) + '</span></div>' +
    '<h1 class="hero-title">' + esc(h.title) + '</h1>' +
    (h.lead ? '<p class="hero-lead">' + (h.leadHtml ? h.lead : esc(h.lead)) + '</p>' : "") +
    (t.description ? '<details class="ask"' + (descOpen ? " open" : "") + '><summary><span class="ask-k">You asked</span><span class="ask-t">' + esc(t.description) + '</span></summary></details>' : "") +
    figures(d, now) +
    timeline(d, now, sel) +
  '</div></header>';
}

/* ===== the pages to read ===== */

function readNext(d) {
  const done = d.task && d.task.status === "completed";
  const order = p => p.kind === "explainer" ? 0 : p.kind === "mockups" ? 5 : 1;
  const pages = pagesOf(d).filter(p => p.kind !== "dashboard" && (p.written || !done)).slice().sort((a, b) => order(a) - order(b));
  if (!pages.length) return "";
  return '<section class="sec"><h2 class="h2">Read next</h2><div class="docs">' + pages.map(p => {
    const where = p.kind === "explainer" ? "Start here" : p.kind === "mockups" ? "Mockups" : phaseName(d, p.phase);
    if (!p.written) return '<div class="doc off"><span class="dk-k">' + esc(where) + '</span><span class="dk-n">' + esc(p.name) + '</span><span class="dk-s">not written yet</span></div>';
    return '<a class="doc' + (p.kind === "explainer" ? " lead" : "") + '" href="' + esc(p.href) + '" target="_blank" rel="noopener">' +
      '<span class="dk-k">' + esc(where) + '</span><span class="dk-n">' + esc(p.name) + '</span>' +
      (p.changing ? '<span class="dk-s">changes as the work goes</span>' : "") + '<span class="dk-a" aria-hidden="true">↗</span></a>';
  }).join("") + '</div></section>';
}

/* ===== decisions and risks, for the whole run or the phase picked ===== */

function decItem(x) {
  if (!x || typeof x !== "object") return '<li class="it"><div class="it-t">' + esc(x) + '</div></li>';
  const why = [x.rationale, x.note].filter(Boolean).join(". ");
  return '<li class="it"><div class="it-t">' + esc(x.decision || "") + sourceChip(x) + triageMarks(x) + earlierNote(x) + '</div>' +
    (why ? '<div class="it-s">' + esc(why) + '</div>' : "") + '</li>';
}
function riskItem(r) {
  const label = (TAG_LABEL[r.tag] || r.tag) + (r.tag === "later" && r.step ? ": " + r.step : "");
  return '<li class="it' + (r.tag === "resolved" ? " gone" : "") + '"><div class="it-t"><span class="tag ' + (TAG_TONE[r.tag] || "") + '">' + esc(label) + '</span>' + esc(r.risk) + '</div>' +
    (r.change ? '<div class="it-s">→ ' + esc(r.change) + '</div>' : "") + '</li>';
}

/* One list: grouped under its phases for the whole run, flat for one phase. */
function itemList(d, sel, take, item, sort) {
  const groups = (sel ? [sel] : phasesOf(d)).map(ph => ({ ph, xs: sort(take(ph)) })).filter(g => g.xs.length);
  if (!groups.length) return '<p class="none">None recorded' + (sel ? " in this phase" : "") + '.</p>';
  if (sel) return '<ul class="items">' + groups[0].xs.map(item).join("") + '</ul>';
  return groups.map(g => '<div class="grp"><button type="button" class="grp-h" data-ph="' + esc(g.ph.id) + '">' + esc(g.ph.name || g.ph.id) +
    '<span>' + g.xs.length + '</span></button><ul class="items">' + g.xs.map(item).join("") + '</ul></div>').join("");
}

function phaseDetail(d, ph, now) {
  const time = phaseTime(ph, now);
  const fixes = list(ph.fixes);
  const notes = progressNotes(ph);
  const docs = pagesOf(d).filter(p => p.phase === ph.id && p.written);
  const st = ph.status || "pending";
  const state = st === "in_progress" ? "running" : st === "completed" ? (isCheckpoint(ph) ? "answered" : "done") : st.replace(/_/g, " ");
  return '<div class="pd">' +
    '<div class="pd-top"><button type="button" class="back" data-ph="">← Whole run</button>' +
      '<span class="pd-meta">' + esc(state) + (time ? ", " + esc(time) : "") + (ph.attempt > 1 ? ", attempt " + esc(ph.attempt) : "") + '</span></div>' +
    '<h2 class="pd-name">' + esc(ph.name || ph.id) + '</h2>' +
    (ph.headline ? '<p class="pd-head">' + esc(whole(ph.headline)) + '</p>' : "") +
    (ph.summary && st !== "skipped" ? '<p class="pd-sum">' + esc(ph.summary) + '</p>' : "") +
    (ph.skip_reason ? '<p class="pd-sum">Skipped: ' + esc(ph.skip_reason) + '</p>' : "") +
    (ph.gate && ph.gate.question ? '<div class="qa"><span>Asked</span><p>' + esc(ph.gate.question) + '</p>' + (ph.gate.answer ? '<span>You answered</span><p><b>' + esc(ph.gate.answer) + '</b></p>' : "") + '</div>' : "") +
    (st === "in_progress" ? waveParts(d, ph) : "") +
    (docs.length ? '<div class="pd-docs">' + docs.map(p => pageLink(p.href, p.name)).join("") + '</div>' : "") +
    /* a diagrams page is shown in place, so the drawing sits beside the summary */
    docs.filter(p => /diagrams\.html(#|$)/.test(p.href)).map(p =>
      '<iframe class="pd-frame" src="' + esc(p.href) + '" title="' + esc(p.name) + '" loading="lazy" style="width:100%;height:640px;border:1px solid var(--border);border-radius:8px;margin-top:12px;background:var(--surface);resize:vertical"></iframe>').join("") +
    (fixes.length ? '<h3 class="h3">Fixed by the run</h3><ul class="items">' + fixes.map(f => '<li class="it"><div class="it-t">' + fixHtml(f) + '</div></li>').join("") + '</ul>' : "") +
    (notes.length ? '<h3 class="h3">Skipped and sent-back groups</h3><ul class="items">' + notes.map(n => '<li class="it"><div class="it-t"><b>' + esc(n.kind) + '</b> ' + esc(n.text) + '</div></li>').join("") + '</ul>' : "") +
  '</div>';
}

function story(d, now, sel) {
  const decs = ph => list(ph.decisions);
  const risks = ph => list(ph.risks).map(riskOf);
  const byTagOrder = rs => rs.slice().sort((a, b) => TAG_ORDER.indexOf(a.tag) - TAG_ORDER.indexOf(b.tag));
  const nd = (sel ? [sel] : phasesOf(d)).reduce((n, ph) => n + decs(ph).length, 0);
  const nr = (sel ? [sel] : phasesOf(d)).reduce((n, ph) => n + risks(ph).length, 0);
  return '<div class="story">' +
    (sel ? phaseDetail(d, sel, now) : '<h2 class="h2">The whole run <span class="h2-n">pick a row in the timeline for one phase</span></h2>') +
    '<div class="lists">' +
      '<section><h3 class="h3">Decisions <span>' + nd + '</span></h3>' + itemList(d, sel, decs, decItem, x => x) + '</section>' +
      '<section><h3 class="h3">Open questions and risks <span>' + nr + '</span></h3>' + itemList(d, sel, risks, riskItem, byTagOrder) + '</section>' +
    '</div></div>';
}

/* ===== the side: verification, the task's traits, every file ===== */

function verifyPanel(v) {
  if (!hasVerification(v)) return "";
  const issues = list(v.issues);
  const fixedSet = new Set(list(v.fixes).map(f => typeof f === "string" ? f : (f.finding || f.issue || f.description || "")));
  const isFixed = i => i.fixed === true || i.severity === "resolved" || fixedSet.has(i.description);
  const sevOrder = { critical: 0, high: 0, warning: 1, medium: 1, info: 2, low: 2 };
  const sorted = issues.slice().sort((a, b) => (isFixed(a) - isFixed(b)) || ((sevOrder[a.severity] ?? 3) - (sevOrder[b.severity] ?? 3)));
  const word = v.status ? String(v.status).replace(/_/g, " ") : "not recorded";
  return '<section class="panel ver ' + (VERDICT_TONE[v.status] || "") + '"><h2 class="h3">Verification</h2>' +
    '<div class="ver-v">' + esc(word.charAt(0).toUpperCase() + word.slice(1)) + '</div>' +
    '<p class="ver-s">' + esc(suiteRunText(v)) + (v.reverify_count ? ", " + esc(plural(v.reverify_count, "re-run")) : "") + '</p>' +
    (sorted.length ? '<ul class="items">' + sorted.map(i => '<li class="it' + (isFixed(i) ? " gone" : "") + '"><div class="it-t"><span class="sev ' + esc(i.severity || "info") + '">' + esc(i.severity || "info") + '</span>' +
      esc(i.description || "") + (isFixed(i) && i.severity !== "resolved" ? ' <span class="fixedtag">fixed</span>' : "") + '</div></li>').join("") + '</ul>' : '<p class="none">No issues reported.</p>') +
    (list(v.fixes).length ? '<h3 class="h3">Fixes applied</h3><ul class="items">' + v.fixes.map(f => '<li class="it"><div class="it-t">' + fixHtml(f) + '</div></li>').join("") + '</ul>' : "") +
  '</section>';
}

function traitsPanel(c) {
  if (!c || typeof c !== "object" || !Object.keys(c).length) return "";
  const name = k => k.replace(/_/g, " ");
  const yes = Object.keys(c).filter(k => c[k] === true);
  const no = Object.keys(c).filter(k => c[k] === false);
  const other = Object.keys(c).filter(k => c[k] !== true && c[k] !== false);
  return '<section class="panel"><h2 class="h3">The task</h2>' +
    (yes.length ? '<div class="traits">' + yes.map(k => '<span class="trait">' + esc(name(k)) + '</span>').join("") + '</div>' : "") +
    other.map(k => '<p class="ver-s">' + esc(name(k)) + ': ' + esc(c[k]) + '</p>').join("") +
    (no.length ? '<p class="ver-s">Not: ' + esc(no.map(name).join(", ")) + '</p>' : "") + '</section>';
}

function filesPanel(d) {
  const all = [];
  for (const ph of phasesOf(d)) for (const a of list(ph.artifacts)) if (a && a.path) all.push({ a, ph });
  for (const ph of phasesOf(d)) for (const x of list(ph.absent)) all.push({ a: { path: x.path || x.artifact, absent: x.reason }, ph });
  if (!all.length) return "";
  return '<details class="panel files"><summary class="h3">All files <span>' + all.length + '</span></summary><ul class="items">' + all.map(({ a, ph }) =>
    '<li class="it"><div class="it-t">' + (a.absent ? '<span class="dim">' + esc(fileName(a.path)) + ', not produced: ' + esc(a.absent) + '</span>' : aLink(a.html || a.path, esc(a.path))) + '</div><div class="it-s">' + esc(ph.name || ph.id) + '</div></li>').join("") + '</ul></details>';
}

/* ===== the page ===== */

/* The phase shown below the hero: the one a reader picked, else the one that needs attention now; none for a finished run. */
function selected(d) {
  const phases = phasesOf(d);
  if (picked !== null) return phases.find(p => String(p.id) === picked) || null;
  const t = d.task || {};
  if (t.status === "completed") return null;
  const waiting = d.waiting && typeof d.waiting === "object" ? phases.find(p => p.id === d.waiting.node) : null;
  return waiting || phases.find(p => p.status === "in_progress") || phases.find(p => p.status === "failed") || null;
}

function pageHtml(d, now) {
  const sel = selected(d);
  return hero(d, now, sel) +
    '<main class="wrap body">' + readNext(d) +
      '<div class="split">' + story(d, now, sel) +
        '<aside class="rail">' + verifyPanel(d.verification) + traitsPanel(d.characteristics) + filesPanel(d) + '</aside>' +
      '</div>' +
      '<footer class="foot">Workflow dashboard. It reads <code>dashboard-data.js</code> again every 5 s.</footer>' +
    '</main>';
}

function draw(d) {
  const app = document.getElementById("app");
  if (!d || !d.task) return;
  lastData = d;
  app.innerHTML = pageHtml(d, Date.now());
  app.querySelectorAll("[data-ph]").forEach(el => el.addEventListener("click", () => {
    const id = el.getAttribute("data-ph");
    const sel = selected(d);
    picked = id === "" || (sel && String(sel.id) === id && el.classList.contains("g-row")) ? "" : id;
    draw(lastData);
    if (el.classList.contains("grp-h")) { const s = document.querySelector(".story"); if (s) s.scrollIntoView({ block: "start", behavior: "smooth" }); }
  }));
  const desc = app.querySelector(".ask");
  if (desc) desc.addEventListener("toggle", () => { descOpen = desc.open; });
}

/* The elapsed times and the "updated" line kept current between reads. */
function tick() {
  const now = Date.now();
  document.querySelectorAll(".db-elapsed[data-since]").forEach(el => {
    const at = stampOf(el.getAttribute("data-since"));
    if (at !== null) el.textContent = fmtSpan(now - at);
  });
  const updated = document.getElementById("dbUpdated");
  if (updated && lastData) {
    updated.textContent = updatedText(lastData, now);
    // stale when the data file itself stops being read, not when the data is merely unchanged
    updated.classList.toggle("db-stale", now - lastReadTs > 60 * 1000);
  }
}

/* ===== reading the data, by a script element ===== */

function readData() {
  const s = document.createElement("script");
  s.src = "dashboard-data.js?t=" + Date.now();
  s.onload = () => {
    const d = window.MAISTER_DATA;
    if (d) {
      lastReadTs = Date.now();
      const snap = JSON.stringify(d);
      if (snap !== lastSnapshot) {
        lastSnapshot = snap;
        lastChangeTs = Date.now();
        // with the page, never on a read that changed nothing: a bar drawn again takes the row a reader is on out from under them
        MAISTER_FAMILY.bar({ data: d, name: "Dashboard", page: "dashboard.html", home: null });
        draw(d);
      }
    }
    s.remove();
  };
  s.onerror = () => s.remove();   // data file not written yet: keep waiting
  document.body.appendChild(s);
}

function start() {
  readData();
  setInterval(readData, 5000);
  setInterval(tick, 1000);
}

if (typeof document !== "undefined" && document.getElementById && document.getElementById("app")) start();
