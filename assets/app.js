/* ==================================================================
   app.js — pages for canuniai.ca: Home, Browse all, University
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
let WEEKS = [], MILESTONES = [], UNITS = [];

const PROV = { "Alberta": "AB", "British Columbia": "BC", "Manitoba": "MB", "New Brunswick": "NB",
  "Newfoundland and Labrador": "NL", "Nova Scotia": "NS", "Ontario": "ON", "Prince Edward Island": "PE",
  "Quebec": "QC", "Québec": "QC", "Saskatchewan": "SK" };

function setData(data) {
  const docs = {};
  (data.resources || []).filter(r => yes(r.Publish) && r.Institution).forEach(r => {
    (docs[fold(r.Institution)] ||= []).push({ id: r["Resource ID"] || "", t: docTitle(r["Resource Title"], r["Document Type"]),
      u: r.URL, k: r["Document Type"], by: r["Issued By"], a: r.Audience, l: r.Language, f: r.Format, ck: (r["Checked By"] || "").trim(), ckd: (r["Checked On"] || "").trim(),
      lv: r.Level || "Institution", fac: r["Faculty or School"] || "", dep: r["Department or Program"] || "" });
  });
  INSTS = (data.institutions || []).filter(r => yes(r.Publish) && r.Institution).map(r => ({
    s: slug(r.Institution), n: r.Institution, p: PROV[r.Province] || r.Province || "", prov: r.Province || "",
    c: r.City || "", lang: r["Language of Instruction"] || "", d: docs[fold(r.Institution)] || [], units: [] }))
    .sort((a, b) => fold(a.n).localeCompare(fold(b.n)));
  BY_NAME = Object.fromEntries(INSTS.map(i => [fold(i.n), i]));
  BY_SLUG = Object.fromEntries(INSTS.map(i => [i.s, i]));
  EV = (data.tags || []).filter(r => /^yes$/i.test(r.Value || "") && BY_NAME[fold(r.Institution)])
    .map(r => ({ i: BY_NAME[fold(r.Institution)].n, t: r.Tag, q: clip(r["Evidence (quote)"] || ""), u: r.URL,
      sm: /sample/i.test(r.Source || ""), from: r["Sample from"] || "" }));
  /* units.csv: faculties and schools checked for AI guidance of their own. */
  UNITS = (data.units || []).filter(r => yes(r.Publish) && BY_NAME[fold(r.Institution)])
    .map(r => ({ inst: BY_NAME[fold(r.Institution)], n: r.Level === "Department or Program" ? r["Department or Program"] : r["Faculty or School"],
      type: r["Unit Type"] || "", url: r["Unit URL"] || "", own: r.Approach === "Own guidance", g: r["Own Guidance URL"] || "",
      checked: r.Checked || "", how: r["How Checked"] || "", note: r.Notes || "" }))
    .sort((a, b) => fold(a.n).localeCompare(fold(b.n)));
  UNITS.forEach(u => u.inst.units.push(u));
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
const KIND_LABEL = { "New or changed rules": "Rules changed", "New guidance or advice": "New guidance",
  "New resources or links": "New resource", "Content removed": "Content removed", "Reorganized or reworded": "Reworded" };
function setHistory(h) {
  const rev = Object.fromEntries((h.reviews || []).filter(r => r.Status === "ok").map(r => [r["Change ID"], r]));
  // A correction replaces the summary shown, and the original stays visible beside it.
  const fix = Object.fromEntries((h.corrections || []).filter(c => c["Change ID"]).map(c => [c["Change ID"], c]));
  const docOf = Object.fromEntries(DOCS.map(d => [d.id, d]));
  const runs = (h.runs || []).filter(r => r["Run Date"]).sort((a, b) => a["Run Date"].localeCompare(b["Run Date"]));
  const weeks = {};
  const wk = d => (weeks[monday(d)] ||= { id: monday(d), items: [], minor: [], pending: [], first: [], checked: 0, last: "" });
  runs.forEach(r => { const w = wk(r["Run Date"]); w.checked = Number(r.Checked) || w.checked; w.last = r["Run Date"]; });
  (h.changes || []).forEach(c => {
    if (!c.Detected) return;
    const w = wk(c.Detected), r = rev[c["Change ID"]], inst = BY_NAME[fold(c.Institution)];
    const x = { id: c["Change ID"], date: c.Detected, inst, name: inst ? inst.n : c.Institution, url: c.URL, diff: c["Diff File"] || "",
      doc: docOf[c["Resource ID"]], type: r ? r["Change Type"] : "", sum: r ? r.Summary : "", model: r ? r.Model : "",
      checkedBy: r ? (r["Checked By"] || "").trim() : "", checkedOn: r ? (r["Checked On"] || "").trim() : "",
      fix: fix[c["Change ID"]] || null };
    if (c.Kind === "FIRST_SEEN") w.first.push(x);
    else if (c.Kind === "MINOR_EDIT" || (r && r.Substantive !== "Yes")) w.minor.push(x);
    else if (!r) w.pending.push(x);
    else w.items.push(x);
  });
  const rank = x => { const i = Object.keys(KIND_LABEL).indexOf(x.type); return i < 0 ? 99 : i; };
  WEEKS = Object.values(weeks).sort((a, b) => b.id.localeCompare(a.id));
  WEEKS.forEach(w => w.items.sort((a, b) => rank(a) - rank(b)));
  MILESTONES = (h.milestones || []).filter(m => m.Date && m.Title)
    .map(m => ({ date: m.Date, title: m.Title, body: m["Body (Markdown)"] || "", basis: m.Basis || "" }));
  const last = runs[runs.length - 1];
  SITE.checked = last ? { date: last["Run Date"], n: last.Checked } : null;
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
const quoteHTML = e => (e.sm ? `<p class="sample"><span class="sample__tag">From a sample only</span> No official statement found. This comes from sample course outline wording${e.from ? ` from ${esc(e.from)}` : ""}, offered for instructors to adapt.</p>` : "")
  + `<p class="quote">“${esc(e.q)}”</p>`;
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
  if (section === "updates" && location.hash && !route.keepScroll) { document.getElementById(location.hash.slice(1))?.scrollIntoView(); route.keepScroll = false; return; }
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
};
function home() {
  const total = PUBLISHED.length, none = INSTS.length - total;
  const latest = INSIGHTS[0];            // first by the Order column, so the pick stays editorial
  const stu = instsWith(["Students or community consulted"]);
  const dots = INSTS.map(i => ({ i, on: PUBLISHED.includes(i), st: stu.has(i.n) })).sort((a, b) => (b.on + b.st) - (a.on + a.st));
  return `
  <div class="col">
    <section class="hero">
      ${pill() || `<p class="kicker"><a href="about.html">An experiment in using AI to understand AI policies and guidelines in education.</a></p>`}
      <h1>See how Canadian universities are approaching generative AI, in their own words.</h1>
      <p class="lede">Writing or revisiting your institution's guidance? Look up a university, or find who is already doing something you're considering, with a quote and a link to the source for every point.</p>
      <div class="search" style="margin-top:30px">
        <label for="hq" style="position:absolute;left:-9999px">Search universities and topics</label>
        <input id="hq" type="search" autocomplete="off" placeholder="Find a university, or a topic like syllabus"
          role="combobox" aria-expanded="false" aria-controls="hq-drop">
        <div id="hq-drop" class="drop" role="listbox" hidden></div>
      </div>
      <p class="small" style="margin-top:10px">Or <a href="${link({})}">browse all ${INSTS.length} institutions</a>.</p>
    </section>
    <figure class="card dots-fig">
      <p class="label">${CHECKED ? esc(monthYear(CHECKED)) + " snapshot" : "Snapshot"}</p>
      <h2>${total} of ${INSTS.length} institutions publish guidance on generative AI. Only ${stu.size} say students helped write it.</h2>
      <div class="dots">${dots.map(d => `<a href="${U(d.i)}" class="dot${d.on ? " on" : ""}${d.st ? " st" : ""}" title="${esc(d.i.n)}" aria-label="${esc(d.i.n)}"></a>`).join("")}</div>
      <figcaption><span><i class="k on"></i><strong>${total}</strong> publish guidance</span><span><i class="k st"></i><strong>${stu.size}</strong> of them say students or the community helped shape it</span><span><i class="k"></i><strong>${none}</strong> have nothing public yet</span><span class="small">Each dot is one institution. Hover for its name, click to open it.</span></figcaption>
    </figure>
    <h2 class="sect">What that guidance covers</h2>
    <p style="color:var(--ink-2);margin:6px 0 18px">Four questions teaching and learning centres often ask. Each row counts institutions <strong style="color:var(--ink)">out of the ${total}</strong> that publish guidance. Click a row to read their wording.</p>
    ${CORE.map(d => `<section class="q">
        <p class="label">${esc(d.label)}</p>
        <h2>${esc(d.q)}</h2>
        <div class="trows">${d.tags.map(t => ({ t, n: count(t.name) })).sort((a, b) => b.n - a.n).map(({ t, n }) => `
          <a class="trow" href="${link({ dim: d.id, tag: t.name })}">
            <span class="trow__txt">${esc(PLAIN[t.name] || t.name)}</span>
            <span class="trow__bar" aria-hidden="true"><span style="width:${(n / total * 100).toFixed(1)}%"></span></span>
            <span class="trow__n">${n}</span>
          </a>`).join("")}
        </div>
      </section>`).join("")}
    ${latest ? `<p style="margin-top:36px;color:var(--ink-2)">Featured insight: <a href="${INS(latest)}">${esc(latest.title)}</a></p>` : ""}
  </div>`;
}
/* A one-line link to the Updates page, shown only when the latest weekly
   check is recent and found a change that matters. */
function pill() {
  const w = WEEKS[0];
  if (!w || !w.items.length) return "";
  const age = (Date.now() - new Date(w.id + "T12:00:00")) / 864e5;
  if (age > 13) return "";
  const n = instCount(w.items), when = age < 7 ? "this week" : "last week";
  return `<a class="pill" href="updates.html#week-${w.id}"><b>New</b><span>${n === 1 ? `${esc(w.items[0].name)} changed its` : `${n} universities changed their`} AI guidance ${when}</span><span aria-hidden="true">→</span></a>`;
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
      (r.ts.length ? `<div class="drop__h">Topics</div>` + r.ts.map(t => { const d = findTag(t.name).dim; return `<a role="option" href="${link({ dim: d.id, tag: t.name })}">${esc(t.name)}<span>${esc(d.label)}</span></a>`; }).join("") : "") +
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
function browse(p) {
  const dim = DIMS.find(d => d.id === p.dim);
  const tag = dim && p.tag ? dim.tags.find(t => t.name === p.tag) : null;
  const q = (p.q || "").trim();
  const help = p.help === "1";
  const pills = DIMS.map(d => `<button class="pill" data-dim="${d.id}" aria-pressed="${d === dim}">${esc(d.label)}</button>`).join("");
  const tagBtns = dim ? `<div class="tags"><h3 style="font-size:22px">${esc(dim.label)}</h3><p class="small" style="margin:2px 0 8px">${esc(dim.q)}</p>${
    dim.tags.map(t => `<button class="textbtn" data-tag="${esc(t.name)}" aria-pressed="${t === tag}">${esc(t.name)}<small>${count(t.name)}</small></button>`).join("")}</div>` : "";
  const helpBox = help ? `<div class="help">${DIMS.map(d => `<h3>${esc(d.label)}</h3><p class="small" style="margin:-2px 0 8px">${esc(d.q)}</p>${d.tags.map(t => `<p><strong>${esc(t.name)}</strong>: yes when a page ${esc(t.def)}.</p>`).join("")}`).join("")}</div>` : "";

  let body;
  if (tag) {
    const all = EV.filter(e => e.t === tag.name);
    const seen = new Set(); const one = all.filter(e => !seen.has(e.i) && seen.add(e.i));
    const shown = p.all ? one : one.slice(0, 8);
    body = `<div style="margin-top:28px">
      <h2 style="font-size:30px">${esc(tag.name)}</h2>
      <p class="small" style="font-size:15px;margin-top:6px">Yes when a page ${esc(tag.def)}. Found at ${one.length} of the ${PUBLISHED.length} institutions with published guidance.</p>
      ${shown.map(e => `<div class="ev"><a class="ev__who" href="${U(BY_NAME[fold(e.i)])}">${esc(e.i)}</a>${quoteHTML(e)}<a class="small" href="${esc(e.u)}" target="_blank" rel="noopener">Source page ↗</a></div>`).join("")}
      ${one.length > shown.length ? `<div class="ev"><button class="textbtn" data-all>Show all ${one.length}</button></div>` : ""}
      <p class="small" style="border-top:1px solid var(--line);padding-top:16px">Not found at the other ${PUBLISHED.length - one.length}. That means it wasn't found on the pages read, not that it doesn't happen.</p>
    </div>`;
  } else {
    let list = INSTS;
    if (dim) list = list.filter(i => hasAny(i.n, tagNames(dim)));
    if (q) { const fq = fold(q); list = list.filter(i => fold(i.n).includes(fq) || fold(i.c).includes(fq) || fold(i.prov).includes(fq) || fold(i.p) === fq); }
    const shown = list;
    const quoteHits = q.length >= 3 ? EV.filter(e => fold(e.q).includes(fold(q))) : [];
    body = `
      <p class="list-note">${dim ? `${list.length} institutions with evidence for this question. Pick a tag above to read their wording.` : q ? `${list.length} institution${list.length === 1 ? "" : "s"} match “${esc(q)}”.` : `All ${INSTS.length}, A to Z. A filled dot means evidence was found for that question.`}</p>
      ${shown.map(i => `<div class="row"><span><a href="${U(i)}">${esc(i.n)}</a><span class="prov">${esc(i.p)}</span></span><span class="marks">${
        TAGGED.has(i.n) ? CORE.map(d => `<span class="${hasAny(i.n, tagNames(d)) ? "y" : "n"}">${esc(d.label)}</span>`).join("") : `<span class="none">No published guidance found</span>`}</span></div>`).join("")}
      ${list.length > shown.length ? `<div class="row"><button class="textbtn" data-all>Show all ${list.length}</button></div>` : ""}
      ${quoteHits.length ? `<h2 style="font-size:26px;margin-top:40px">Quotes mentioning “${esc(q)}”</h2>
        ${quoteHits.slice(0, 6).map(e => `<div class="ev"><span class="small">${esc(e.t)}</span><a class="ev__who" href="${U(BY_NAME[fold(e.i)])}">${esc(e.i)}</a>${quoteHTML(e)}</div>`).join("")}
        ${quoteHits.length > 6 ? `<p class="small">and ${quoteHits.length - 6} more</p>` : ""}` : ""}`;
  }
  return `<div class="col col--wide">
    <div class="page-h">
      <h1>Browse all</h1>
      <p style="color:var(--ink-2)">${INSTS.length} institutions. Search, or pick a question to narrow things down.</p>
    </div>
    <div class="search"><label for="bq" style="position:absolute;left:-9999px">Search institutions and quotes</label>
      <input id="bq" type="search" autocomplete="off" value="${esc(q)}" placeholder="A university, a city, or a word like “syllabus”"></div>
    <div class="pills">${pills}<button class="textbtn" data-help style="margin-left:6px;font-size:15px">${help ? "Hide definitions" : "What do these mean?"}</button></div>
    ${helpBox}${tagBtns}${body}
  </div>`;
}

/* ---------- university ---------- */
const ISSUER = {
  "Teaching & Learning Centre": "its teaching and learning centre",
  "Academic Integrity Office": "its academic integrity office",
  "Library": "its library",
  "Provost / Academic Leadership": "the provost's office",
  "University-wide / Unattributed": "university-wide pages",
  "Faculty or School": "individual faculties and schools",
  "IT Services": "IT services",
};
/* A university's documents. When some come from faculties or departments,
   they get their own headings, so the institution-wide ones stay on top. */
const uDocCard = d => `<a class="doccard" href="${esc(d.u)}" target="_blank" rel="noopener">
        <span class="doccard__k">${esc(d.k)}</span>
        <span class="doccard__t">${esc(d.t)}</span>
        <span class="doccard__m">${unitName(d) ? esc(unitName(d)) : esc((d.by || "").replace(" / Unattributed", ""))}${d.a ? ` · for ${esc(d.a.toLowerCase().split("; ").join(" and "))}` : ""}${d.l && d.l !== "English" ? ` · ${esc(d.l)}` : ""}</span>
        <span class="doccard__go" aria-hidden="true">↗</span></a>`;
function uDocGroups(i) {
  const groups = LEVELS.map(l => ({ l, docs: i.d.filter(d => d.lv === l.v) })).filter(g => g.docs.length);
  if (groups.length === 1 && groups[0].l.v === "Institution") return `<div class="doccards">${i.d.map(uDocCard).join("")}</div>`;
  const head = { Institution: "Institution-wide", "Faculty or School": "From faculties and schools", "Department or Program": "From departments and programs" };
  return groups.map(g => `<h3 class="small docsec__h">${head[g.l.v]} · ${g.docs.length}</h3><div class="doccards">${g.docs.map(uDocCard).join("")}</div>`).join("");
}
/* Units checked for guidance of their own (units.csv): either a link to
   their guidance, or a note that they follow the university's. */
const unitLine = u => `<div class="unit ${u.own ? "unit--own" : ""}">
    <span class="unit__n">${u.url ? `<a href="${esc(u.url)}" target="_blank" rel="noopener">${esc(u.n)}</a>` : esc(u.n)}${u.type ? ` <span class="small">· ${esc(u.type.toLowerCase())}</span>` : ""}</span>
    <span class="unit__ap">${u.own ? `<a href="${esc(u.g)}" target="_blank" rel="noopener">Has its own AI guidance ↗</a>` : "Follows the university's guidance"}</span>
    ${u.note ? `<span class="small unit__note">${esc(u.note)}</span>` : ""}
  </div>`;
function uUnits(i) {
  if (!i.units.length) return "";
  const last = i.units.map(u => u.checked).sort().pop();
  return `<section class="docsec"><h2>Faculties and schools <span class="small">${i.units.length} checked</span></h2>
    <p class="small">Does the faculty or school publish AI guidance of its own, or does it follow ${esc(i.n)}'s? A unit that follows the university's has no guidance of its own that a search could find; instructors may still set rules in their syllabi.</p>
    <div class="units">${i.units.map(unitLine).join("")}</div>
    <p class="small">${esc(unitHow(i.units))}${last ? ` Last checked ${esc(dayMonthYear(last))}.` : ""}</p></section>`;
}
const unitHow = us => { const h = [...new Set(us.map(u => u.how).filter(Boolean))]; return h.length === 1 ? h[0].replace(/;?\s*$/, ".")
  : h.every(x => /by Claude/.test(x) && /not yet checked by a person/.test(x)) ? "Checked by Claude with web searches; not yet checked by a person."
  : "How each was checked is in data/units.csv."; };
function university(i) {
  const tagged = TAGGED.has(i.n);
  const issuers = {};
  i.d.forEach(d => { issuers[d.by] = (issuers[d.by] || 0) + 1; });
  const lead = Object.entries(issuers).sort((a, b) => b[1] - a[1])[0];
  const qs = CORE.map(d => `<section class="u-q"><h2>${esc(d.q)}</h2><div class="checks">${d.tags.map(t => {
      const e = evFor(i.n, t.name).sort((a, b) => a.q.length - b.q.length)[0];
      const label = esc(PLAIN[t.name] || t.name);
      if (!e) return `<div class="check no"><span class="check__mark" aria-hidden="true"></span><span class="check__txt">${label}</span><span class="check__st">Not found</span></div>`;
      return `<details class="check yes"><summary><span class="check__mark" aria-hidden="true"></span><span class="check__txt">${label}</span><span class="check__st">${e.sm ? "From a sample · " : ""}Read quote</span></summary>
        <div class="check__body">${quoteHTML(e)}<p class="small"><a href="${esc(e.u)}" target="_blank" rel="noopener">Source page ↗</a> · <a href="${link({ dim: d.id, tag: t.name })}">Others who do this</a></p></div></details>`;
    }).join("")}</div></section>`).join("");
  const extras = DIMS[4].tags.filter(t => evFor(i.n, t.name).length);
  return `<div class="col">
    <div class="u-h">
      <a href="${link({})}" class="small">← Browse all</a>
      <h1>${esc(i.n)}</h1>
      <p class="small">${esc(i.c || i.prov)} · ${esc(i.lang)} · ${i.d.length} document${i.d.length === 1 ? "" : "s"}${CHECKED && TAGGED.has(i.n) ? ` · checked ${esc(dayMonthYear(CHECKED))}` : ""}</p>
      ${lead ? `<p class="lede" style="margin:22px 0 26px;font-size:19px">Most of what ${esc(i.n)} publishes comes from ${esc(ISSUER[lead[0]] || "its " + lead[0].toLowerCase())}${Object.keys(issuers).length > 1 ? `, with ${Object.keys(issuers).length - 1} other source${Object.keys(issuers).length > 2 ? "s" : ""}` : ""}.</p>` : ""}
    </div>
    ${tagged ? qs : `<section class="u-q"><p class="lede" style="font-size:19px">No published generative-AI guidance was found for ${esc(i.n)}. If that's wrong, <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">tell me</a>.</p></section>`}
    ${extras.length ? `<p class="small" style="padding:18px 0;border-top:1px solid var(--line)">Also mentions: ${extras.map(t => `<a href="${link({ dim: "more", tag: t.name })}">${esc(t.name)}</a>`).join(", ")}</p>` : ""}
    ${i.d.length ? `<section class="docsec"><h2>Documents <span class="small">${i.d.length}</span></h2>${uDocGroups(i)}</section>` : ""}
    ${uUnits(i)}
    <p class="small" style="margin-top:36px">Read and tagged by AI, spot-checked by Charlie. <a href="about.html">How this is made</a> · <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">Suggest a correction</a></p>
  </div>`;
}

/* ---------- resources ---------- */
/* Every published document in resources.csv, in one list that can be
   narrowed by what it is, who it's for, province and language. */
const NEEDS = [
  { id: "reuse", label: "Ready to reuse", note: "Sample syllabus statements, toolkits and assessment scales you can adapt.", types: ["Sample Statements", "Toolkit"] },
  { id: "guidance", label: "Guidance", note: "Advice and guidelines for teaching and learning with AI.", types: ["Guidance", "Guidelines"] },
  { id: "policy", label: "Policies and principles", note: "Formal policies, principles and institutional statements.", types: ["Policy", "Principles", "Statement"] },
  { id: "hubs", label: "Teaching centre hubs", note: "Collections of resources, usually from a teaching and learning centre.", types: ["Resource Hub"] },
  { id: "library", label: "Library guides", note: "Library guides on using, citing and evaluating AI.", types: ["Library Guide"] },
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
/* Level: which part of the institution a document speaks for (resources.csv Level). */
const LEVELS = [
  { id: "institution", label: "Whole institution", v: "Institution" },
  { id: "faculty", label: "A faculty or school", v: "Faculty or School" },
  { id: "department", label: "A department or program", v: "Department or Program" },
];
const unitName = d => d.lv === "Department or Program" ? [d.dep, d.fac].filter(Boolean).join(", ") : d.lv === "Faculty or School" ? d.fac : "";
const RES = p => "resources.html" + (Object.keys(p).length ? "#?" + new URLSearchParams(p) : "");

function resFilter(p) {
  const need = NEEDS.find(n => n.id === p.need), who = FOR.find(f => f.id === p.for);
  const q = fold((p.q || "").trim());
  return DOCS.filter(d => (!need || need.types.includes(d.k))
    && (!who || who.re.test(d.a || ""))
    && (!p.prov || d.inst.p === p.prov)
    && (!p.level || (LEVELS.find(l => l.id === p.level) || {}).v === d.lv)
    && (!p.lang || d.l === p.lang || (d.l === "Bilingual" && p.lang !== "Bilingual"))
    && (!p.reuse || d.m.length)
    && (!q || [d.t, d.i, d.inst.c, d.inst.prov, d.k, d.by, d.fac, d.dep, (d.m || []).map(m => MARKS[m]).join(" ")].some(v => fold(v).includes(q))));
}
function docCard(d, showInst) {
  const meta = [unitName(d) ? esc(unitName(d)) : esc((d.by || "").replace(" / Unattributed", "")),
    d.a ? `for ${esc(d.a.toLowerCase().split("; ").join(" and "))}` : "",
    d.l && d.l !== "English" ? esc(d.l) : "", d.f === "PDF" ? "PDF" : "",
    d.ck ? `<span title="${esc(d.ck)} opened this document and confirmed it by hand${d.ckd ? " on " + esc(d.ckd) : ""}. Other entries were found and read by Claude.">Checked by ${esc(d.ck)}</span>` : ""].filter(Boolean).join(" · ");
  return `<div class="doccard doccard--res">
    <span class="doccard__k">${esc(d.k)}${showInst ? ` · <a href="index.html#${d.inst.s}">${esc(d.i)}</a>` : ""}</span>
    <a class="doccard__t" href="${esc(d.u)}" target="_blank" rel="noopener">${esc(d.t)}<span class="doccard__go" aria-hidden="true">↗</span></a>
    <span class="doccard__m">${meta}</span>
    ${d.m.length ? `<span class="doccard__marks">${d.m.map(m => `<span>${esc(MARKS[m])}</span>`).join("")}</span>` : ""}
  </div>`;
}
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
      <div class="doccards">${g.docs.map(d => docCard(d, !byInst)).join("")}</div></section>`).join("")}`;
}
/* units.csv on the Resources page: one panel, with a switcher per unit
   type (business schools, law faculties…). Each type lists which units
   have guidance of their own and which follow their university's. */
function unitPanels() {
  const count = t => UNITS.filter(u => u.type === t).length;
  const types = [...new Set(UNITS.map(u => u.type).filter(Boolean))].sort((a, b) => count(b) - count(a));
  if (!types.length) return "";
  const many = t => t.replace(/y$/, "ie") + "s";
  const row = u => `<li><a href="index.html#${u.inst.s}">${esc(u.n)}</a> <span class="small">${esc(u.inst.n)}</span>${u.own ? ` · <a href="${esc(u.g)}" target="_blank" rel="noopener" class="small">guidance ↗</a>` : ""}${u.own && u.note ? `<br><span class="small">${esc(u.note)}</span>` : ""}</li>`;
  const own = UNITS.filter(u => u.own).length;
  const tabs = types.map((t, i) => {
    const us = UNITS.filter(u => u.type === t);
    return `<button class="pill" data-unit-type="${i}" aria-pressed="${i === 0}">${esc(many(t))} <small>${us.filter(u => u.own).length}/${us.length}</small></button>`;
  }).join("");
  const bodies = types.map((t, i) => {
    const us = UNITS.filter(u => u.type === t), o = us.filter(u => u.own), c = us.filter(u => !u.own);
    return `<div data-unit-body="${i}"${i ? " hidden" : ""}>
      <div class="unitcols">
        <div><h3>Have their own · ${o.length}</h3><ul>${o.map(row).join("") || "<li class=\"small\">None found</li>"}</ul></div>
        <div><h3>Follow the university's · ${c.length}</h3><ul>${c.map(row).join("")}</ul></div>
      </div></div>`;
  }).join("");
  return `<details class="help unitpanel"><summary><strong>Faculties and schools: their own AI guidance, or the university's?</strong>
      <span class="small">${own} of ${UNITS.length} checked publish their own, across ${types.length} kinds of faculty</span></summary>
    <div class="pills unittabs" role="group" aria-label="Kind of faculty">${tabs}</div>
    ${bodies}
    <p class="small">"Follow the university's" means no guidance of the faculty's own was found; instructors may still set rules in their syllabi. ${esc(unitHow(UNITS))}</p></details>`;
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
      <p class="lede" style="font-size:19px">Every document the scans found, in one place: ${DOCS.length} pages, PDFs and guides from ${new Set(DOCS.map(d => d.i)).size} institutions. Written for course designers, instructors, instructional designers and the people who support them. If someone has already written it, start from theirs.</p>
    </div>
    <div class="search"><label for="rq" style="position:absolute;left:-9999px">Search documents</label>
      <input id="rq" type="search" autocomplete="off" value="${esc(p.q || "")}" placeholder="A title, a university, or a word like “syllabus”"></div>
    <div class="pills" role="group" aria-label="What you need">
      <button class="pill" data-need="" aria-pressed="${!p.need}">Everything</button>
      ${NEEDS.map(n => `<button class="pill" data-need="${n.id}" aria-pressed="${p.need === n.id}">${esc(n.label)}</button>`).join("")}
    </div>
    <div class="selrow">
      ${sel("for", "For", FOR.map(f => [f.id, f.label]))}
      ${sel("level", "Level", LEVELS.map(l => [l.id, l.label]))}
      ${sel("prov", "Province", provs.map(v => [v, Object.keys(PROV).find(k => PROV[k] === v) || v]))}
      ${sel("lang", "Language", langs.map(v => [v, v]))}
      ${sel("group", "Group by", [["institution", "Institution"]]).replace(">All<", ">Type<")}
      <label class="chk"><input type="checkbox" data-k="reuse"${p.reuse ? " checked" : ""}> Has syllabus wording, assessment ideas or an open licence</label>
    </div>
    ${unitPanels()}
    <div id="reslist">${resList(p)}</div>
    <p class="small" style="margin-top:36px">Found and sorted by AI, spot-checked by Charlie. Links are checked monthly. <a href="about.html">How this is made</a> · <a href="${SITE.contact}" target="_blank" rel="noopener">Suggest a missing document</a></p>
  </div>`;
}
function wireResources(p) {
  const state = { ...p };
  document.querySelectorAll("[data-unit-type]").forEach(b => b.onclick = () => {
    document.querySelectorAll("[data-unit-type]").forEach(x => x.setAttribute("aria-pressed", x === b));
    document.querySelectorAll("[data-unit-body]").forEach(x => { x.hidden = x.dataset.unitBody !== b.dataset.unitType; });
  });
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
  return `<div class="col"><div class="page-h"><h1>Insights</h1><p class="lede" style="font-size:19px">Read one university's AI guidance and you learn about that university. Read forty and you start to see the shape of a national conversation, including the parts nobody is having. These are patterns worth arguing with, not findings to cite.</p>
    <p class="small" style="margin-top:12px">Written by Claude (AI) from the pages in this directory. Every example links to its source, but not every claim has been checked by a person, and these pages say so rather than imply a rigour that isn't there. The aim is to start conversations between the people doing this work, not to publish a literature review.</p></div>
    ${INSIGHTS.map(x => `<div class="ins"><a href="${INS(x)}">${esc(x.title)}</a><p>${esc(x.sum)}</p></div>`).join("")}
    <p class="small" style="margin-top:36px">Noticed a pattern that's missing here, or one that's wrong? <a href="${SITE.contact}" target="_blank" rel="noopener">Send it over</a>.</p></div>`;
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
/* Who did what, from the data: the script found it, Claude summarized it,
   and a person checked it only when history/reviews.csv says so. */
const modelName = m => /claude/i.test(m || "") ? "Claude" : (m || "AI");
function provenance(x) {
  const checked = x.checkedBy ? `Checked by ${esc(x.checkedBy)}${x.checkedOn ? ` on ${esc(longDate(x.checkedOn))}` : ""}` : "Not checked by a person";
  return `Found by the weekly check script · Summary by ${esc(modelName(x.model))} · ${checked}`;
}
function changeItem(x) {
  const k = KIND_LABEL[x.type];
  return `<div class="chg">
    <p class="chg__i">${k ? `<span class="chg__k">${esc(k)}</span>` : ""}${x.inst ? `<a href="index.html#${x.inst.s}">${esc(x.name)}</a>` : esc(x.name)}${x.doc ? ` <span>· ${esc(x.doc.t)}</span>` : ""}</p>
    <p class="chg__s">${esc(x.fix ? x.fix["Corrected Summary"] : x.sum)} <span class="ai" title="Written by ${esc(x.model)} from the changed text. Check the exact wording below.">AI summary</span></p>
    ${x.fix ? correctionNote(x) : ""}
    ${x.diff ? `<details class="chg__d" data-diff="${esc(x.diff)}"><summary>What changed, word for word</summary><div class="diff"><p class="small">Loading…</p></div></details>` : ""}
    <p class="chg__m">${provenance(x)} · <a href="${esc(x.url)}" target="_blank" rel="noopener" style="white-space:nowrap">Source page ↗</a></p></div>`;
}
/* A published summary that turned out wrong: say so, why, how it was checked, and keep the original words. */
function correctionNote(x) {
  const f = x.fix, ev = f.Evidence || "";
  const evLink = ev ? ` <a href="${/^https?:/.test(ev) ? esc(ev) : GH + esc(ev)}" target="_blank" rel="noopener">Evidence</a>` : "";
  return `<div class="chg__fix"><p><strong>Corrected ${esc(longDate(f.Corrected))}.</strong> ${esc(f["What Was Wrong"])} ${esc(f["How It Was Checked"])}${evLink}</p>
    <p class="small">Correction written by ${esc(f["Corrected By"])}. Original summary, as first posted: <s>${esc(x.sum)}</s></p></div>`;
}
const names = xs => [...new Set(xs.map(x => x.name))].join(", ");
function weekEntry(w) {
  const n = instCount(w.items);
  const head = w.items.length ? `${plural(n, "university", "universities")} changed ${n === 1 ? "its" : "their"} AI guidance` : "No meaningful changes";
  const extra = [
    w.minor.length ? `<details class="quiet"><summary>Small edits on ${plural(new Set(w.minor.map(x => x.url)).size, "other page", "other pages")}, not listed</summary><p>News feeds, event listings, menus and dates, at ${esc(names(w.minor))}.</p></details>` : "",
    w.pending.length ? `<p class="quiet">${plural(w.pending.length, "page", "pages")} changed and ${w.pending.length === 1 ? "is" : "are"} waiting to be read: ${esc(names(w.pending))}.</p>` : "",
    w.first.length ? `<p class="quiet">Now also following ${plural(w.first.length, "page", "pages")} from ${esc(names(w.first))}.</p>` : "",
  ].join("");
  return `<section class="ent" id="week-${w.id}"><p class="ent__d">Week of ${esc(longDate(w.id))}</p>
    <h2>${head}</h2>
    <p class="small">${w.checked ? `${w.checked} source pages checked, most recently ${esc(longDate(w.last))}.` : ""}</p>
    ${w.items.map(changeItem).join("")}${extra}</section>`;
}
function milestoneEntry(m) {
  return `<section class="ent ent--past" id="found-${m.date}"><p class="ent__d">${esc(longDate(m.date))} · before weekly checks</p>
    <h2>${esc(m.title)}</h2><div class="prose">${markdown(m.body)}</div>${m.basis ? `<p class="small">Worked out from: ${esc(m.basis)}</p>` : ""}</section>`;
}
function updates() {
  const all = [...WEEKS.map(w => ({ d: w.id, h: weekEntry(w) })), ...MILESTONES.map(m => ({ d: m.date, h: milestoneEntry(m) }))]
    .sort((a, b) => b.d.localeCompare(a.d));
  return `<div class="col"><div class="page-h"><h1>Updates</h1>
    <p class="lede" style="font-size:19px">What changed in Canadian universities' public guidance on generative AI, week by week. Every Monday a script re-reads all ${SITE.checked ? esc(SITE.checked.n) + " " : ""}source pages and notes what changed. Claude reads the changes and summarizes the ones that matter. The exact wording is always one click away.</p>
    <p class="small" style="margin-top:12px"><a href="updates.xml">Subscribe by RSS</a> · <a href="${SITE.newsletter}" target="_blank" rel="noopener">Newsletter</a> · <a href="${GH}history/README.md" target="_blank" rel="noopener">Full change log and data</a></p></div>
    ${all.map(x => x.h).join("") || `<p class="quiet">Nothing yet.</p>`}
    <p class="small" style="margin-top:36px">A change's date is when the check noticed it, not when the university made it. Entries are not edited after they're posted, except for corrections, which are marked and keep the original wording. <a href="${SITE.contact}" target="_blank" rel="noopener">Suggest a correction</a></p></div>`;
}
/* Diffs load when opened: lines starting "-" were removed, "+" added. */
function wireUpdates() {
  document.querySelectorAll("details[data-diff]").forEach(d => d.addEventListener("toggle", async () => {
    if (!d.open || d.dataset.loaded) return;
    d.dataset.loaded = "1";
    const box = d.querySelector(".diff"), path = d.dataset.diff;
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
    <section class="sec"><h2>How this is made</h2>
      <p>This is an experiment in using AI to understand AI policies and guidelines in education. Charlie Gedeon runs it alone, with a lot of help from software and from Claude, an AI model made by Anthropic. The site aims to make clear at all times which parts a script did, which parts Claude wrote, and which parts Charlie checked by hand. This page, like most of the text on the site, was written by Claude.</p>
      <table class="who"><thead><tr><th scope="col">Who</th><th scope="col">What they do</th></tr></thead><tbody>
        <tr><th scope="row">Scripts</th><td>Every Monday, plain code fetches every page in the directory and notes which ones changed. Once a month it checks every link and looks for new pages at all ${INSTS.length} institutions, including the ones with nothing published. No AI is involved in this part.</td></tr>
        <tr><th scope="row">Claude (AI)</th><td>Finds pages, reads them, proposes tags, pulls out the quotes, and writes the short summaries of what changed on the <a href="updates.html">Updates</a> page. Code then checks that every quote appears word for word on the page, and drops any that don't.</td></tr>
        <tr><th scope="row">Charlie</th><td>Sets the questions and decides what counts. Claude's weekly work arrives as a proposal, and nothing goes live until Charlie approves it. Charlie spot-checks, but doesn't open every source. When Charlie has checked something by hand, it says so.</td></tr>
      </tbody></table>
      <p>Expect mistakes. That's why every Yes carries a quote and a link, so you can check it yourself in one click, and <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">tell Charlie</a> when it's wrong.</p>
      <p>Anything published automatically, like the weekly release notes on <a href="https://github.com/charlesgedeon/can-uni-ai/releases" target="_blank" rel="noopener">GitHub</a>, is posted by a bot account and says so at the top. Only text Charlie typed by hand is written as "I", and it carries Charlie's name.</p>
      <p>The site is organized around four questions that teaching and learning centres ask most. A tag shows <strong>Yes</strong> only when an institution's own public page says so. Otherwise it shows <strong>Not found</strong>, which means it wasn't found on the pages that were read, not that the institution doesn't do it. Nothing is scored or ranked.</p>
      <details><summary>The 16 tags and what counts as Yes</summary>${DIMS.map(d => `<p style="margin:14px 0 0;font-weight:600">${esc(d.label)}</p><p class="small" style="margin:0 0 4px">${esc(d.q)}</p>${d.tags.map(t => `<p style="font-size:15px">${esc(t.name)}: yes when a page ${esc(t.def)}.</p>`).join("")}`).join("")}</details>
      <details><summary>Frameworks the tags draw on</summary><p style="font-size:15px;margin-top:8px">Québec's 2025 ministry guide; B.C.'s draft model principles (2025); HEQCO's recommendations for Ontario universities (2025); Ho et al. (2026) on Canadian polytechnics and U15 universities; the Russell Group principles (2023); TEQSA (2024); the AI Assessment Scale (Perkins, Roe and Furze, 2024); Suchikova and Omelchuk (2026); Li et al. (2026); Chan (2023).</p></details>
      <details><summary>The technical details</summary><p style="font-size:15px;margin-top:8px">The full pipeline, including where AI is used and where it isn't, is written up in <a href="https://github.com/charlesgedeon/can-uni-ai/blob/main/docs/pipeline.md" target="_blank" rel="noopener">docs/pipeline.md</a>. The data and every change are open on <a href="https://github.com/charlesgedeon/can-uni-ai/tree/main/data" target="_blank" rel="noopener">GitHub</a>.</p></details>
    </section>
    <section class="sec"><h2>Help keep it accurate</h2><p>A missing document, a dead link, a tag you'd read differently: all of it helps. <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">Send it to Charlie</a> and it will be folded in.</p></section>
    <section class="sec" style="border-bottom:1px solid var(--line)"><h2>Who's behind it</h2>
      <p>I'm Charlie Gedeon, a university instructor and instructional and UX designer. I build tools that help people learn together. I made this because I kept being asked "what is everyone else doing?" and kept not having a good answer.</p>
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
  document.querySelectorAll("[data-dim]").forEach(b => b.onclick = () => go({ dim: p.dim === b.dataset.dim ? "" : b.dataset.dim, help: p.help }));
  document.querySelectorAll("[data-tag]").forEach(b => b.onclick = () => go({ dim: p.dim, tag: b.dataset.tag, help: p.help }));
  const all = $("[data-all]"); if (all) all.onclick = () => go({ ...p, all: "1" });
  $("[data-help]").onclick = () => go({ ...p, help: p.help === "1" ? "" : "1" });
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
