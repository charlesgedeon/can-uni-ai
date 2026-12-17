#!/usr/bin/env node
/* ------------------------------------------------------------------
   discover-units.js — find AI policies published by faculties, schools
   and departments, not just the central offices

     node tools/discover-units.js                    # all institutions
     node tools/discover-units.js --only "Acadia"    # one (substring match)
     node tools/discover-units.js --only "Acadia|McGill"   # several
     node tools/discover-units.js --limit 10         # first 10
     node tools/discover-units.js --focus business   # business schools only
     node tools/discover-units.js --no-fetch         # list units and URLs, don't read candidate pages

   discover.js starts from each institution's homepage and central
   subdomains, so it mostly finds the teaching centre, the library and the
   provost. This pass goes looking for the units first:

     1. Find the institution's list of faculties and departments: its
        homepage, the usual directory pages (/faculties, /academics,
        /departments, /facultes…) and the links from them.
     2. Read link text to recognise units: "Faculty of Arts", "School of
        Nursing", "Faculté de droit" are faculties or schools; "Department
        of History", "Law and Society Program", "Département de chimie" are
        departments or programs. Each faculty's homepage is opened to find
        its departments, so a department knows which faculty it is in.
     3. Inside each unit's part of the site (its own subdomain, or its path
        on the main site) look for AI pages: the main sitemap URLs under the
        unit's path, the unit's own sitemap if it has its own host, and links
        on the unit's homepage and its student / policy / resources pages.
     4. Read the best few per unit and keep pages that discuss AI and use
        the words of a rule or guideline (policy, permitted, syllabus,
        academic integrity, lignes directrices…).

   Plain HTTP only. Every request checks robots.txt first, identifies the
   scanner (lib.js UA), and waits between requests to the same host.
   Nothing here edits data/*.csv. tools/judge_units.py (optional, LLM)
   reads the candidates and suggests Level, unit names and whether each one
   is really AI guidance; a person makes the final call.

   Writes:
     discovery/units/<slug>.json      units found, candidates with page text
     discovery/units.csv              one row per unit found (a by-product worth keeping)
     discovery/unit-candidates.csv    one row per candidate page, no text
     discovery/units.md               per-institution summary, and recall
                                      against faculty and department rows
                                      already in data/resources.csv
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const OUT = path.join(L.ROOT, "discovery");
const { AI_TERM, EXCLUDE } = L;

// Budgets per institution. A full run is roughly 100 institutions × MAX_REQUESTS at most.
const MAX_DIR_PAGES = 12, MAX_FACULTIES = 30, MAX_DEPTS = 100, MAX_UNIT_PAGES = 3,
      MAX_FETCH_PER_UNIT = 5, MAX_FETCH = 80, MAX_SITEMAPS = 60, MAX_REQUESTS = 450,
      HOST_GAP_MS = 1500, EXCERPT = 6000;

/* Directory pages: where institutions list their faculties and departments. */
const DIR_PATHS = ["/faculties", "/faculties-and-schools", "/academics", "/academics/faculties", "/academics/faculties-schools",
  "/academics/departments", "/departments", "/academic-units", "/schools", "/en/faculties", "/en/academics",
  "/facultes", "/fr/facultes", "/facultes-et-ecoles", "/etudes/facultes", "/departements"];
const DIR_LINK = /facult(y|ies)\b.*|schools?\b|departments?\b|academic (units|divisions)|academics\b|programs? (of study|a-z)|facult[eé]s|[eé]coles|d[eé]partements|unit[eé]s acad[eé]miques/i;

/* Unit names, as they appear in link text. */
const FACULTY_START = /^(the )?(faculty|school|college) of\b|^(faculté|faculte|école|ecole) (de|des|d['’]|du)\b/i;
const FACULTY = /^[A-Z][\w'’.&-]*( [A-Z][\w'’.&-]*){0,4} (school|faculty|college) of [A-Z]|^[A-Z][\w'’.&-]*( [A-Z][\w'’.&-]*){0,3} (business|law|medical|management) school$/;
const DEPT = /^(the )?(department|dept\.?|division|d[eé]partement) (of|de|des|d['’]|du|in|en)\b|^[A-Z][\w'’,.&-]*( [\w'’,.&-]+){0,5} department$/i;
// "X Program" is only a unit when a faculty lists it (Acadia's "Law and Society Program"); elsewhere it is
// as likely to be a "Grocery Shuttle Program".
const PROGRAM = /^(the )?(program|programme) (of|in|en|de|d['’])\b|^[A-Z][\w'’,.&-]*( [\w'’,.&-]+){0,5} (program|programme)$/i;
const NOT_UNIT = /high school|school board|summer school|school year|continuing|extended (learning|education)|faculty (and|&) staff|faculty (resources|members|directory|positions|association|development|handbook|affairs|relations|careers|council|of record)|for faculty|staff|alumni|news|events|give|donat|apply|admission|careers|minutes|committee|(co-?op|exchange|shuttle|waiver|employment|award|scholarship|mentorship|ambassador|bursary|internship|wellness) program|program(s|mes)? (finder|search|list|a-z)|all programs|graduate programs?$|undergraduate programs?$|^programs?$|^departments?$|^schools?$|^faculties$|^programmes?$|^facultés$|^départements$|\((ba|bsc|bba|ma|msc|med|bed|phd|bm|bcd|mcd|basc|bscn|bkin|mak)\b/i;
/* Central offices that faculty pages link to, which are not departments. */
const CENTRAL_SEG = /^(ctl|tlc|cte|it|its|ist|research|research-innovation|recherche|recherche-innovation|notre-universite|our-university|about|about-us|a-propos|students?|etudiants?|current-students|future-students|library|biblio|bibliotheque|registrar|registraire|admissions?|news|nouvelles|events|evenements|alumni|careers|carrieres|hr|human-resources|ressources-humaines|finance|services|student-services|campus|international|provost|president|secretariat|governance|gouvernance|policies|politiques|graduate-studies|grad|en|fr|give|giving|donate|contact|jobs|emplois|media|communications|academics?|academique|programs?|programmes?|study|etudes|discover|decouvrir|explore|futurefunder)$/i;
const CENTRAL_HOST = /^(www\d*|teaching|learning|ctl|tlc|cte|taylorinstitute|library|lib|biblio|research|grad|graduate|it|its|news|events|apply|give|alumni|careers|my|portal|login|sso|mail|webmail|calendar|maps?|shop|store|milieux|students?|studentservices|registrar|futurefunder|giving|foundation)\./i;
/* On a faculty's homepage, a short title-case link to its own top-level folder or
   subdomain is usually a department ("English, Drama & Creative Writing" → /english/). */
const GENERIC = /^(home|about|about us|contact|contact us|news|events|apply|programs?|students?|current students|future students|research|people|faculty|staff|directory|give|giving|alumni|careers|jobs|calendar|library|search|menu|login|log in|sign in|maps?|visit|resources|undergraduate|graduate|admissions|explore|learn more|read more|more|welcome|overview|français|english|accessibility|privacy|copyright|sitemap|emergency)$/i;
const GRAD_SCHOOL = /graduate (and postdoctoral )?studies|grad(uate)? school|[eé]tudes sup[eé]rieures|postdoctoral/i;

/* Links worth following inside a unit's site to reach its policies. */
const UNIT_FOLLOW = /student|undergrad|graduate|current|resources|polic|guideline|regulation|integrity|syllab|course-outline|teaching|instructor|academic|handbook|forms|faq|[eé]tudiant|ressources|politique|r[eè]glement|int[eé]grit|enseign|(^|[^a-z])(ai|ia|genai)([^a-z]|$)|artificial|artificielle|generative/i;
/* Words of a rule or guideline: a page needs at least one to be kept. */
const POLICY_WORDS = /\bpolic(y|ies)\b|guideline|permitted|not permitted|prohibit|allowed|syllab|course outline|academic (integrity|misconduct|offen[cs]e)|plagiari|instructor'?s? (permission|discretion)|acknowledg|disclos|cite|use of (generative )?(ai|artificial)|politique|lignes directrices|autoris|interdit|plan de cours|int[eé]grit[eé]|plagiat/i;

/* --focus business: only scan business schools (and their departments). Any other
   value is used as a pattern on unit names and paths, e.g. --focus "nursing|health". */
const FOCI = {
  business: /business|management|commerce|gestion|affaires|\bhec\b|rotman|ivey|sauder|haskayne|schulich|desautels|smith school|telfer|john molson|jmsb|edwards|asper|sobey|odette|lazaridis|degroote|beedie|gustavson|goodman|ted rogers|gordon s\. lang|dhillon|levene|sprott|shannon school|faculty of administration|sciences de l'administration/i,
};
const FOCUS_ARG = L.arg("focus", "");
const FOCUS = FOCUS_ARG ? FOCI[FOCUS_ARG.toLowerCase()] || new RegExp(FOCUS_ARG, "i") : null;

/* For choosing which candidate URLs to read first. */
const POLICY_PATH = /polic|guideline|integrity|syllab|course-outline|usage|use-of|acceptable|regulation|rules|statement|student-resources|faq|politique|lignes|directive|int[eé]grit|plan-de-cours|utilisation/i;
const RESEARCHY = /research|recherche|lab\b|labs|hub|institute|institut|centre-|center-|spotlight|project|projet|curriculum|cursus|courses?\b|master|maitrise|certificate|degree|perspectives|topics|intensive/i;
const clean = s => L.decode(String(s || "")).replace(/\s+/g, " ").replace(/^[\s»›>|•-]+|[\s»›>|•-]+$/g, "").trim();
const pathOf = u => { try { const x = new URL(u); return decodeURIComponent(x.pathname); } catch { return ""; } };

/* A unit's part of the site: host + path, e.g. "arts.ubc.ca/" or
   "uottawa.ca/faculty-medicine/". A page belongs to the unit with the
   longest prefix that its own address starts with. */
function unitPrefix(url) {
  const u = new URL(url);
  let p = u.pathname.replace(/\/(index|default)\.(html?|php|aspx?)$/i, "/").replace(/\.(html?|php|aspx?)$/i, "")
    .replace(/\/(about|about-us|home|welcome|overview|accueil|a-propos)\/?$/i, "/");
  if (!p.endsWith("/")) p += "/";
  return (u.hostname.replace(/^www\./, "") + p).toLowerCase();
}
const keyOf = url => { try { const u = new URL(url); return (u.hostname.replace(/^www\./, "") + u.pathname).toLowerCase(); } catch { return ""; } };

function unitKind(text, url) {
  const t = clean(text);
  if (!t || t.length > 90 || t.length < 6 || NOT_UNIT.test(t)) return null;
  if (EXCLUDE.test(pathOf(url))) return null;
  if (DEPT.test(t)) return "Department or Program";
  if (FACULTY_START.test(t) || FACULTY.test(t)) return "Faculty or School";
  if (PROGRAM.test(t)) return "Program";
  return null;
}

/* A polite fetcher for one institution: robots.txt, per-host gap, request budget. */
function fetcher() {
  const last = new Map();
  let used = 0;
  const go = async (url, opts = {}) => {
    if (used >= MAX_REQUESTS) return { status: 0, error: "BUDGET", text: "", html: "", finalUrl: url };
    let host; try { host = new URL(url).hostname; } catch { return { status: 0, error: "BAD_URL", text: "", html: "", finalUrl: url }; }
    if (!(await L.robotsAllows(url))) return { status: 0, error: "ROBOTS", text: "", html: "", finalUrl: url };
    const wait = (last.get(host) || 0) + HOST_GAP_MS - Date.now();
    last.set(host, Math.max(Date.now(), (last.get(host) || 0) + HOST_GAP_MS));
    if (wait > 0) await L.sleep(wait);
    used++;
    return opts.raw ? L.get(url, { timeout: opts.timeout || 20000 }) : L.fetchPage(url, { timeout: opts.timeout || 20000 });
  };
  go.used = () => used;
  return go;
}

async function sitemapUrls(fetch, starts) {
  const seen = new Set(), urls = new Set(), queue = [...starts];
  while (queue.length && seen.size < MAX_SITEMAPS) {
    const sm = queue.shift();
    if (seen.has(sm)) continue;
    seen.add(sm);
    const r = await fetch(sm, { raw: true, timeout: 30000 });
    if (!r.ok) continue;
    const xml = L.maybeGunzip(r.buf).toString("utf8");
    if (!/<(urlset|sitemapindex)/i.test(xml)) continue;
    const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map(m => L.decode(m[1]));
    if (/<sitemapindex/i.test(xml)) queue.push(...locs.filter(l => !/image|video|product|attachment|media|news|event/i.test(l)));
    else for (const l of locs) if (AI_TERM.test(pathOf(l)) && !EXCLUDE.test(pathOf(l))) urls.add(l);
  }
  return [...urls];
}
const sitemapStarts = (robots, origin) => {
  const s = [...(robots || "").matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]);
  return s.length ? s : [origin + "/sitemap.xml", origin + "/sitemap_index.xml"];
};

async function scan(inst) {
  const fetch = fetcher();
  const base = new URL(inst["Base URL"]);
  const root = L.rootDomain(base.hostname);
  const inRoot = u => { try { return L.rootDomain(new URL(u).hostname) === root; } catch { return false; } };
  const mainHosts = new Set([base.hostname.replace(/^www\./, "")]);

  // 1. homepage and directory pages
  const home = await fetch(base.href);
  if (home.finalUrl) { try { mainHosts.add(new URL(home.finalUrl).hostname.replace(/^www\./, "")); } catch {} }
  const origin = home.finalUrl ? new URL(home.finalUrl).origin : base.origin;
  const dirQueue = DIR_PATHS.map(p => origin + p);
  if (home.html) for (const l of L.links(home.html, home.finalUrl))
    if (inRoot(l.url) && DIR_LINK.test(clean(l.text)) && clean(l.text).length < 60) dirQueue.unshift(l.url);
  const pages = home.html ? [{ url: home.finalUrl, html: home.html, parent: null }] : [];
  const seenDir = new Set();
  for (const u of dirQueue.slice(0, 40)) {
    if (pages.length > MAX_DIR_PAGES) break;
    const k = keyOf(u);
    if (seenDir.has(k)) continue;
    seenDir.add(k);
    const p = await fetch(u);
    if (p.status !== 200 || !p.html || seenDir.has(keyOf(p.finalUrl)) && keyOf(p.finalUrl) !== k) continue;
    seenDir.add(keyOf(p.finalUrl));
    pages.push({ url: p.finalUrl, html: p.html, parent: null });
  }

  // 2. units from link text
  const units = new Map(); // prefix -> unit
  const looksLikeDept = (l, parent) => {
    const t = clean(l.text);
    if (t.length < 4 || t.length > 60 || GENERIC.test(t) || NOT_UNIT.test(t) || !/^[A-ZÉÈ]/.test(t) || /\d/.test(t)) return false;
    let u; try { u = new URL(l.url); } catch { return false; }
    if (EXCLUDE.test(u.pathname) || /\.(pdf|php|aspx?)$/i.test(u.pathname)) return false;
    const segs = u.pathname.split("/").filter(Boolean).filter(x => !/^(index|default)\.html?$/i.test(x));
    const host = u.hostname.replace(/^www\./, "");
    const phost = parent.prefix.slice(0, parent.prefix.indexOf("/"));
    const pseg = parent.prefix.slice(phost.length + 1).split("/").filter(Boolean);
    // /arts/english/ under /arts/, or arts.example.ca/english/ under arts.example.ca
    const under = segs.length === pseg.length + 1 && pseg.every((x, k) => segs[k] === x);
    if (host === phost && !mainHosts.has(host)) return under;
    // english.example.ca, linked from the faculty
    if (!mainHosts.has(host)) return segs.length === 0 && !CENTRAL_HOST.test(u.hostname);
    if (segs.length && CENTRAL_SEG.test(segs[0].replace(/\.(html?|php|aspx?)$/i, ""))) return false;
    // /english/ next to /arts/
    return segs.length === 1 || (host === phost && under);
  };
  const addUnit = (l, parent) => {
    if (!inRoot(l.url)) return;
    let level = unitKind(l.text, l.url);
    if (level === "Program") level = parent ? "Department or Program" : null;
    // A faculty's own links to its departments often don't say "Department".
    if (!level && parent && looksLikeDept(l, parent)) level = "Department or Program";
    if (!level) return;
    const name = clean(l.text).replace(/^(visit|go to|explore) (the )?/i, "");
    let prefix; try { prefix = unitPrefix(l.url); } catch { return; }
    if (mainHosts.has(prefix.replace(/\/$/, ""))) return; // the institution's own homepage
    if (units.has(prefix)) return;
    const grad = GRAD_SCHOOL.test(name);
    units.set(prefix, { prefix, url: l.url, name, level: grad ? "Institution" : level,
      faculty: level === "Department or Program" && parent ? parent.name : "", graduateSchool: grad, foundOn: parent ? parent.url : "" });
  };
  for (const p of pages) for (const l of L.links(p.html, p.url)) addUnit(l, null);

  // With a focus, also recognise focus units by their address (business.example.ca,
  // /commerce/) and try the usual addresses, since many sites list faculties only
  // in menus built by JavaScript.
  if (FOCUS) {
    const seen = new Set();
    const tryUnit = async (url, text) => {
      const k = keyOf(url); if (seen.has(k)) return; seen.add(k);
      let pre; try { pre = unitPrefix(url); } catch { return; }
      if ([...units.values()].some(u => u.prefix === pre && u.level === "Faculty or School")) return;
      const p = await fetch(url);
      if (p.status !== 200 || !p.html || !inRoot(p.finalUrl)) return;
      const name = clean(text) && FOCUS.test(clean(text)) ? clean(text) : clean((p.title || "").split(/\s[|–—-]\s/)[0]);
      if (!FOCUS.test(name + " " + pathOf(p.finalUrl) + " " + new URL(p.finalUrl).hostname)) return;
      const fpre = unitPrefix(p.finalUrl);
      if (mainHosts.has(fpre.replace(/\/$/, "")) || units.has(fpre)) return;
      units.set(fpre, { prefix: fpre, url: p.finalUrl, name: name || fpre, level: "Faculty or School", faculty: "", graduateSchool: false, foundOn: "address", home: p });
    };
    for (const p of pages) for (const l of L.links(p.html, p.url)) {
      let u; try { u = new URL(l.url); } catch { continue; }
      const first = u.pathname.split("/").filter(Boolean)[0] || "";
      const sub = u.hostname.split(".")[0];
      if (inRoot(l.url) && (FOCUS.test(sub) && u.pathname.length <= 1 || FOCUS.test(first) && u.pathname.split("/").filter(Boolean).length <= 2))
        await tryUnit(l.url, l.text);
    }
    if (FOCUS_ARG.toLowerCase() === "business") {
      for (const sub of ["business", "commerce", "management", "gestion"]) await tryUnit(`https://${sub}.${root}/`, "");
      for (const pth of ["/business", "/commerce", "/management", "/school-of-business", "/faculty-of-business", "/business-school", "/gestion", "/en/business"])
        await tryUnit(origin + pth, "");
    }
  }

  // Faculties' homepages, for their departments.
  const inFocus = u => !FOCUS || FOCUS.test(u.name) || FOCUS.test(pathOf(u.url)) || FOCUS.test(u.prefix.split("/")[0].split(".")[0]);
  const faculties = [...units.values()].filter(u => u.level === "Faculty or School" && inFocus(u)).slice(0, MAX_FACULTIES);
  for (const f of faculties) {
    const p = await fetch(f.url);
    if (p.status !== 200 || !p.html) continue;
    f.home = p;
    for (const l of L.links(p.html, p.finalUrl)) addUnit(l, f);
  }
  const depts = [...units.values()].filter(u => u.level === "Department or Program");
  const focusDepts = FOCUS ? depts.filter(d => inFocus(d) || faculties.some(f => f.name === d.faculty)) : depts;
  const kept = [...faculties, ...(FOCUS ? [] : [...units.values()].filter(u => u.graduateSchool)), ...focusDepts.slice(0, MAX_DEPTS)];
  // A department listed under a faculty's path belongs to it even if it was found on a central page.
  for (const d of depts) if (!d.faculty) {
    const f = faculties.filter(f => d.prefix.startsWith(f.prefix) && d.prefix !== f.prefix).sort((a, b) => b.prefix.length - a.prefix.length)[0];
    if (f) d.faculty = f.name;
  }

  // 3. AI pages inside each unit's part of the site
  const cands = new Map(); // key -> candidate
  const unitOf = url => {
    let pre; try { pre = unitPrefix(url); } catch { return null; }
    return kept.filter(u => pre.startsWith(u.prefix)).sort((a, b) => b.prefix.length - a.prefix.length)[0] || null;
  };
  const addCand = (url, how, text = "") => {
    if (!inRoot(url) || EXCLUDE.test(pathOf(url))) return;
    if (!AI_TERM.test(pathOf(url) + " " + clean(text))) return;
    const u = unitOf(url);
    if (!u) return;
    const k = keyOf(url);
    if (!cands.has(k)) cands.set(k, { url, unit: u, how, anchor: clean(text).slice(0, 120) });
  };

  // Main-site sitemap, filtered to AI URLs, then assigned to units by path.
  const robots = await fetch(origin + "/robots.txt", { raw: true, timeout: 10000 });
  const robotsText = robots.ok ? robots.buf.toString("utf8") : "";
  for (const u of await sitemapUrls(fetch, sitemapStarts(/<html/i.test(robotsText.slice(0, 500)) ? "" : robotsText, origin))) addCand(u, "sitemap");
  // Units on their own host: their sitemap too.
  for (const h of [...new Set(kept.filter(u => /^[^/]+\/$/.test(u.prefix)).map(u => u.prefix.slice(0, -1)).filter(h => !mainHosts.has(h)))].slice(0, 25)) {
    const r = await fetch(`https://${h}/robots.txt`, { raw: true, timeout: 10000 });
    const t = r.ok ? r.buf.toString("utf8") : "";
    for (const u of await sitemapUrls(fetch, sitemapStarts(/<html/i.test(t.slice(0, 500)) ? "" : t, `https://${h}`))) addCand(u, "sitemap");
  }
  // Links on each unit's homepage and a few of its student / policy pages.
  for (const u of kept) {
    const homeP = u.home || await fetch(u.url);
    if (homeP.status !== 200 || !homeP.html) continue;
    const next = [];
    for (const l of L.links(homeP.html, homeP.finalUrl)) {
      addCand(l.url, "unit page", l.text);
      if (unitOf(l.url) === u && !EXCLUDE.test(l.url) && !/\.pdf$/i.test(l.url) && (UNIT_FOLLOW.test(pathOf(l.url)) || UNIT_FOLLOW.test(clean(l.text))))
        next.push(l.url);
    }
    for (const n of [...new Set(next)].sort((a, b) => (AI_TERM.test(b) ? 1 : 0) - (AI_TERM.test(a) ? 1 : 0)).slice(0, u.level === "Faculty or School" ? MAX_UNIT_PAGES : 1)) {
      const p = await fetch(n);
      if (p.html) for (const l of L.links(p.html, p.finalUrl)) addCand(l.url, "unit page", l.text);
    }
  }

  // 4. read the best few per unit
  const perUnit = new Map();
  const score = c => { const p = pathOf(c.url) + " " + c.anchor;
    return (AI_TERM.test(p) ? 2 : 0) + (POLICY_PATH.test(p) ? 3 : 0) - (RESEARCHY.test(p) ? 3 : 0); };
  let list = [...cands.values()].sort((a, b) => score(b) - score(a) || pathOf(a.url).length - pathOf(b.url).length)
    .filter(c => { const n = perUnit.get(c.unit) || 0; perUnit.set(c.unit, n + 1); return n < MAX_FETCH_PER_UNIT; })
    .slice(0, MAX_FETCH);
  if (!L.arg("no-fetch", false)) {
    const read = [];
    for (const c of list) {
      const p = await fetch(c.url);
      const aiMentions = (p.text.match(new RegExp(AI_TERM.source, "gi")) || []).length;
      const policyWords = (p.text.match(new RegExp(POLICY_WORDS.source, "gi")) || []).length;
      read.push({ ...c, status: p.status || p.error, finalUrl: p.finalUrl, kind: p.kind, title: p.title,
        textLength: p.text.length, aiMentions, policyWords, text: p.text.slice(0, EXCERPT) });
    }
    // A page with a policy-like address needs one rule word; anything else needs three.
    list = read.filter(c => c.status === 200 && c.aiMentions >= 3 && c.policyWords >= (POLICY_PATH.test(pathOf(c.url)) ? 1 : 3)
      && !(RESEARCHY.test(pathOf(c.url)) && !POLICY_PATH.test(pathOf(c.url)) && c.policyWords < 6)
      && (c.textLength >= 300 || c.kind === "pdf"));
  }
  const unitRow = u => ({ level: u.level, faculty: u.level === "Faculty or School" ? u.name : u.faculty,
    department: u.level === "Department or Program" ? u.name : "", name: u.name, url: u.url, prefix: u.prefix });
  return { institution: inst.Institution, province: inst.Province, base: base.href, requests: fetch.used(),
    directoryPages: pages.map(p => p.url), units: [...units.values()].map(unitRow), scannedUnits: kept.length,
    aiUrlsInUnits: cands.size,
    candidates: list.map(c => ({ ...c, unit: unitRow(c.unit) })) };
}

(async () => {
  let insts = L.readCsv("data/institutions.csv").filter(i => i["Base URL"] && i.Publish !== "No");
  const only = L.arg("only", "");
  // --only "Acadia|Brandon|McGill" scans several.
  if (only) insts = insts.filter(i => only.split("|").some(o => o.trim() && L.fold(i.Institution).includes(L.fold(o.trim()))));
  const limit = Number(L.arg("limit", 0));
  if (limit) insts = insts.slice(0, limit);
  fs.mkdirSync(path.join(OUT, "units"), { recursive: true });

  const results = await L.pool(insts, 10, async inst => {
    const t0 = Date.now();
    let r;
    try { r = await scan(inst); }
    catch (e) { r = { institution: inst.Institution, province: inst.Province, error: String(e.stack || e), units: [], candidates: [] }; }
    fs.writeFileSync(path.join(OUT, "units", L.slug(inst.Institution) + ".json"), JSON.stringify(r, null, 1));
    const n = lv => r.units.filter(u => u.level === lv).length;
    console.log(`  ${inst.Institution.padEnd(48)} faculties ${String(n("Faculty or School")).padStart(3)}  departments ${String(n("Department or Program")).padStart(3)}  ` +
      `AI urls ${String(r.aiUrlsInUnits || 0).padStart(4)}  kept ${String(r.candidates.length).padStart(3)}  ` +
      `${r.requests || 0} requests  ${((Date.now() - t0) / 1000).toFixed(0)}s${r.error ? "  ERROR" : ""}`);
    return r;
  });

  const known = L.readCsv("data/resources.csv");
  const knownSet = new Set(known.map(k => L.normUrl(k.URL)));
  fs.writeFileSync(path.join(OUT, "units.csv"), L.toCsv(results.flatMap(r => r.units.map(u => ({
    Institution: r.institution, Level: u.level, "Faculty or School": u.faculty, "Department or Program": u.department,
    "Name As Linked": u.name, URL: u.url })))));
  const rows = results.flatMap(r => r.candidates.map(c => ({
    Institution: r.institution, Province: r.province, URL: c.url,
    "Level (guess)": c.unit.level, "Faculty or School (guess)": c.unit.faculty, "Department or Program (guess)": c.unit.department,
    Title: c.title || "", Found: c.how, "AI Mentions": c.aiMentions ?? "", "Policy Words": c.policyWords ?? "", Kind: c.kind || "",
    "Already Indexed": knownSet.has(L.normUrl(c.url)) || (c.finalUrl && knownSet.has(L.normUrl(c.finalUrl))) ? "Yes" : "" })));
  fs.writeFileSync(path.join(OUT, "unit-candidates.csv"), L.toCsv(rows));

  // Recall: did this pass find the faculty and department rows we already have?
  const scanned = new Map(results.map(r => [L.fold(r.institution), r]));
  const checks = known.filter(k => k.Level && k.Level !== "Institution" && scanned.has(L.fold(k.Institution))).map(k => {
    const r = scanned.get(L.fold(k.Institution)), n = L.normUrl(k.URL);
    return { ...k, found: r.candidates.some(c => L.normUrl(c.url) === n || L.normUrl(c.finalUrl || "") === n) };
  });
  const sum = (f) => results.reduce((s, r) => s + f(r), 0);
  const md = [`# Faculty and department discovery, ${new Date().toISOString().slice(0, 10)}${FOCUS_ARG ? ` (focus: ${FOCUS_ARG})` : ""}`, "",
    `Institutions scanned: ${results.length} · errors: ${results.filter(r => r.error).length} · requests: ${sum(r => r.requests || 0)}`, "",
    `- Units recognised: **${sum(r => r.units.filter(u => u.level === "Faculty or School").length)}** faculties or schools, ` +
      `**${sum(r => r.units.filter(u => u.level === "Department or Program").length)}** departments or programs`,
    `- AI URLs inside those units' sites: ${sum(r => r.aiUrlsInUnits || 0)}`,
    `- Candidate pages kept after reading: **${rows.length}**, of which ${rows.filter(r => r["Already Indexed"]).length} are already in resources.csv`,
    `- Known faculty and department rows found again: ${checks.filter(c => c.found).length} of ${checks.length}`, "",
    "## By institution", "", "| Institution | Faculties | Departments | Candidates | New |", "|---|---:|---:|---:|---:|",
    ...results.map(r => `| ${r.institution}${r.error ? " (error)" : ""} | ${r.units.filter(u => u.level === "Faculty or School").length} | ` +
      `${r.units.filter(u => u.level === "Department or Program").length} | ${r.candidates.length} | ` +
      `${rows.filter(x => x.Institution === r.institution && !x["Already Indexed"]).length} |`), "",
    "## Known faculty and department rows not found again", "",
    ...(checks.filter(c => !c.found).map(c => `- ${c.Institution}: ${c.URL}`)), "",
    "An institution with 0 faculties usually lists them in a menu built by JavaScript, or on a page this pass doesn't guess. " +
    "Add its directory page to DIR_PATHS, or note it for a web search.", ""].join("\n");
  fs.writeFileSync(path.join(OUT, "units.md"), md);
  console.log(`\n  ${rows.length} candidates (${rows.filter(r => !r["Already Indexed"]).length} new)`);
})();
