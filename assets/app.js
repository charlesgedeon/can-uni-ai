/* ==================================================================
   app.js — pages for campusaimonitor.ca: Home, Browse all, University
   (index.html), Resources (resources.html), Insights (insights.html),
   Updates (updates.html) and About (about.html).

   Data comes from data/*.csv through loadData() in site.js:
   institutions.csv, resources.csv, insights.csv and tags.csv (one row
   per institution and tag, Yes or Not found, with a quote and link).

   No scores: every view counts institutions per question or tag,
   never tags per institution.
   ================================================================== */

let PAGE = "index";
let INSTS = [], EV = [], INSIGHTS = [];
let BY_NAME = {}, BY_SLUG = {}, TAGGED = new Set(), PUBLISHED = [], CHECKED = "", DOCS = [];
let WEEKS = [], MILESTONES = [], CHANGES = [];

const PROV = { "Alberta": "AB", "British Columbia": "BC", "Manitoba": "MB", "New Brunswick": "NB",
  "Newfoundland and Labrador": "NL", "Nova Scotia": "NS", "Ontario": "ON", "Prince Edward Island": "PE",
  "Quebec": "QC", "Québec": "QC", "Saskatchewan": "SK" };

function setData(data) {
  const docs = {};
  (data.resources || []).filter(r => yes(r.Publish) && r.Institution).forEach(r => {
    (docs[fold(r.Institution)] ||= []).push({ id: r["Resource ID"] || "", t: docTitle(r["Resource Title"], r["Document Type"]),
      u: r.URL, k: r["Document Type"], by: r["Issued By"], a: r.Audience, l: r.Language, f: r.Format, ck: (r["Checked By"] || "").trim(), ckd: (r["Checked On"] || "").trim() });
  });
  INSTS = (data.institutions || []).filter(r => yes(r.Publish) && r.Institution).map(r => ({
    s: slug(r.Institution), n: r.Institution, p: PROV[r.Province] || r.Province || "", prov: r.Province || "",
    c: r.City || "", lang: r["Language of Instruction"] || "", d: docs[fold(r.Institution)] || [] }))
    .sort((a, b) => fold(a.n).localeCompare(fold(b.n)));
  BY_NAME = Object.fromEntries(INSTS.map(i => [fold(i.n), i]));
  BY_SLUG = Object.fromEntries(INSTS.map(i => [i.s, i]));
  EV = (data.tags || []).filter(r => /^yes$/i.test(r.Value || "") && BY_NAME[fold(r.Institution)])
    .map(r => ({ i: BY_NAME[fold(r.Institution)].n, t: r.Tag, q: clip(r["Evidence (quote)"] || ""), u: r.URL,
      sm: /sample/i.test(r.Source || ""), from: r["Sample from"] || "" }));
  TAGGED = new Set((data.tags || []).map(r => BY_NAME[fold(r.Institution)]?.n).filter(Boolean));
  PUBLISHED = INSTS.filter(i => i.d.length || TAGGED.has(i.n));
  const marks = {};
  (data.tags || []).filter(r => /^yes$/i.test(r.Value || "") && MARKS[r.Tag] && r["Page ID"])
    .forEach(r => (marks[r["Page ID"]] ||= new Set()).add(r.Tag));
  DOCS = INSTS.flatMap(i => i.d.map(d => ({ ...d, i: i.n, inst: i, m: [...(marks[d.id] || [])] })));
  CHECKED = (data.tags || []).map(r => r.Checked || "").sort().pop() || "";
  INSIGHTS = (data.insights || []).filter(r => yes(r.Publish) && r.Title)
    .map(r => ({ id: slug(r.Title), key: r["Insight ID"] || "", o: Number(r.Order) || 999, title: r.Title,
      sum: r.Summary || "", body: r["Body (Markdown)"] || "" }))
    .sort((a, b) => a.o - b.o);
  setHistory(data.history || {});
}

/* ---------- weekly change history ----------
   history/changes.csv has one row per detected change; reviews.csv has
   Claude's verdict on the CHANGED and FIRST_SEEN ones. A change is listed
   only when a review called it substantive. Everything else is counted.
   Weeks run Monday to Sunday and are named by their Monday. */
const monday = d => { const t = new Date(d + "T12:00:00"); t.setDate(t.getDate() - (t.getDay() + 6) % 7); return t.toISOString().slice(0, 10); };
/* Most consequential first: the order changes are listed in within a week. */
const KINDS = ["New or changed rules", "New guidance or advice", "Content removed", "New resources or links", "Reorganized or reworded"];
/* Pages the check opened and could read, out of all it follows. */
const pagesRead = r => Number(r.Checked) - ["SOFT_404", "DEAD", "INCONCLUSIVE", "BLOCKED_BY_ROBOTS"].reduce((n, k) => n + (Number(r[k]) || 0), 0);
function setHistory(h) {
  const rev = Object.fromEntries((h.reviews || []).filter(r => r.Status === "ok").map(r => [r["Change ID"], r]));
  // A correction replaces the summary shown, and the original stays visible beside it.
  const fix = Object.fromEntries((h.corrections || []).filter(c => c["Change ID"]).map(c => [c["Change ID"], c]));
  const docOf = Object.fromEntries(DOCS.map(d => [d.id, d]));
  const runs = (h.runs || []).filter(r => r["Run Date"]).sort((a, b) => a["Run Date"].localeCompare(b["Run Date"]));
  const weeks = {};
  const wk = d => (weeks[monday(d)] ||= { id: monday(d), items: [], minor: [], pending: [], first: [], checked: 0, last: "" });
  runs.forEach(r => { const w = wk(r["Run Date"]); w.checked = Number(r.Checked) || w.checked; w.read = pagesRead(r); w.last = r["Run Date"]; });
  (h.changes || []).forEach(c => {
    if (!c.Detected) return;
    const w = wk(c.Detected), r = rev[c["Change ID"]], inst = BY_NAME[fold(c.Institution)];
    const x = { id: c["Change ID"], date: c.Detected, inst, name: inst ? inst.n : c.Institution, url: c.URL, diff: c["Diff File"] || "",
      doc: docOf[c["Resource ID"]], type: r ? r["Change Type"] : "", head: r ? r.Headline || "" : "", was: r ? r["Line Removed"] || "" : "", now: r ? r["Line Added"] || "" : "", sum: r ? r.Summary : "", model: r ? r.Model : "",
      checkedBy: r ? (r["Checked By"] || "").trim() : "", checkedOn: r ? (r["Checked On"] || "").trim() : "",
      fix: fix[c["Change ID"]] || null };
    if (c.Kind === "FIRST_SEEN") w.first.push(x);
    else if (c.Kind === "MINOR_EDIT" || (r && r.Substantive !== "Yes")) w.minor.push(x);
    else if (!r) w.pending.push(x);
    else w.items.push(x);
  });
  const rank = x => { const i = KINDS.indexOf(x.type); return i < 0 ? 99 : i; };
  WEEKS = Object.values(weeks).sort((a, b) => b.id.localeCompare(a.id));
  WEEKS.forEach(w => w.items.sort((a, b) => rank(a) - rank(b)));
  MILESTONES = (h.milestones || []).filter(m => m.Date && m.Title)
    .map(m => ({ date: m.Date, title: m.Title, body: m["Body (Markdown)"] || "", basis: m.Basis || "" }));
  const last = runs[runs.length - 1];
  SITE.checked = last ? { date: last["Run Date"], n: last.Checked, read: pagesRead(last) } : null;
  CHANGES = WEEKS.flatMap(w => w.items).sort((a, b) => b.date.localeCompare(a.date));
}
const instCount = items => new Set(items.map(x => x.name)).size;
/* A missing title, or one that is just a file name, gets a readable stand-in. */
function docTitle(t, kind) {
  t = (t || "").trim();
  if (/^\S+\.(pdf|docx?|pptx?)$/i.test(t)) t = t.replace(/\.[a-z]+$/i, "").replace(/[-_+]+/g, " ").trim();
  return t || `Untitled ${(kind || "document").toLowerCase()}`;
}
const monthYear = d => { const t = new Date(d + "T12:00:00"); return isNaN(t) ? "" : t.toLocaleDateString("en-CA", { month: "long", year: "numeric" }); };
const dayMonthYear = d => { const t = new Date(d + "T12:00:00"); return isNaN(t) ? "" : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
/* Sample wording (a course outline statement offered for instructors to adapt)
   is not a university rule, but it shows what the issuer treats as acceptable.
   tags.csv marks it in Source, and Sample from says who published it. */
const quoteHTML = e => `<p class="quote">“${esc(e.q)}”</p>`
  + (e.sm ? `<p class="small">Sample wording for course outlines${e.from ? `, from ${esc(e.from)}` : ""}. Not a university rule.</p>` : "");
const clip = q => { q = q.trim(); return q.length > 320 ? q.slice(0, 320).replace(/\s+\S*$/, "") + "…" : q; };

const DIMS = [
  { id: "students", label: "Students", q: "Are students part of the process?", tags: [
    ["Student-facing guidance", "is written for students"],
    ["Students or community consulted", "says students or the wider community were consulted, or names students on a committee"],
    ["AI literacy support for students", "offers students workshops, modules or a training hub"] ] },
  { id: "assessment", label: "Assessment", q: "Is assessment being rethought?", tags: [
    ["Assessment or outcomes rethought", "gives ways to redesign assessment, offers levels of permitted use, or ties AI use to learning outcomes"],
    ["Disclosure of AI use", "asks students to declare or cite AI use, or keep logs"],
    ["Detectors discouraged", "advises against AI detectors"] ] },
  { id: "instructors", label: "Instructor support", q: "Do instructors get support?", tags: [
    ["Training or consultations", "offers instructors workshops, a training hub or one-on-one help"],
    ["Syllabus language", "requires a syllabus statement or gives sample wording"],
    ["Program or discipline adaptation", "invites programs or departments to set their own rules"] ] },
  { id: "structure", label: "Structure", q: "Is there a shared structure, or is each course on its own?", tags: [
    ["Backed by formal policy", "is required by a senate or board policy"],
    ["Named committee", "names a committee or working group"],
    ["Default rule", "says what applies when the syllabus is silent"],
    ["Review cycle", "commits to a review date or regular revision"] ] },
  { id: "more", label: "More", q: "Other things people look for", tags: [
    ["Openly licensed", "carries a Creative Commons licence, so you can reuse it"],
    ["Environmental impact", "mentions environmental cost"],
    ["Indigenous data sovereignty", "mentions Indigenous knowledge or data"] ] },
].map(d => ({ ...d, tags: d.tags.map(([name, def]) => ({ name, def })) }));
const CORE = DIMS.slice(0, 4);
const KEYWORDS = {
  "Student-facing guidance": "students student guide",
  "Students or community consulted": "consultation consulted student voice co-design",
  "AI literacy support for students": "literacy workshop module students",
  "Assessment or outcomes rethought": "assessment redesign outcomes scale levels assignment",
  "Disclosure of AI use": "disclosure cite citation declare acknowledge",
  "Detectors discouraged": "detector detection turnitin",
  "Training or consultations": "training workshop development consultation faculty",
  "Syllabus language": "syllabus statement outline wording template",
  "Program or discipline adaptation": "program department discipline",
  "Backed by formal policy": "policy senate board",
  "Named committee": "committee working group task force",
  "Default rule": "default silent",
  "Review cycle": "review revision",
  "Openly licensed": "open licence license creative commons reuse",
  "Environmental impact": "environment climate energy sustainability",
  "Indigenous data sovereignty": "indigenous sovereignty first nations",
};

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const words = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const startsAny = (q, list) => list.some(w => w.startsWith(q));
const evFor = (inst, tag) => EV.filter(e => e.i === inst && e.t === tag);
const hasAny = (inst, tags) => EV.some(e => e.i === inst && tags.includes(e.t));
const instsWith = tags => new Set(EV.filter(e => tags.includes(e.t)).map(e => e.i));
const tagNames = d => d.tags.map(t => t.name);
const findTag = name => DIMS.flatMap(d => d.tags.map(t => ({ ...t, dim: d }))).find(t => t.name === name);
const here = () => PAGE === "index" ? "" : "index.html";
const link = (params) => here() + "#browse" + (Object.keys(params).length ? "?" + new URLSearchParams(params) : "");
const U = i => here() + "#" + i.s;
const INS = x => (PAGE === "insights" ? "" : "insights.html") + "#" + x.id;

/* ---------- router ---------- */
function route() {
  const main = $("#main");
  let section = PAGE, params = {};
  if (PAGE === "index") {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith("browse")) { section = "browse"; params = Object.fromEntries(new URLSearchParams(h.split("?")[1] || "")); main.innerHTML = browse(params); }
    else if (h && BY_SLUG[h]) { section = "university"; main.innerHTML = university(BY_SLUG[h]); }
    else { section = "home"; main.innerHTML = home(); }
  } else if (PAGE === "insights") {
    const h = location.hash.slice(1);
    main.innerHTML = h && INSIGHTS.some(x => x.id === h) ? insight(h) : insightsList();
  } else if (PAGE === "updates") {
    section = "updates";
    main.innerHTML = updates();
  } else if (PAGE === "resources") {
    section = "resources";
    params = Object.fromEntries(new URLSearchParams(location.hash.replace(/^#\??/, "")));
    main.innerHTML = resources(params);
  } else main.innerHTML = about();
  const nav = section === "university" ? "browse" : section;
  document.querySelectorAll("[data-nav]").forEach(a => a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  wire(section, params);
  if ((section === "updates" || section === "about") && location.hash && !route.keepScroll) { document.getElementById(location.hash.slice(1))?.scrollIntoView(); route.keepScroll = false; return; }
  if (!route.keepScroll) window.scrollTo(0, 0);
  route.keepScroll = false;
}

/* ---------- home ---------- */
function count(tag) { return instsWith([tag]).size; }
const PLAIN = {
  "Student-facing guidance": "Write guidance for students",
  "Students or community consulted": "Say students or the community helped shape it",
  "AI literacy support for students": "Offer students AI literacy support",
  "Assessment or outcomes rethought": "Help instructors redesign assessment",
  "Disclosure of AI use": "Ask students to disclose AI use",
  "Detectors discouraged": "Advise against AI detectors",
  "Training or consultations": "Offer instructors training or consultations",
  "Syllabus language": "Require or offer syllabus wording",
  "Program or discipline adaptation": "Let programs set their own rules",
  "Backed by formal policy": "Back it with a senate or board policy",
  "Named committee": "Name a committee or working group",
  "Default rule": "Say what applies when the syllabus is silent",
  "Review cycle": "Commit to reviewing it on a schedule",
  "Openly licensed": "Share it under an open licence",
  "Environmental impact": "Mention environmental impact",
  "Indigenous data sovereignty": "Mention Indigenous knowledge or data",
};
/* The one name visitors see for a tag, everywhere on the site. */
const label = name => PLAIN[name] || name;
/* Tags whose name already is the whole definition, so the page doesn't say it twice. */
const SELF = new Set(["Student-facing guidance", "Detectors discouraged", "Program or discipline adaptation", "Named committee",
  "Default rule", "Environmental impact", "Indigenous data sovereignty"]);
const detail = t => SELF.has(t.name) ? "" : `Counted when a page ${t.def}.`;
const weekday = d => new Date(d + "T12:00:00").toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" });
/* The state of the monitor: what the last check read and found, and when the next one runs. */
function status() {
  const c = SITE.checked, w = WEEKS[0];
  if (!c || !w) return "";
  const n = instCount(w.items);
  const found = n ? `${n === 1 ? esc(w.items[0].name) : `${n} universities`} changed ${n === 1 ? "its" : "their"} guidance`
    : w.pending.length ? `${plural(w.pending.length, "changed page", "changed pages")} still to be read` : "no changes to guidance";
  const next = new Date(monday(c.date) + "T12:00:00"); next.setDate(next.getDate() + 7);
  const late = Date.now() - next > 864e5;
  return `<p class="status"><a href="updates.html#week-${w.id}">Last check ${esc(weekday(c.date))}</a>: ${c.read} of ${esc(c.n)} pages read, ${found}.${late ? "" : ` Next check ${esc(weekday(next.toISOString().slice(0, 10)))}.`}</p>`;
}
const shortDate = d => new Date(d + "T12:00:00").toLocaleDateString("en-CA", { month: "short", day: "numeric" });
const headline = x => x.head || (x.fix ? x.fix["Corrected Summary"] : x.sum);
/* One change per line: date, university, what happened. */
const logRows = (list, showName = true) => `<div class="log${showName ? "" : " log--one"}">${list.map(x => `<a class="log__r" href="updates.html#${esc(x.id)}">
    <time datetime="${esc(x.date)}">${esc(shortDate(x.date))}</time>${showName ? `<strong>${esc(x.name)}</strong>` : ""}<span>${esc(headline(x))}</span></a>`).join("")}</div>`;
function home() {
  const total = PUBLISHED.length;
  const latest = INSIGHTS[0];            // first by the Order column, so the pick stays editorial
  const stu = instsWith(["Students or community consulted"]);
  const dots = INSTS.map(i => ({ i, on: PUBLISHED.includes(i), st: stu.has(i.n) })).sort((a, b) => (b.on + b.st) - (a.on + a.st));
  return `
  <div class="col col--wide">
    <section class="hero">
      <h1>What Canadian universities say about generative AI, and when they change it</h1>
      ${status()}
      <div class="search">
        <label for="hq" style="position:absolute;left:-9999px">Search universities and topics</label>
        <input id="hq" type="search" autocomplete="off" placeholder="Find a university, or a topic like syllabus"
          role="combobox" aria-expanded="false" aria-controls="hq-drop">
        <div id="hq-drop" class="drop" role="listbox" hidden></div>
      </div>
    </section>
    ${CHANGES.length ? `<section class="block"><div class="block__h"><h2>Latest changes</h2><a href="updates.html">All updates</a></div>
      ${logRows(CHANGES.slice(0, 6))}</section>` : ""}
    <section class="block">
      <div class="block__h"><h2>${total} of ${INSTS.length} institutions publish guidance</h2><a href="${link({})}">All universities</a></div>
      <div class="dots">${dots.map(d => `<a href="${U(d.i)}" class="dot${d.on ? " on" : ""}${d.st ? " st" : ""}" title="${esc(d.i.n)}" aria-label="${esc(d.i.n)}"></a>`).join("")}</div>
      <p class="key"><span><i class="k st"></i>${stu.size} say students or the community helped shape it</span><span><i class="k on"></i>${total - stu.size} publish guidance but don't say so</span><span><i class="k"></i>${INSTS.length - total} with none found</span></p>
    </section>
    <section class="block">
      <div class="block__h"><h2>What the guidance covers</h2><a href="about.html#looks-for">What counts</a></div>
      <p class="small" style="margin-top:12px">Institutions, out of the ${total} that publish guidance.</p>
      <div class="topics">${CORE.map(d => `<section class="q">
        <h3>${esc(d.q)}</h3>
        <div class="trows">${d.tags.map(t => ({ t, n: count(t.name) })).sort((a, b) => b.n - a.n).map(({ t, n }) => `
          <a class="trow" href="${link({ dim: d.id, tag: t.name })}">
            <span class="trow__txt">${esc(label(t.name))}</span>
            <span class="trow__bar" aria-hidden="true"><span style="width:${(n / total * 100).toFixed(1)}%"></span></span>
            <span class="trow__n">${n}</span>
          </a>`).join("")}
        </div>
      </section>`).join("")}</div>
    </section>
    ${latest ? `<section class="block"><div class="block__h"><h2>Insight</h2><a href="insights.html">All insights</a></div>
      <div class="ins"><a href="${INS(latest)}">${esc(latest.title)}</a><p>${esc(latest.sum)}</p></div></section>` : ""}
  </div>`;
}

function suggest(q) {
  const fq = fold(q.trim());
  if (!fq) return null;
  const us = INSTS.filter(i => fold(i.n).startsWith(fq) || startsAny(fq, words(i.n)) || startsAny(fq, words(i.c)) || fold(i.p) === fq).slice(0, 4);
  const ts = fq.length < 2 ? [] : DIMS.flatMap(d => d.tags).filter(t => startsAny(fq, words(t.name).concat(KEYWORDS[t.name].split(" ")))).slice(0, 3);
  return { us, ts };
}
function wireSearch(input, drop) {
  let active = -1;
  const render = () => {
    const r = suggest(input.value);
    if (!r) { drop.hidden = true; input.setAttribute("aria-expanded", "false"); return; }
    const q = input.value.trim();
    drop.innerHTML =
      (r.us.length ? `<div class="drop__h">Universities</div>` + r.us.map(i => `<a role="option" href="${U(i)}">${esc(i.n)}<span>${esc(i.p)}</span></a>`).join("") : "") +
      (r.ts.length ? `<div class="drop__h">Topics</div>` + r.ts.map(t => { const d = findTag(t.name).dim; return `<a role="option" href="${link({ dim: d.id, tag: t.name })}">${esc(label(t.name))}<span>${esc(d.label)}</span></a>`; }).join("") : "") +
      `<div class="drop__all"><a role="option" href="${link({ q })}">Search everything for “${esc(q)}”</a></div>`;
    drop.hidden = false; input.setAttribute("aria-expanded", "true"); active = -1;
  };
  input.addEventListener("input", render);
  input.addEventListener("keydown", e => {
    const opts = [...drop.querySelectorAll("a")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!opts.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
      opts.forEach((o, k) => o.classList.toggle("is-active", k === active));
    } else if (e.key === "Enter") {
      e.preventDefault();
      location.href = active >= 0 ? opts[active].getAttribute("href") : link({ q: input.value.trim() });
    } else if (e.key === "Escape") { drop.hidden = true; }
  });
  closeDrop = e => { if (!drop.contains(e.target) && e.target !== input) drop.hidden = true; };
}

/* ---------- browse ---------- */
const lastChange = name => CHANGES.find(x => x.name === name);
function browse(p) {
  const dim = DIMS.find(d => d.id === p.dim);
  const tag = dim && p.tag ? dim.tags.find(t => t.name === p.tag) : null;
  const q = (p.q || "").trim();
  const pills = DIMS.map(d => `<button class="pill" data-dim="${d.id}" aria-pressed="${d === dim}">${esc(d.label)}</button>`).join("");
  const tagBtns = dim ? `<div class="tags"><h3 style="font-size:22px">${esc(dim.label)}</h3><p class="small" style="margin:2px 0 8px">${esc(dim.q)}</p>${
    dim.tags.map(t => `<button class="textbtn" data-tag="${esc(t.name)}" aria-pressed="${t === tag}">${esc(label(t.name))}<small>${count(t.name)}</small></button>`).join("")}</div>` : "";

  let body;
  if (tag) {
    const all = EV.filter(e => e.t === tag.name);
    const seen = new Set(); const one = all.filter(e => !seen.has(e.i) && seen.add(e.i));
    const shown = p.all ? one : one.slice(0, 8);
    body = `<div style="margin-top:28px">
      <h2 style="font-size:30px">${esc(label(tag.name))}</h2>
      <p class="small" style="font-size:15px;margin-top:6px">${one.length} of the ${PUBLISHED.length} institutions with guidance. ${esc(detail(tag))}</p>
      ${shown.map(e => `<div class="ev"><a class="ev__who" href="${U(BY_NAME[fold(e.i)])}">${esc(e.i)}</a>${quoteHTML(e)}<a class="small" href="${esc(e.u)}" target="_blank" rel="noopener">Source ↗</a></div>`).join("")}
      ${one.length > shown.length ? `<div class="ev"><button class="textbtn" data-all>Show all ${one.length}</button></div>` : ""}
      <p class="small" style="border-top:1px solid var(--line);padding-top:16px">Not found on the pages read for the other ${PUBLISHED.length - one.length}.</p>
    </div>`;
  } else {
    let list = INSTS;
    if (dim) list = list.filter(i => hasAny(i.n, tagNames(dim)));
    if (q) { const fq = fold(q); list = list.filter(i => fold(i.n).includes(fq) || fold(i.c).includes(fq) || fold(i.prov).includes(fq) || fold(i.p) === fq); }
    const shown = list, on = list.filter(i => PUBLISHED.includes(i)), off = list.filter(i => !PUBLISHED.includes(i));
    const quoteHits = q.length >= 3 ? EV.filter(e => fold(e.q).includes(fold(q))) : [];
    body = `
      ${q || dim ? `<p class="list-note">${plural(list.length, "university", "universities")}${q ? ` matching “${esc(q)}”` : ""}</p>` : ""}
      ${on.length ? `<table class="unis"><thead><tr><th scope="col">University</th>${CORE.map(d => `<th scope="col" class="c">${esc(d.label)}</th>`).join("")}<th scope="col" class="d">Last change</th></tr></thead><tbody>
        ${on.map(i => `<tr><th scope="row"><a href="${U(i)}">${esc(i.n)}</a> <span class="prov">${esc(i.p)}</span></th>${
          CORE.map(d => { const y = hasAny(i.n, tagNames(d)); return `<td class="c"><i class="k${y ? " on" : ""}" role="img" aria-label="${y ? "Found" : "Not found"}"></i></td>`; }).join("")
        }<td class="d">${lastChange(i.n) ? `<a href="updates.html#${esc(lastChange(i.n).id)}">${esc(shortDate(lastChange(i.n).date))}</a>` : ""}</td></tr>`).join("")}</tbody></table>` : ""}
      ${off.length ? `<h2 class="sect2">No public guidance found</h2><p class="offlist">${off.map(i => `<a href="${U(i)}">${esc(i.n)}</a>`).join(", ")}</p>` : ""}
      ${list.length > shown.length ? `<div class="row"><button class="textbtn" data-all>Show all ${list.length}</button></div>` : ""}
      ${quoteHits.length ? `<h2 style="font-size:26px;margin-top:40px">Quotes mentioning “${esc(q)}”</h2>
        ${quoteHits.slice(0, 6).map(e => `<div class="ev"><span class="small">${esc(label(e.t))}</span><a class="ev__who" href="${U(BY_NAME[fold(e.i)])}">${esc(e.i)}</a>${quoteHTML(e)}</div>`).join("")}
        ${quoteHits.length > 6 ? `<p class="small">and ${quoteHits.length - 6} more</p>` : ""}` : ""}`;
  }
  return `<div class="col col--wide">
    <div class="page-h">
      <h1>Universities</h1>
    </div>
    <div class="search"><label for="bq" style="position:absolute;left:-9999px">Search institutions and quotes</label>
      <input id="bq" type="search" autocomplete="off" value="${esc(q)}" placeholder="A university, a city, or a word like “syllabus”"></div>
    <div class="pills">${pills}<a href="about.html#looks-for" style="margin-left:6px;font-size:15px">What these mean</a></div>
    ${tagBtns}${body}
  </div>`;
}

/* ---------- university ---------- */
function university(i) {
  const tagged = TAGGED.has(i.n);
  const qs = CORE.map(d => {
    const found = [], missing = [];
    d.tags.forEach(t => {
      const e = evFor(i.n, t.name).sort((a, b) => a.q.length - b.q.length)[0];
      e ? found.push([t, e]) : missing.push(t);
    });
    return `<section class="u-q"><h2>${esc(d.q)}</h2><div class="checks">${found.map(([t, e]) => `<details class="check"><summary>${esc(label(t.name))}</summary>
        <div class="check__body">${quoteHTML(e)}<p class="small"><a href="${esc(e.u)}" target="_blank" rel="noopener">Source ↗</a> <a href="${link({ dim: d.id, tag: t.name })}">Who else does this</a></p></div></details>`).join("")}
      ${missing.length ? `<p class="missing">Not found: ${missing.map(t => esc((label(t.name)).replace(/^./, c => c.toLowerCase()))).join("; ")}</p>` : ""}</div></section>`;
  }).join("");
  const extras = DIMS[4].tags.filter(t => evFor(i.n, t.name).length);
  const mine = CHANGES.filter(x => x.name === i.n);
  return `<div class="col">
    <div class="u-h">
      <a href="${link({})}" class="small">← Universities</a>
      <h1>${esc(i.n)}</h1>
      <p class="small">${esc(i.c || i.prov)}${i.d.length ? `. ${plural(i.d.length, "document", "documents")} checked weekly.` : ""}</p>
    </div>
    ${mine.length ? `<section class="u-q"><h2>Changes</h2>${logRows(mine, false)}</section>` : ""}
    ${tagged ? qs : `<section class="u-q"><p class="lede" style="font-size:19px">No public guidance on generative AI found. <a href="${SITE.contact}" target="_blank" rel="noopener">Know of some?</a></p></section>`}
    ${extras.length ? `<p class="small" style="padding:18px 0;border-top:1px solid var(--line)">Also: ${extras.map(t => `<a href="${link({ dim: "more", tag: t.name })}">${esc(label(t.name).replace(/^./, c => c.toLowerCase()))}</a>`).join(", ")}</p>` : ""}
    ${i.d.length ? `<section class="docsec"><h2>Documents</h2>${docRows(i.d, d => [d.k, (d.by || "").replace(/^.* \/ Unattributed$/, "")])}</section>` : ""}
  </div>`;
}

/* ---------- resources ---------- */
/* Every published document in resources.csv, in one list that can be
   narrowed by what it is, who it's for, province and language. */
const NEEDS = [
  { id: "reuse", label: "Ready to reuse", note: "Sample syllabus statements, toolkits and assessment scales you can adapt.", types: ["Sample Statements", "Toolkit"] },
  { id: "guidance", label: "Guidance", note: "", types: ["Guidance", "Guidelines"] },
  { id: "policy", label: "Policies and principles", note: "", types: ["Policy", "Principles", "Statement"] },
  { id: "hubs", label: "Teaching centre hubs", note: "", types: ["Resource Hub"] },
  { id: "library", label: "Library guides", note: "", types: ["Library Guide"] },
];
const NEED_OF = k => NEEDS.find(n => n.types.includes(k)) || NEEDS[1];
const FOR = [
  { id: "instructors", label: "Instructors and course designers", re: /instructors|staff|everyone/i },
  { id: "students", label: "Students", re: /students|everyone/i },
  { id: "researchers", label: "Researchers", re: /researchers|everyone/i },
];
/* Tags (from tags.csv, matched by Page ID) worth flagging on a document card. */
const MARKS = {
  "Syllabus language": "Sample syllabus wording",
  "Assessment or outcomes rethought": "Assessment redesign",
  "Openly licensed": "Openly licensed",
};
const RES = p => "resources.html" + (Object.keys(p).length ? "#?" + new URLSearchParams(p) : "");

function resFilter(p) {
  const need = NEEDS.find(n => n.id === p.need), who = FOR.find(f => f.id === p.for);
  const q = fold((p.q || "").trim());
  return DOCS.filter(d => (!need || need.types.includes(d.k))
    && (!who || who.re.test(d.a || ""))
    && (!p.prov || d.inst.p === p.prov)
    && (!p.lang || d.l === p.lang || (d.l === "Bilingual" && p.lang !== "Bilingual"))
    && (!p.reuse || d.m.length)
    && (!q || [d.t, d.i, d.inst.c, d.inst.prov, d.k, d.by, (d.m || []).map(m => MARKS[m]).join(" ")].some(v => fold(v).includes(q))));
}
/* One line per document: its title, then only what the page around it doesn't already say. */
const docRows = (docs, meta) => `<ul class="docrows">${docs.map(d => `<li><a href="${esc(d.u)}" target="_blank" rel="noopener">${esc(d.t)}&nbsp;↗</a><span>${
    [...meta(d), d.l && d.l !== "English" ? d.l : "", d.f === "PDF" ? "PDF" : "", d.ck ? `checked by ${d.ck}` : ""].filter(Boolean).map(esc).join(", ")}</span></li>`).join("")}</ul>`;
function resList(p) {
  const list = resFilter(p);
  const byInst = p.group === "institution";
  const cmp = (a, b) => fold(a.i).localeCompare(fold(b.i)) || fold(a.t).localeCompare(fold(b.t));
  const groups = byInst
    ? [...new Set(list.sort(cmp).map(d => d.i))].map(n => ({ h: n, href: "index.html#" + BY_NAME[fold(n)].s, sub: BY_NAME[fold(n)].p, docs: list.filter(d => d.i === n) }))
    : NEEDS.map(n => ({ h: n.label, sub: n.note, docs: list.filter(d => NEED_OF(d.k) === n).sort(cmp) })).filter(g => g.docs.length);
  const insts = new Set(list.map(d => d.i)).size;
  const note = list.length
    ? `${list.length} document${list.length === 1 ? "" : "s"} from ${insts} institution${insts === 1 ? "" : "s"}.`
    : `Nothing matches. <button class="textbtn" data-clear>Clear the filters</button>`;
  return `<p class="list-note" aria-live="polite">${note}</p>
    ${groups.map(g => `<section class="resgroup"><h2>${g.href ? `<a href="${g.href}">${esc(g.h)}</a>` : esc(g.h)}<span class="small">${g.docs.length}</span></h2>
      ${g.sub ? `<p class="small resgroup__sub">${esc(g.sub)}</p>` : ""}
      ${docRows(g.docs, d => [byInst ? d.k : d.i])}</section>`).join("")}`;
}
function resources(p) {
  const provs = [...new Set(DOCS.map(d => d.inst.p).filter(Boolean))].sort();
  const langs = [...new Set(DOCS.map(d => d.l).filter(l => l && l !== "Bilingual"))].sort();
  const sel = (key, label, opts) => `<label class="sel"><span>${label}</span><select data-k="${key}">
      <option value="">${key === "for" ? "Anyone" : "All"}</option>
      ${opts.map(([v, t]) => `<option value="${esc(v)}"${p[key] === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  return `<div class="col col--wide">
    <div class="page-h">
      <h1>Resources</h1>
    </div>
    <div class="search"><label for="rq" style="position:absolute;left:-9999px">Search documents</label>
      <input id="rq" type="search" autocomplete="off" value="${esc(p.q || "")}" placeholder="A title, a university, or a word like “syllabus”"></div>
    <div class="pills" role="group" aria-label="What you need">
      <button class="pill" data-need="" aria-pressed="${!p.need}">Everything</button>
      ${NEEDS.map(n => `<button class="pill" data-need="${n.id}" aria-pressed="${p.need === n.id}">${esc(n.label)}</button>`).join("")}
    </div>
    <div class="selrow">
      ${sel("for", "For", FOR.map(f => [f.id, f.label]))}
      ${sel("prov", "Province", provs.map(v => [v, Object.keys(PROV).find(k => PROV[k] === v) || v]))}
      ${sel("lang", "Language", langs.map(v => [v, v]))}
      ${sel("group", "Group by", [["institution", "Institution"]]).replace(">All<", ">Type<")}
      <label class="chk"><input type="checkbox" data-k="reuse"${p.reuse ? " checked" : ""}> Has syllabus wording, assessment ideas or an open licence</label>
    </div>
    <div id="reslist">${resList(p)}</div>
    <p class="small" style="margin-top:36px"><a href="${SITE.contact}" target="_blank" rel="noopener">Suggest a missing document</a></p>
  </div>`;
}
function wireResources(p) {
  const state = { ...p };
  const update = () => {
    const clean = Object.fromEntries(Object.entries(state).filter(([, v]) => v));
    history.replaceState(null, "", RES(clean));
    $("#reslist").innerHTML = resList(clean);
    const c = $("[data-clear]"); if (c) c.onclick = () => { history.replaceState(null, "", "resources.html"); route(); };
  };
  document.querySelectorAll("[data-need]").forEach(b => b.onclick = () => {
    state.need = b.dataset.need;
    document.querySelectorAll("[data-need]").forEach(x => x.setAttribute("aria-pressed", x === b));
    update();
  });
  document.querySelectorAll("select[data-k]").forEach(s => s.onchange = () => { state[s.dataset.k] = s.value; update(); });
  const chk = $("input[data-k=reuse]"); chk.onchange = () => { state.reuse = chk.checked ? "1" : ""; update(); };
  let t; $("#rq").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); update(); }, 150); });
  const c = $("[data-clear]"); if (c) c.onclick = () => { history.replaceState(null, "", "resources.html"); route(); };
}

/* ---------- insights ---------- */
function insightsList() {
  return `<div class="col"><div class="page-h"><h1>Insights</h1><p class="lede" style="font-size:19px">Patterns across the guidance, written by Claude from the pages this site follows. Every example links to its source.</p></div>
    ${INSIGHTS.map(x => `<div class="ins"><a href="${INS(x)}">${esc(x.title)}</a><p>${esc(x.sum)}</p></div>`).join("")}
    <p class="small" style="margin-top:36px"><a href="${SITE.contact}" target="_blank" rel="noopener">Suggest a pattern or a correction</a></p></div>`;
}
function insight(id) {
  const x = INSIGHTS.find(v => v.id === id);
  if (!x) return insightsList();
  return `<div class="col"><div class="page-h" style="padding-bottom:12px"><a href="insights.html" class="small">← Insights</a>
    <h1 style="font-size:clamp(32px,4.2vw,42px);margin-top:12px">${esc(x.title)}</h1><p class="lede" style="font-size:19px;margin-top:6px">${esc(x.sum)}</p></div>
    <article class="prose">${markdown(x.body)}</article></div>`;
}

/* ---------- updates ---------- */
/* A dated, permanent log: one entry per weekly check (from history/) and
   the milestones backdated from git history (history/milestones.csv). */
const longDate = d => { const t = new Date(d + "T12:00:00"); return isNaN(t) ? d : t.toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" }); };
const GH = "https://github.com/charlesgedeon/can-uni-ai/blob/main/";
/* Entries show the change itself: a headline, the wording that went and the wording
   that came. Who wrote what is said once, at the top of the page and in the footer;
   an entry mentions it only when it differs (checked by a person, or corrected). */
function changeItem(x) {
  const checked = x.checkedBy ? ` <span>Checked by ${esc(x.checkedBy)}${x.checkedOn ? `, ${esc(longDate(x.checkedOn))}` : ""}</span>` : "";
  return `<article class="chg" id="${esc(x.id)}">
    <h3>${x.inst ? `<a href="index.html#${x.inst.s}">${esc(x.name)}</a>` : esc(x.name)}</h3>
    <p class="chg__s">${esc(headline(x))}</p>
    ${x.was || x.now ? `<div class="diff">${x.was ? `<div class="rem">${esc(x.was)}</div>` : ""}${x.now ? `<div class="add">${esc(x.now)}</div>` : ""}</div>` : ""}
    <div class="chg__more">${x.fix ? correctionNote(x) : ""}
    <details class="chg__d" data-diff="${esc(x.diff)}"><summary>Full change</summary>
      ${x.head ? `<p class="chg__sum">${esc(x.fix ? x.fix["Corrected Summary"] : x.sum)}</p>` : ""}<div class="diff" data-full></div></details>
    <p class="chg__m"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.doc ? x.doc.t : "Source")}&nbsp;↗</a>${checked}</p></div></article>`;
}
/* A published summary that turned out wrong: say so, why, how it was checked, and keep the original words. */
function correctionNote(x) {
  const f = x.fix, ev = f.Evidence || "";
  const evLink = ev ? ` <a href="${/^https?:/.test(ev) ? esc(ev) : GH + esc(ev)}" target="_blank" rel="noopener">Evidence</a>` : "";
  return `<details class="chg__fix"><summary>Corrected ${esc(longDate(f.Corrected))}</summary><p>${esc(f["What Was Wrong"])}</p><p>${esc(f["How It Was Checked"])}${evLink}</p>
    <p>Correction by ${esc(f["Corrected By"])}. The summary first read: <s>${esc(x.sum)}</s></p></details>`;
}
const names = xs => [...new Set(xs.map(x => x.name))].join(", ");
function weekEntry(w) {
  const extra = [
    w.minor.length ? `<details class="quiet"><summary>${plural(new Set(w.minor.map(x => x.url)).size, "small edit", "small edits")} not listed</summary><p>News feeds, event listings, menus and dates, at ${esc(names(w.minor))}.</p></details>` : "",
    w.pending.length ? `<p class="quiet">${plural(w.pending.length, "changed page", "changed pages")} still to be read: ${esc(names(w.pending))}.</p>` : "",
    w.first.length ? `<p class="quiet">Started following ${plural(w.first.length, "page", "pages")} from ${esc(names(w.first))}.</p>` : "",
  ].join("");
  return `<section class="ent" id="week-${w.id}"><div class="ent__d"><h2><small>Week of</small> ${esc(shortDate(w.id))}</h2>${w.checked ? `<p>${w.read} of ${w.checked} pages read</p>` : ""}</div>
    <div>${w.items.length ? w.items.map(changeItem).join("") : `<p class="ent__none">No changes to guidance</p>`}${extra}</div></section>`;
}
function milestoneEntry(m) {
  return `<section class="ent" id="found-${m.date}"><div class="ent__d"><h2>${esc(shortDate(m.date))}</h2></div>
    <div><h3>${esc(m.title)}</h3><div class="prose">${markdown(m.body)}</div>${m.basis ? `<p class="small">Source: ${esc(m.basis)}</p>` : ""}</div></section>`;
}
function updates() {
  const all = [...WEEKS.map(w => ({ d: w.id, h: weekEntry(w) })), ...MILESTONES.map(m => ({ d: m.date, h: milestoneEntry(m) }))]
    .sort((a, b) => b.d.localeCompare(a.d));
  let year = "";
  const withYears = all.map(x => { const y = x.d.slice(0, 4), h = y !== year ? `<p class="yr">${y}</p>` : ""; year = y; return h + x.h; });
  return `<div class="col col--wide"><div class="page-h"><h1>Updates</h1>
    <p class="lede" style="font-size:19px">Every Monday a script reads the ${SITE.checked ? esc(SITE.checked.n) + " " : ""}pages this site follows and logs what changed. Claude writes the headlines. The quoted wording is the university's.</p>
    <p class="small" style="margin-top:6px"><a href="updates.xml">RSS</a> <a href="${GH}history/README.md" target="_blank" rel="noopener">Data</a> <a href="${SITE.newsletter}" target="_blank" rel="noopener">Charlie's newsletter</a></p></div>
    ${withYears.join("") || `<p class="quiet">Nothing yet.</p>`}
    <p class="small" style="margin-top:36px">Entries are grouped by the week the check ran, which can be later than the day the university made the change. <a href="${SITE.contact}" target="_blank" rel="noopener">Suggest a correction</a></p></div>`;
}
/* Diffs load when opened: lines starting "-" were removed, "+" added. */
function wireUpdates() {
  document.querySelectorAll("details[data-diff]").forEach(d => d.addEventListener("toggle", async () => {
    if (!d.open || d.dataset.loaded) return;
    d.dataset.loaded = "1";
    const box = d.querySelector("[data-full]"), path = d.dataset.diff;
    if (!path) return;
    try {
      const res = await fetch(path, { cache: "no-cache" });
      if (!res.ok) throw new Error(res.status);
      const lines = (await res.text()).split("\n").filter(l => /^[-+] /.test(l));
      const shown = lines.slice(0, 14).map(l => `<div class="${l[0] === "+" ? "add" : "rem"}">${esc(l.slice(2).length > 400 ? l.slice(2, 400) + "…" : l.slice(2))}</div>`).join("");
      box.innerHTML = shown + `<p class="small" style="margin-top:8px">${lines.length > 14 ? `Showing 14 of ${lines.length} changed lines. ` : ""}<a href="${GH}${esc(path)}" target="_blank" rel="noopener">Full diff</a></p>`;
    } catch (e) {
      box.innerHTML = `<p class="small"><a href="${GH}${esc(path)}" target="_blank" rel="noopener">Open the diff on GitHub</a></p>`;
    }
  }));
}

/* ---------- about ---------- */
function about() {
  return `<div class="col"><div class="page-h"><h1>About</h1>
    <p class="lede">A plain record of what Canadian universities publish about generative AI in teaching, so that teaching and learning centres can see what peers are doing and stop reinventing documents that already exist three provinces over.</p></div>
    <section class="sec" id="looks-for"><h2>What the monitor looks for</h2>
      <p>The monitor follows the public pages of ${INSTS.length} Canadian universities and similar institutions. Each one is read for the same 16 things, grouped under questions that teaching and learning centres often ask. An item counts only when the institution's own page says it, and the site shows the sentence and a link. The number is how many institutions it was found at, and the smaller line says what a page has to do to count.</p>
      ${DIMS.map(d => `<h3>${esc(d.q)}</h3><ul class="looks">${d.tags.map(t => `<li><a href="${link({ dim: d.id, tag: t.name })}">${esc(label(t.name))}</a><b>${count(t.name)}</b>${detail(t) ? `<span>${esc(t.def.replace(/^./, c => c.toUpperCase()))}</span>` : ""}</li>`).join("")}</ul>`).join("")}
      <p><strong>"Not found" is not "no".</strong> It means the pages that were read don't say so. The institution may cover it in an internal document, behind a sign-in, or on a page the monitor hasn't found.</p>
      <p>Nothing is scored or ranked. Finding more items doesn't make one university's guidance better than another's.</p>
      <p>The weekly check is separate: it looks for any change in a page's wording, whether or not it concerns these 16 things.</p>
    </section>
    <section class="sec" id="how"><h2>How this is made</h2>
      <p>This is an experiment in using AI to understand AI policies and guidelines in education. Charlie Gedeon runs it alone, with a lot of help from software and from Claude, an AI model made by Anthropic. The site aims to make clear at all times which parts a script did, which parts Claude wrote, and which parts Charlie checked by hand. This page, like most of the text on the site, was written by Claude.</p>
      <table class="who"><thead><tr><th scope="col">Who</th><th scope="col">What they do</th></tr></thead><tbody>
        <tr><th scope="row">Scripts</th><td>Every Monday, plain code fetches every page in the directory and notes which ones changed. Once a month it checks every link and looks for new pages at all ${INSTS.length} institutions, including the ones with nothing published. No AI is involved in this part.</td></tr>
        <tr><th scope="row">Claude (AI)</th><td>Finds pages, reads them, proposes tags, pulls out the quotes, and writes the short summaries of what changed on the <a href="updates.html">Updates</a> page. Code then checks that every quote appears word for word on the page, and drops any that don't.</td></tr>
        <tr><th scope="row">Charlie</th><td>Sets the questions and decides what counts. Claude's weekly work arrives as a proposal, and nothing goes live until Charlie approves it. Charlie spot-checks, but doesn't open every source. Anything Charlie checked by hand says "checked by Charlie". Everything else on the site has not been checked by a person.</td></tr>
      </tbody></table>
      <p>Expect mistakes. That's why every Yes carries a quote and a link, so you can check it yourself in one click, and <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">tell Charlie</a> when it's wrong.</p>
      <p>Anything published automatically, like the weekly release notes on <a href="https://github.com/charlesgedeon/can-uni-ai/releases" target="_blank" rel="noopener">GitHub</a>, is posted by a bot account and says so at the top. Only text Charlie typed by hand is written as "I", and it carries Charlie's name.</p>
      <details><summary>Frameworks the tags draw on</summary><p style="font-size:15px;margin-top:8px">Québec's 2025 ministry guide; B.C.'s draft model principles (2025); HEQCO's recommendations for Ontario universities (2025); Ho et al. (2026) on Canadian polytechnics and U15 universities; the Russell Group principles (2023); TEQSA (2024); the AI Assessment Scale (Perkins, Roe and Furze, 2024); Suchikova and Omelchuk (2026); Li et al. (2026); Chan (2023).</p></details>
      <details><summary>The technical details</summary><p style="font-size:15px;margin-top:8px">The full pipeline, including where AI is used and where it isn't, is written up in <a href="https://github.com/charlesgedeon/can-uni-ai/blob/main/docs/pipeline.md" target="_blank" rel="noopener">docs/pipeline.md</a>. The data and every change are open on <a href="https://github.com/charlesgedeon/can-uni-ai/tree/main/data" target="_blank" rel="noopener">GitHub</a>.</p></details>
    </section>
    <section class="sec"><h2>Help keep it accurate</h2><p>A missing document, a dead link, a tag you'd read differently: all of it helps. <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">Send it to Charlie</a> and it will be folded in.</p></section>
    <section class="sec"><h2>Use and cite the data</h2>
      <p>The data is free to reuse with credit, under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Quotes from university pages stay under each university's own terms.</p>
      <p>Cite it as: Gedeon, C. (Ed.). <em>Campus AI Monitor</em>. campusaimonitor.ca. Accessed ${esc(longDate(new Date().toLocaleDateString("en-CA")))}.</p>
      <p>Documents are collected and tagged with AI and automation, under Charlie Gedeon's direction. See <a href="#how">How this is made</a>.</p>
      <p>This site was previously called the Canadian University AI Monitor, at canuniai.ca.</p></section>
    <section class="sec" style="border-bottom:1px solid var(--line)"><h2>Who's behind it</h2>
      <p>I'm Charlie Gedeon, a university instructor and instructional and UX designer. I build tools that help people learn together. I made this because I kept being asked "what is everyone else doing?" and kept not having a good answer.</p>
      <p>I give talks and workshops on AI and learning. <a href="${SITE.contact}" target="_blank" rel="noopener">Get in touch</a>.</p>
      <p style="font-size:15px"><a href="https://charliegedeon.com" target="_blank" rel="noopener">My work</a> · <a href="https://www.youtube.com/watch?v=m8WomdCLBqE" target="_blank" rel="noopener">TEDx talk</a> · <a href="https://www.linkedin.com/in/charlesgedeon/" target="_blank" rel="noopener">LinkedIn</a> · <a href="https://charliegedeon.com/newsletter/" target="_blank" rel="noopener">Newsletter</a></p>
    </section></div>`;
}

/* ---------- events ---------- */
function wire(section, p) {
  if (section === "home") wireSearch($("#hq"), $("#hq-drop"));
  if (section === "resources") return wireResources(p);
  if (section === "updates") return wireUpdates();
  if (section !== "browse") return;
  const go = next => { route.keepScroll = true; const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v)); location.hash = link(clean).replace(/^[^#]*#/, ""); };
  document.querySelectorAll("[data-dim]").forEach(b => b.onclick = () => go({ dim: p.dim === b.dataset.dim ? "" : b.dataset.dim }));
  document.querySelectorAll("[data-tag]").forEach(b => b.onclick = () => go({ dim: p.dim, tag: b.dataset.tag }));
  const all = $("[data-all]"); if (all) all.onclick = () => go({ ...p, all: "1" });
  const bq = $("#bq"); let t;
  bq.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { go({ q: bq.value.trim() }); setTimeout(() => { const el = $("#bq"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 0); }, 250); });
}

let closeDrop = null;
document.addEventListener("click", e => closeDrop && closeDrop(e));

window.App = function (page) {
  PAGE = page;
  // Old directory links (index.html?q=…&province=…) open Browse all with that search.
  if (page === "index" && location.search && !location.hash) {
    const old = new URLSearchParams(location.search);
    const q = old.get("q") || old.get("province") || "";
    history.replaceState(null, "", "index.html" + (q || old.toString() ? link(q ? { q } : {}) : ""));
  }
  let seen = "";
  loadData(data => {
    const sig = JSON.stringify([data.institutions, data.resources, data.insights, data.tags, data.history]);
    if (sig === seen) return;            // the CSVs match the snapshot: nothing to redraw
    const first = !seen; seen = sig;
    setData(data);
    route.keepScroll = !first;
    route();
  });
  window.addEventListener("hashchange", route);
  document.querySelector(".skip")?.addEventListener("click", e => { e.preventDefault(); $("#main").focus(); });
};
