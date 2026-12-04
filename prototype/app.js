/* Canadian University AI — clickable prototype.
   Real data: institutions + documents from data/*.csv, tags from the
   December 2026 tagging run. No scores: every view counts institutions
   per question or tag, never tags per institution. */

const { insts: INSTS, ev: EV, insights: INSIGHTS } = window.DATA;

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
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fold = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const words = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const startsAny = (q, list) => list.some(w => w.startsWith(q));
const BY_NAME = Object.fromEntries(INSTS.map(i => [i.n, i]));
const BY_SLUG = Object.fromEntries(INSTS.map(i => [i.s, i]));
const TAGGED = new Set(EV.map(e => e.i));
const PUBLISHED = INSTS.filter(i => i.d.length || TAGGED.has(i.n));
const evFor = (inst, tag) => EV.filter(e => e.i === inst && e.t === tag);
const hasAny = (inst, tags) => EV.some(e => e.i === inst && tags.includes(e.t));
const instsWith = tags => new Set(EV.filter(e => tags.includes(e.t)).map(e => e.i));
const tagNames = d => d.tags.map(t => t.name);
const findTag = name => DIMS.flatMap(d => d.tags.map(t => ({ ...t, dim: d }))).find(t => t.name === name);
const link = (params) => "#/browse" + (Object.keys(params).length ? "?" + new URLSearchParams(params) : "");

/* ---------- router ---------- */
function route() {
  let h = location.hash.slice(1) || "/";
  if (!h.startsWith("/")) h = "/u/" + h;           // legacy index.html#slug
  const [path, qs] = h.split("?");
  const params = Object.fromEntries(new URLSearchParams(qs || ""));
  const parts = path.split("/").filter(Boolean);
  let section = parts[0] || "home";
  const main = $("#main");
  if (section === "home") main.innerHTML = home();
  else if (section === "home-v1") { main.innerHTML = homeV1(); section = "home"; }
  else if (section === "home-v2") { main.innerHTML = homeV2(); section = "home"; }
  else if (section === "browse") main.innerHTML = browse(params);
  else if (section === "u" && BY_SLUG[parts[1]]) main.innerHTML = university(BY_SLUG[parts[1]]);
  else if (section === "insights" && parts[1]) main.innerHTML = insight(parts[1]);
  else if (section === "insights") main.innerHTML = insightsList();
  else if (section === "about") main.innerHTML = about();
  else { section = "home"; main.innerHTML = home(); }
  document.querySelectorAll("[data-nav]").forEach(a => { if (a.dataset.nav !== section) a.removeAttribute("aria-current"); else a.setAttribute("aria-current", "page"); });
  wire(section, params);
  if (!route.keepScroll) window.scrollTo(0, 0);
  route.keepScroll = false;
}
window.addEventListener("hashchange", route);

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
  const latest = INSIGHTS[0];
  const stu = instsWith(["Students or community consulted"]);
  const dots = INSTS.map(i => ({ i, on: PUBLISHED.includes(i), st: stu.has(i.n) })).sort((a, b) => (b.on + b.st) - (a.on + a.st));
  return `
  <div class="col">
    <section class="hero">
      <p class="kicker"><a href="#/about">An experiment in using AI to understand AI policies and guidelines in education.</a></p>
      <h1>See how Canadian universities are approaching generative AI, in their own words.</h1>
      <p class="lede">Writing or revisiting your institution's guidance? Look up a university, or find who is already doing something you're considering, with a quote and a link to the source for every point.</p>
      <div class="search" style="margin-top:30px">
        <label for="hq" style="position:absolute;left:-9999px">Search universities and topics</label>
        <input id="hq" type="search" autocomplete="off" placeholder="Find a university, or a topic like syllabus"
          role="combobox" aria-expanded="false" aria-controls="hq-drop">
        <div id="hq-drop" class="drop" role="listbox" hidden></div>
      </div>
      <p class="small" style="margin-top:10px">Or <a href="#/browse">browse all 98 institutions</a>.</p>
    </section>
    <figure class="card dots-fig">
      <p class="label">December 2026 snapshot</p>
      <h2>${total} of 98 institutions publish guidance on generative AI. Only ${stu.size} say students helped write it.</h2>
      <div class="dots">${dots.map(d => `<a href="#/u/${d.i.s}" class="dot${d.on ? " on" : ""}${d.st ? " st" : ""}" title="${esc(d.i.n)}" aria-label="${esc(d.i.n)}"></a>`).join("")}</div>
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
    <p style="margin-top:36px;color:var(--ink-2)">Latest insight: <a href="#/insights/${latest.id}">${esc(latest.title)}</a></p>
    <p class="small" style="margin-top:12px">Compare earlier versions: <a href="#/home-v2">rows only</a> · <a href="#/home-v1">first draft</a></p>
  </div>`;
}
function homeV2() {
  const total = PUBLISHED.length;
  const latest = INSIGHTS[0];
  return `
  <div class="col">
    <section class="hero">
      <p class="kicker">December 2026 · 98 institutions, ${total} publish AI guidance · <a href="#/about">an experiment in AI reading AI policy</a></p>
      <h1>How Canadian universities are handling generative AI in teaching</h1>
      <p class="lede">Four questions, answered from what each institution publishes. No scores, no rankings.</p>
      <div class="search" style="margin-top:34px">
        <label for="hq" style="position:absolute;left:-9999px">Search universities and topics</label>
        <input id="hq" type="search" autocomplete="off" placeholder="Find a university or a topic, e.g. syllabus"
          role="combobox" aria-expanded="false" aria-controls="hq-drop">
        <div id="hq-drop" class="drop" role="listbox" hidden></div>
      </div>
    </section>
    <p class="small" style="margin-bottom:14px">Each number counts institutions, <strong style="color:var(--ink)">out of the ${total}</strong> that publish AI guidance. Click a row to read their wording.</p>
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
    <p style="margin-top:36px;color:var(--ink-2)">Latest insight: <a href="#/insights/${latest.id}">${esc(latest.title)}</a></p>
    
  </div>`;
}
function homeV1() {
  const lines = {
    students: `${count("Student-facing guidance")} write guidance for students, but only ${count("Students or community consulted")} say students or the wider community helped shape it.`,
    assessment: `${count("Disclosure of AI use")} ask students to disclose AI use. Fewer, ${count("Assessment or outcomes rethought")}, help instructors redesign assessment itself, and ${count("Detectors discouraged")} advise against AI detectors.`,
    instructors: `${count("Syllabus language")} require or offer syllabus wording, while ${count("Training or consultations")} offer instructors training or one-on-one help.`,
    structure: `${count("Named committee")} name a committee, but only ${count("Backed by formal policy")} back their guidance with a senate or board policy, and ${count("Default rule")} say what applies when a syllabus is silent.`,
  };
  const latest = INSIGHTS[0];
  return `
  <div class="col">
    <section class="hero">
      <p class="kicker">December 2026 · 98 institutions · <a href="#/about">an experiment in AI reading AI policy</a></p>
      <h1>How Canadian universities are handling generative AI in teaching</h1>
      <p class="lede">Four questions, answered from what each institution publishes. No scores, no rankings.</p>
      <div class="search" style="margin-top:34px">
        <label for="hq" class="sr-only" style="position:absolute;left:-9999px">Search universities and topics</label>
        <input id="hq" type="search" autocomplete="off" placeholder="Find a university or a topic, e.g. syllabus"
          role="combobox" aria-expanded="false" aria-controls="hq-drop">
        <div id="hq-drop" class="drop" role="listbox" hidden></div>
      </div>
    </section>
    ${CORE.map(d => {
      const n = instsWith(tagNames(d)).size;
      return `<section class="q">
        <p class="label">${esc(d.label)}</p>
        <h2>${esc(d.q)}</h2>
        <p>${esc(lines[d.id])}</p>
        <div class="bar" role="img" aria-label="${n} of 98 institutions"><span style="width:${(n / 98 * 100).toFixed(1)}%"></span></div>
        <div class="q__foot"><span>${n} of 98 show evidence</span><a href="${link({ dim: d.id })}">See who, in their own words</a></div>
      </section>`;
    }).join("")}
    <p style="margin-top:36px;color:var(--ink-2)">Latest insight: <a href="#/insights/${latest.id}">${esc(latest.title)}</a></p>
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
      (r.us.length ? `<div class="drop__h">Universities</div>` + r.us.map(i => `<a role="option" href="#/u/${i.s}">${esc(i.n)}<span>${esc(i.p)}</span></a>`).join("") : "") +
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
      location.hash = active >= 0 ? opts[active].getAttribute("href") : link({ q: input.value.trim() });
    } else if (e.key === "Escape") { drop.hidden = true; }
  });
  document.addEventListener("click", e => { if (!drop.contains(e.target) && e.target !== input) drop.hidden = true; });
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
      ${shown.map(e => `<div class="ev"><a class="ev__who" href="#/u/${BY_NAME[e.i].s}">${esc(e.i)}</a><p class="quote">“${esc(e.q)}”</p><a class="small" href="${esc(e.u)}" target="_blank" rel="noopener">Source page ↗</a></div>`).join("")}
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
      <p class="list-note">${dim ? `${list.length} institutions with evidence for this question. Pick a tag above to read their wording.` : q ? `${list.length} institution${list.length === 1 ? "" : "s"} match “${esc(q)}”.` : "All 98, A to Z. A filled dot means evidence was found for that question."}</p>
      ${shown.map(i => `<div class="row"><span><a href="#/u/${i.s}">${esc(i.n)}</a><span class="prov">${esc(i.p)}</span></span><span class="marks">${
        TAGGED.has(i.n) ? CORE.map(d => `<span class="${hasAny(i.n, tagNames(d)) ? "y" : "n"}">${esc(d.label)}</span>`).join("") : `<span class="none">No published guidance found</span>`}</span></div>`).join("")}
      ${list.length > shown.length ? `<div class="row"><button class="textbtn" data-all>Show all ${list.length}</button></div>` : ""}
      ${quoteHits.length ? `<h2 style="font-size:26px;margin-top:40px">Quotes mentioning “${esc(q)}”</h2>
        ${quoteHits.slice(0, 6).map(e => `<div class="ev"><span class="small">${esc(e.t)}</span><a class="ev__who" href="#/u/${BY_NAME[e.i].s}">${esc(e.i)}</a><p class="quote">“${esc(e.q)}”</p></div>`).join("")}
        ${quoteHits.length > 6 ? `<p class="small">and ${quoteHits.length - 6} more</p>` : ""}` : ""}`;
  }
  return `<div class="col col--wide">
    <div class="page-h">
      <h1>Browse all</h1>
      <p style="color:var(--ink-2)">98 institutions. Search, or pick a question to narrow things down.</p>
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
function university(i) {
  const tagged = TAGGED.has(i.n);
  const issuers = {};
  i.d.forEach(d => { issuers[d.by] = (issuers[d.by] || 0) + 1; });
  const lead = Object.entries(issuers).sort((a, b) => b[1] - a[1])[0];
  const qs = CORE.map(d => {
    const found = d.tags.filter(t => evFor(i.n, t.name).length).sort((a, b) => count(a.name) - count(b.name));
    const missing = d.tags.filter(t => !found.includes(t));
    if (!found.length) return `<section class="u-q"><h2>${esc(d.q)}</h2><p class="nf">Not found in what ${esc(i.n)} publishes.</p></section>`;
    const first = evFor(i.n, found[0].name).sort((a, b) => a.q.length - b.q.length)[0];
    const also = found.slice(1).map(t => `<a href="${link({ dim: d.id, tag: t.name })}">${esc(t.name)}</a>`).join(", ");
    return `<section class="u-q"><h2>${esc(d.q)}</h2>
      <p class="small"><a href="${link({ dim: d.id, tag: found[0].name })}">${esc(found[0].name)}</a></p>
      <p class="quote">“${esc(first.q)}”</p>
      <p class="small"><a href="${esc(first.u)}" target="_blank" rel="noopener">Source ↗</a>${also ? ` · Also found: ${also}` : ""}${missing.length ? ` · Not found: ${missing.map(t => esc(t.name)).join(", ")}` : ""}</p>
    </section>`;
  }).join("");
  const extras = DIMS[4].tags.filter(t => evFor(i.n, t.name).length);
  return `<div class="col">
    <div class="u-h">
      <a href="#/browse" class="small">← Browse all</a>
      <h1>${esc(i.n)}</h1>
      <p class="small">${esc(i.c || i.prov)} · ${esc(i.lang)} · ${i.d.length} document${i.d.length === 1 ? "" : "s"} · checked 3 Dec 2026</p>
      ${lead ? `<p class="lede" style="margin:22px 0 26px;font-size:19px">Most of what ${esc(i.n)} publishes comes from ${esc(ISSUER[lead[0]] || "its " + lead[0].toLowerCase())}${Object.keys(issuers).length > 1 ? `, with ${Object.keys(issuers).length - 1} other source${Object.keys(issuers).length > 2 ? "s" : ""}` : ""}.</p>` : ""}
    </div>
    ${tagged ? qs : `<section class="u-q"><p class="lede" style="font-size:19px">No published generative-AI guidance was found for ${esc(i.n)}. If that's wrong, <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">tell me</a>.</p></section>`}
    ${extras.length ? `<p class="small" style="padding:18px 0;border-top:1px solid var(--line)">Also mentions: ${extras.map(t => `<a href="${link({ dim: "more", tag: t.name })}">${esc(t.name)}</a>`).join(", ")}</p>` : ""}
    ${i.d.length ? `<section class="docsec"><h2>Documents <span class="small">${i.d.length}</span></h2><div class="doccards">${
      i.d.map(d => `<a class="doccard" href="${esc(d.u)}" target="_blank" rel="noopener">
        <span class="doccard__k">${esc(d.k)}</span>
        <span class="doccard__t">${esc(d.t)}</span>
        <span class="doccard__m">${esc(d.by.replace(" / Unattributed", ""))}${d.a ? ` · for ${esc(d.a.toLowerCase().split("; ").join(" and "))}` : ""}${d.l && d.l !== "English" ? ` · ${esc(d.l)}` : ""}</span>
        <span class="doccard__go" aria-hidden="true">↗</span></a>`).join("")}</div></section>` : ""}
    <p class="small" style="margin-top:36px">Read and tagged by AI, spot-checked by Charlie. <a href="#/about">How this is made</a> · <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">Suggest a correction</a></p>
  </div>`;
}

/* ---------- insights ---------- */
function insightsList() {
  return `<div class="col"><div class="page-h"><h1>Insights</h1><p style="color:var(--ink-2)">Short reads on where Canadian universities agree, and where they contradict each other.</p></div>
    ${INSIGHTS.map(x => `<div class="ins"><a href="#/insights/${x.id}">${esc(x.title)}</a><p>${esc(x.sum)}</p></div>`).join("")}</div>`;
}
function md(src) {
  const inline = s => esc(s)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  const out = []; let list = null, para = [];
  const flushP = () => { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } };
  const flushL = () => { if (list) { out.push(`<${list.t}>${list.items.map(x => `<li>${inline(x)}</li>`).join("")}</${list.t}>`); list = null; } };
  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trim();
    let m;
    if (!line) { flushP(); flushL(); continue; }
    if ((m = line.match(/^#{1,6}\s+(.*)/))) { flushP(); flushL(); out.push(`<h2>${inline(m[1].replace(/^\p{Extended_Pictographic}️?\s*/u, ""))}</h2>`); continue; }
    if (line.startsWith(">")) { flushP(); flushL(); out.push(`<blockquote><p>${inline(line.replace(/^>\s?/, ""))}</p></blockquote>`); continue; }
    if ((m = line.match(/^[-*]\s+(.*)/))) { flushP(); if (!list || list.t !== "ul") { flushL(); list = { t: "ul", items: [] }; } list.items.push(m[1]); continue; }
    if ((m = line.match(/^\d+\.\s+(.*)/))) { flushP(); if (!list || list.t !== "ol") { flushL(); list = { t: "ol", items: [] }; } list.items.push(m[1]); continue; }
    flushL(); para.push(line);
  }
  flushP(); flushL();
  return out.join("\n");
}
function insight(id) {
  const x = INSIGHTS.find(v => v.id === id);
  if (!x) return insightsList();
  return `<div class="col"><div class="page-h" style="padding-bottom:12px"><a href="#/insights" class="small">← Insights</a>
    <h1 style="font-size:clamp(32px,4.2vw,42px);margin-top:12px">${esc(x.title)}</h1><p class="lede" style="font-size:19px;margin-top:6px">${esc(x.sum)}</p></div>
    <article class="prose">${md(x.body)}</article></div>`;
}

/* ---------- about ---------- */
function about() {
  return `<div class="col"><div class="page-h"><h1>About</h1>
    <p class="lede">A plain record of what Canadian universities publish about generative AI in teaching, so that teaching and learning centres can see what peers are doing and stop reinventing documents that already exist three provinces over.</p></div>
    <section class="sec"><h2>How this is made</h2>
      <p>This is an experiment in using AI to understand AI policies and guidelines in education. I run it on my own. Claude (Anthropic) finds the pages, reads them, tags them and pulls out the quotes. I set the questions and decide what counts, and I spot-check the results, but I don't review every tag. Expect mistakes. That's why every Yes carries a quote and a link, so you can check it yourself in one click, and <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">tell me</a> when it's wrong.</p>
      <p>The site is organized around four questions that teaching and learning centres ask most. A tag shows <strong>Yes</strong> only when an institution's own public page says so. Otherwise it shows <strong>Not found</strong>, which means it wasn't found on the pages that were read, not that the institution doesn't do it. Nothing is scored or ranked.</p>
      <details><summary>The 16 tags and what counts as Yes</summary>${DIMS.map(d => `<p style="margin:14px 0 0;font-weight:600">${esc(d.label)}</p><p class="small" style="margin:0 0 4px">${esc(d.q)}</p>${d.tags.map(t => `<p style="font-size:15px">${esc(t.name)}: yes when a page ${esc(t.def)}.</p>`).join("")}`).join("")}</details>
      <details><summary>Frameworks the tags draw on</summary><p style="font-size:15px;margin-top:8px">Québec's 2025 ministry guide; B.C.'s draft model principles (2025); HEQCO's recommendations for Ontario universities (2025); Ho et al. (2026) on Canadian polytechnics and U15 universities; the Russell Group principles (2023); TEQSA (2024); the AI Assessment Scale (Perkins, Roe and Furze, 2024); Suchikova and Omelchuk (2026); Li et al. (2026); Chan (2023).</p></details>
    </section>
    <section class="sec"><h2>How it stays current</h2><p>Every month, an automated scan checks every link and looks for new pages at all 98 institutions, including the ones with nothing published. Those gaps are part of the picture. The data is open on <a href="https://github.com/charlesgedeon/can-uni-ai/tree/main/data" target="_blank" rel="noopener">GitHub</a>.</p></section>
    <section class="sec"><h2>Help keep it accurate</h2><p>A missing document, a dead link, a tag you'd read differently: all of it helps. <a href="https://charliegedeon.com/contact/" target="_blank" rel="noopener">Send it to me</a> and I'll fold it in.</p></section>
    <section class="sec" style="border-bottom:1px solid var(--line)"><h2>Who's behind it</h2>
      <p>I'm Charlie Gedeon, a university instructor and instructional and UX designer. I build tools that help people learn together. I made this because I kept being asked "what is everyone else doing?" and kept not having a good answer.</p>
      <p style="font-size:15px"><a href="https://charliegedeon.com" target="_blank" rel="noopener">My work</a> · <a href="https://www.youtube.com/watch?v=m8WomdCLBqE" target="_blank" rel="noopener">TEDx talk</a> · <a href="https://www.linkedin.com/in/charlesgedeon/" target="_blank" rel="noopener">LinkedIn</a> · <a href="https://charliegedeon.com/newsletter/" target="_blank" rel="noopener">Newsletter</a></p>
    </section></div>`;
}

/* ---------- events ---------- */
function wire(section, p) {
  if (section === "home") wireSearch($("#hq"), $("#hq-drop"));
  if (section !== "browse") return;
  const go = next => { route.keepScroll = true; const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v)); location.hash = link(clean); };
  document.querySelectorAll("[data-dim]").forEach(b => b.onclick = () => go({ dim: p.dim === b.dataset.dim ? "" : b.dataset.dim, help: p.help }));
  document.querySelectorAll("[data-tag]").forEach(b => b.onclick = () => go({ dim: p.dim, tag: b.dataset.tag, help: p.help }));
  const all = $("[data-all]"); if (all) all.onclick = () => go({ ...p, all: "1" });
  $("[data-help]").onclick = () => go({ ...p, help: p.help === "1" ? "" : "1" });
  const bq = $("#bq"); let t;
  bq.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { go({ q: bq.value.trim() }); setTimeout(() => { const el = $("#bq"); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 0); }, 250); });
}

route();
