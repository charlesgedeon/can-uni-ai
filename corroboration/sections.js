// Frozen copy of tools/sections.js at commit 9a0a909 (branch claude/project-thread-pntg7v), kept so this review's "Where" notes can be reproduced.
// Once tools/sections.js is on main, use that one for new reviews.
/* ------------------------------------------------------------------
   sections.js — where on its page is a quote?
   No LLM, no dependencies.

   The weekly check (check-links.js) calls findSections() on each page's HTML
   and saves the result in reports/page-sections.json. whereIs() then answers,
   for a quote, { hidden: "under the “Resources” tab", heading: "Custom Workshops" }.
   hidden is "" when the quote is in plain view; both are "" when the quote isn't
   on the page or the page's sections were never recorded.

     echo '[{"id":"R033","quote":"..."}]' | node tools/sections.js
       prints a JSON list of places, one per item (used by approvals.py)

   What counts as hidden: a tab's panel, unless it is the tab that is open when
   the page loads; an accordion's panel, unless it loads open; a closed
   <details>. They are recognised from the page's own markup (ARIA roles,
   Bootstrap attributes, <details>, Simon Fraser's "toggle" blocks). A section
   built only by JavaScript is not seen; the heading is then the only clue.

   Positions are counted in characters of the saved page text, ignoring all
   whitespace, so they don't depend on how lines were tidied.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("../tools/lib");

const FILE = path.join(__dirname, "page-sections.json");
const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const OPEN = "\uE000", CLOSE = "\uE001";     // private-use characters, never in real text

const stripUnread = html => html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
                                .replace(/<!--[\s\S]*?-->/g, " ");
const squeeze = s => s.replace(/\s+/g, "");
const textOf = s => L.decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/* Every element: { tag, attrs, start, inner, innerEnd, end, parent }. Forgiving about unclosed tags. */
function elements(h) {
  const out = [], stack = [];
  const re = /<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  let m;
  while ((m = re.exec(h))) {
    const tag = m[2].toLowerCase();
    if (m[1]) {
      let i = stack.length - 1;
      while (i >= 0 && stack[i].tag !== tag) i--;
      if (i < 0) continue;
      for (const e of stack.splice(i)) { e.innerEnd = m.index; e.end = e.tag === tag ? re.lastIndex : m.index; }
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(/([^\s=\/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g))
      attrs[a[1].toLowerCase()] = L.decode(a[2] ?? a[3] ?? a[4] ?? "");
    const e = { tag, attrs, start: m.index, inner: re.lastIndex, innerEnd: h.length, end: h.length, parent: stack[stack.length - 1] || null };
    out.push(e);
    if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) stack.push(e);
    else e.innerEnd = e.end = e.inner;
  }
  return out;
}

const hasClass = (e, re) => (e.attrs.class || "").split(/\s+/).some(c => re.test(c));

/* The page's collapsed parts and headings, as { kind, label, start, end } in the HTML given. */
function pageParts(h) {
  const els = elements(h);
  const byId = new Map();
  els.forEach(e => { if (e.attrs.id && !byId.has(e.attrs.id)) byId.set(e.attrs.id, e); });
  const label = e => (textOf(h.slice(e.inner, e.innerEnd)) || e.attrs["aria-label"] || "").slice(0, 100);
  const target = e => {
    // Some pages get aria-controls wrong (McMaster's tabs name themselves), so what the script uses comes first.
    const a = e.attrs, refs = [a["data-bs-target"], a["data-target"], a.href, a["aria-controls"]];
    return refs.filter(r => r && (r === a["aria-controls"] || /^#./.test(r)))
      .map(r => byId.get(r.trim().split(/\s+/)[0].replace(/^#/, ""))).find(x => x && x !== e && x.attrs.role !== "tab");
  };
  const panels = new Map();   // panel element -> { kind, label, open, group }
  const add = (panel, p) => { if (panel && !panels.has(panel)) panels.set(panel, p); };

  for (const e of els) {
    const toggle = e.attrs["data-bs-toggle"] || e.attrs["data-toggle"] || "";
    if (e.attrs.role === "tab" || toggle === "tab" || toggle === "pill") {
      let panel = target(e);
      if (!panel && e.attrs.id) panel = els.find(x => x.attrs.role === "tabpanel" && x.attrs["aria-labelledby"] === e.attrs.id);
      if (panel) add(panel, { kind: "tab", label: label(e), group: panel.parent,
        open: e.attrs["aria-selected"] === "true" || hasClass(e, /^(active|current|selected)$/) || hasClass(panel, /^(active|show)$/) });
    } else if (toggle === "collapse" || ("aria-expanded" in e.attrs && !e.attrs["aria-haspopup"])) {
      const panel = target(e);
      if (panel) add(panel, { kind: "section", label: label(e),
        open: e.attrs["aria-expanded"] === "true" || hasClass(panel, /^(show|in)$/) });
    } else if (e.tag === "details") {
      const s = els.find(x => x.tag === "summary" && x.parent === e);
      add({ start: s ? s.end : e.inner, end: e.innerEnd }, { kind: "section", label: s ? label(s) : "", open: "open" in e.attrs });
    } else if (hasClass(e, /^toggle$/)) {          // sfu.ca: .toggle.item3 opens .toggleContent.item3
      const item = (e.attrs.class.match(/\bitem\d+\b/) || [])[0];
      const panel = item && els.find(x => x.start > e.start && hasClass(x, /^toggleContent$/) && x.attrs.class.split(/\s+/).includes(item));
      add(panel, { kind: "section", label: label(e), open: false });
    }
  }
  // A collapsed menu holding the tabs themselves is not content.
  const tabs = els.filter(e => e.attrs.role === "tab");
  for (const el of panels.keys()) if (tabs.some(t => t.start > el.start && t.end < el.end)) panels.delete(el);
  // When no tab says it is open, the first one is.
  const groups = new Map();
  for (const [el, p] of panels) if (p.kind === "tab") groups.set(p.group, [...(groups.get(p.group) || []), [el, p]]);
  for (const g of groups.values()) if (!g.some(([, p]) => p.open)) g.sort((a, b) => a[0].start - b[0].start)[0][1].open = true;

  // Each heading covers the text up to the next one.
  const heads = els.filter(e => /^h[1-6]$/.test(e.tag) && label(e));
  return [...panels].filter(([, p]) => !p.open && p.label).map(([el, p]) => ({ kind: p.kind, label: p.label, start: el.start, end: el.end }))
    .concat(heads.map((e, i) => ({ kind: "heading", label: label(e), start: e.start, end: heads[i + 1] ? heads[i + 1].start : h.length })));
}

/* The same, as positions in htmlToText(html). Null if they can't be placed reliably. */
function findSections(html) {
  const h = stripUnread(html);
  const parts = pageParts(h).sort((a, b) => a.start - b.start || b.end - a.end);
  if (!parts.length) return [];
  const marks = parts.flatMap((p, i) => [[p.start, `${OPEN}${i};`], [p.end, `${CLOSE}${i};`]]).sort((a, b) => a[0] - b[0]);
  let marked = "", at = 0;
  for (const [pos, m] of marks) { marked += h.slice(at, pos) + m; at = pos; }
  marked = squeeze(L.htmlToText(marked + h.slice(at)));
  let n = 0, plain = "", last = 0;
  for (const m of marked.matchAll(/([\uE000\uE001])(\d+);/g)) {
    const t = marked.slice(last, m.index);
    plain += t; n += t.length; last = m.index + m[0].length;
    parts[m[2]][m[1] === OPEN ? "from" : "to"] = n;
  }
  plain += marked.slice(last);
  if (plain !== squeeze(L.htmlToText(html))) return null;
  return parts.filter(p => p.to > p.from).map(({ kind, label, from, to }) => ({ kind, label, from, to }));
}

/* Where a quote sits. If it is on the page more than once, a copy in plain view wins. */
const NOWHERE = { hidden: "", heading: "" };
function whereIs(quote, text, sections) {
  if (!sections || !sections.length || !text) return NOWHERE;
  // Fold one character at a time, remembering where each came from.
  let page = ""; const from = [];
  let i = 0;
  for (const c of squeeze(text)) { const f = squeeze(L.fold(c)).replace(/[“”]/g, '"'); page += f; for (let k = 0; k < f.length; k++) from.push(i); i += c.length; }
  const q = [...squeeze(quote)].map(c => squeeze(L.fold(c)).replace(/[“”]/g, '"')).join("").replace(/^"|"$/g, "");
  if (!q) return NOWHERE;
  let found = null;
  for (let k = page.indexOf(q); k >= 0; k = page.indexOf(q, k + 1)) {
    const a = from[k], inside = sections.filter(s => a >= s.from && a < s.to);
    const plain = !inside.some(s => s.kind !== "heading");
    if (!found || plain) found = inside;
    if (plain) break;
  }
  if (!found) return NOWHERE;
  const shut = found.filter(s => s.kind !== "heading").sort((a, b) => a.from - b.from || b.to - a.to);
  const last = shut[shut.length - 1], head = found.find(s => s.kind === "heading" && !shut.some(x => x.label === s.label));
  const inside = head && (!last || head.from >= last.from);
  // The heading above an accordion tells two "Members" sections apart. One from before a tab doesn't help.
  const above = head && !inside && last.kind === "section" && shut.every(x => x === last || head.from >= x.from);
  const hidden = shut.map(s => s.kind === "tab" ? `under the “${s.label}” tab` : `in the collapsed section “${s.label}”`).join(", ")
    + (above ? `, below the heading “${head.label}”` : "");
  return { hidden, heading: inside ? head.label : "" };
}

function savedText(id) {
  const f = path.join(L.ROOT, "reports", "pages", id + ".txt");
  if (!fs.existsSync(f)) return "";
  const t = fs.readFileSync(f, "utf8"), i = t.indexOf("\n\n");
  return i < 0 ? "" : t.slice(i + 2);
}
const readSections = () => fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};
/* One page per line, so a week's change is easy to read in a diff. */
const writeSections = all => fs.writeFileSync(FILE, "{\n" + Object.keys(all).sort()
  .map(id => `${JSON.stringify(id)}: ${JSON.stringify(all[id])}`).join(",\n") + "\n}\n");

/* items: [{ id, quote }] -> list of places. */
function places(items) {
  const all = readSections();
  return items.map(({ id, quote }) => all[id] && all[id].length ? whereIs(quote, savedText(id), all[id]) : NOWHERE);
}

module.exports = { findSections, whereIs, places, readSections, writeSections };

if (require.main === module) console.log(JSON.stringify(places(JSON.parse(fs.readFileSync(0, "utf8")))));
