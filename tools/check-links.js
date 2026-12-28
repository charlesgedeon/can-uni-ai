#!/usr/bin/env node
/* ------------------------------------------------------------------
   check-links.js — the weekly check. Opens every resource URL, saves
   its text, and records what changed. No LLM, no dependencies.

     node tools/check-links.js             # all rows in data/resources.csv
     node tools/check-links.js --limit 10  # first 10 rows only
     node tools/check-links.js --only R042 # one resource (ID or URL substring)
     node tools/check-links.js --dry-run   # fetch and report, write nothing

   --only and --limit update the saved pages, state and history, but leave
   link-check.csv/.md and runs.csv alone, so those always describe a full run.

   Writes:
     reports/link-check.csv     one row per resource, with a Result column
     reports/link-check.md      the same, grouped, for reading (also the issue body)
     reports/link-state.json    per URL: hash, length, ETag, failures in a row
     reports/runs.csv           one row per run: when, how long, counts
     reports/pages/R001.txt     the page text as last read
     reports/page-sections.json per page: its headings, closed tabs and accordions (see sections.js)
     history/changes.csv        one row per detected change (append-only)
     history/diffs/<date>/R001.diff   the lines removed and added
     data/source-terms.csv      per resource: the source's own licence, copyright
                                line, terms page, and whether robots.txt allows reading

   Results:
     OK                 loads, has real content, unchanged since last run
     CHANGED            the text changed in a way worth reading
     MINOR_EDIT         a line or two changed
     REDIRECTED         ends up at a different page (not just http→https or www.)
     SOFT_404           loads but is an error page, or under 500 characters with no
                        mention of AI (a stub or JS-only shell)
     DEAD               404/410, or the host no longer resolves
     INCONCLUSIVE       403/429/5xx/timeout or a bot check (HTTP 202, or a short
                        "verify your browser" page): check by hand
     BLOCKED_BY_ROBOTS  the site's robots.txt asks crawlers not to read it

   How "changed" is decided: both versions are split into lines, noise
   such as "Last updated" lines, copyright footers and cookie banners is
   dropped (see NOISE in lib.js), and the remaining lines are diffed.
   No differing lines means unchanged, whatever the raw hash says.

   Truncation: the saved text is capped at MAX_TEXT characters, a safety
   limit far above any real policy page. Until 2026-12-17 the cap was
   20,000 characters, and a page that grew near the cut pushed its last
   lines past it, which the diff then reported as removed (TMU, 2026-12-14).
   Now, when either version was cut off: its last line is ignored (it may be
   a partial line), lines removed after the last line both versions share
   are not reported if the new read was cut, and lines added there are not
   reported if the old read was cut. The diff file and the Note say how
   many lines were set aside. Baselines saved under the old cap (exactly
   20,000 characters, no "truncated" flag in link-state.json) count as cut.

   A failed read never overwrites the saved text or the baseline, so one
   bad week doesn't create a false "changed" the week after.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");
const S = require("./sections");

const OUT = path.join(L.ROOT, "reports");
const PAGES = path.join(OUT, "pages");
const STATE = path.join(OUT, "link-state.json");
const HIST = path.join(L.ROOT, "history");
const CHANGES = path.join(HIST, "changes.csv");
const RUNS = path.join(OUT, "runs.csv");
const TERMS = path.join(L.ROOT, "data", "source-terms.csv");
const TERMS_COLS = ["Resource ID", "Institution", "URL", "Licence", "Licence URL", "Copyright Notice", "Terms Page",
  "Robots.txt", "Terms Checked"];
const NOT_FOUND = /page not found|404 error|page introuvable|page non trouv|cannot be found|n'existe pas|no longer available/i;
/* A bot check served with HTTP 200 (UBC, 2026-12-18): short, and says so in
   its title or first lines. Read as a page, it would look like everything removed. */
const BOT_CHECK = /verify (that )?you('re| are) (a )?human|verify your browser|browser verification|checking (if the site connection is secure|your browser)|just a moment\.\.\.|enable javascript and cookies to continue|attention required|are you a robot|access denied|request unsuccessful/i;
const MAX_TEXT = 2000000;      // safety cap only; see "Truncation" above
const LEGACY_CAP = 20000;      // the cap before 2026-12-17
const AI_WORDS = /\b(AI|IA|IAg|GenAI|ChatGPT)\b|artificial intelligence|intelligence artificielle|g[ée]n[ée]rative?/i;

const CHANGE_COLS = ["Change ID", "Detected", "Resource ID", "Institution", "URL", "Final URL", "Kind",
  "Lines Removed", "Lines Added", "Percent Changed", "Old Length", "New Length", "Old Hash", "New Hash", "Diff File"];
const RESULT_COLS = ["Resource ID", "Institution", "URL", "Checked", "Result", "Previous Result", "Status", "Final URL", "Title",
  "Text Length", "Page Says Updated", "Note", "Fails In A Row"];
const RUN_COLS = ["Run Date", "Started (UTC)", "Seconds", "Commit", "Checked", "OK", "CHANGED", "MINOR_EDIT", "REDIRECTED",
  "SOFT_404", "DEAD", "INCONCLUSIVE", "BLOCKED_BY_ROBOTS", "Changes Logged", "Requests Retried"];

/* Saved page files start with a small header; the text follows a blank line. */
function readSaved(file) {
  if (!fs.existsSync(file)) return null;
  const t = fs.readFileSync(file, "utf8");
  const i = t.indexOf("\n\n");
  return i < 0 ? "" : t.slice(i + 2).replace(/\n$/, "");
}

function appendCsv(file, rows, cols) {
  if (!rows.length) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const existing = fs.existsSync(file) ? L.parseCsv(fs.readFileSync(file, "utf8")) : [];
  fs.writeFileSync(file, L.toCsv([...existing, ...rows], cols));
}

/* The page's own "Last updated ..." line, if it has one. Useful as data, ignored for change detection. */
function pageSaysUpdated(text) {
  const m = String(text).match(/(?:last (?:updated|modified|reviewed|revised)(?: on)?|derni[eè]re mise à jour|revised|updated)\s*:?\s*([A-Z][a-zé]+\.? \d{1,2},? \d{4}|\d{1,2} [a-zéû]+ \d{4}|\d{4}-\d{2}-\d{2}|[A-Z][a-z]+\.? \d{4})/i);
  return m ? m[1] : "";
}

/* What the page itself says about reuse: a Creative Commons licence, a
   copyright line, and a link to the site's terms. Read from the whole page
   (footer included), so it's the source's own statement, not ours. */
const CC_NAMES = { by: "CC BY", "by-sa": "CC BY-SA", "by-nc": "CC BY-NC", "by-nd": "CC BY-ND", "by-nc-sa": "CC BY-NC-SA",
  "by-nc-nd": "CC BY-NC-ND", zero: "CC0", mark: "Public Domain Mark" };
const TERMS_LINK = /^(terms( of use| and conditions| of service)?|website terms|legal( notices?| information)?|copyright( notice| information)?|disclaimer|conditions d.utilisation|avis (l[ée]gal|juridique)|mentions l[ée]gales|droits d.auteur)$/i;
function sourceTerms(p) {
  const html = p.html || "";
  const raw = (html ? L.decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, "\n")) : p.text)
    .replace(/[ \t ]+/g, " ");
  let licence = "", licenceUrl = "";
  const m = html.match(/https?:\/\/creativecommons\.org\/(?:licenses|publicdomain)\/([a-z-]+)\/(\d\.\d)?/i);
  if (m) { licence = (CC_NAMES[m[1].toLowerCase()] || "CC " + m[1].toUpperCase()) + (m[2] ? " " + m[2] : ""); licenceUrl = m[0]; }
  else {
    const t = raw.match(/\bCC[ -]BY(?:[ -](?:NC|SA|ND)){0,2}(?:[ -]\d\.\d)?\b|Creative Commons (?:Attribution|Paternit[ée])[A-Za-zé -]{0,60}?\d\.\d/i);
    if (t) licence = t[0].replace(/\s+/g, " ").trim();
  }
  const c = raw.match(/(?:©|\bCopyright\b\s*©?)\s*(?:\d{4}\s*[-–]\s*)?\d{4}[^\n|]{0,80}/i);
  const terms = html ? L.links(html, p.finalUrl).find(l => TERMS_LINK.test(l.text)) : null;
  return { Licence: licence, "Licence URL": licenceUrl, "Copyright Notice": c ? c[0].replace(/\s+/g, " ").trim() : "",
           "Terms Page": terms ? terms.url : "" };
}

/* Quotes in data/tags.csv that rest on this page and are no longer on it. */
function missingQuotes(tags, pageId, text) {
  const page = L.fold(text).replace(/\s+/g, " ");
  return tags.filter(t => t["Page ID"] === pageId && t.Value === "Yes" && t["Evidence (quote)"])
    .filter(t => {
      const q = t["Evidence (quote)"];
      if (/…|\.\.\.|^written for /i.test(q)) return false;   // abridged or descriptive: can't match verbatim
      return !page.includes(L.fold(q).replace(/\s+/g, " ").replace(/^["“]|["”]$/g, ""));
    });
}

(async () => {
  const t0 = Date.now();
  const started = new Date().toISOString();
  const today = started.slice(0, 10);
  const dry = !!L.arg("dry-run", false);
  let rows = L.readCsv("data/resources.csv").filter(r => r.URL);
  const only = L.arg("only", "");
  if (only) rows = rows.filter(r => r["Resource ID"] === only || r.URL.includes(only));
  const limit = Number(L.arg("limit", 0));
  if (limit) rows = rows.slice(0, limit);
  const tags = fs.existsSync(path.join(L.ROOT, "data/tags.csv")) ? L.readCsv("data/tags.csv") : [];

  fs.mkdirSync(PAGES, { recursive: true });
  const prev = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};
  const state = { ...prev };
  const changes = [], quoteChecks = [];
  const terms = Object.fromEntries((fs.existsSync(TERMS) ? L.parseCsv(fs.readFileSync(TERMS, "utf8")) : []).map(t => [t["Resource ID"], t]));
  const usedIds = new Set(fs.existsSync(CHANGES) ? L.parseCsv(fs.readFileSync(CHANGES, "utf8")).map(c => c["Change ID"]) : []);
  const changeId = id => { let c = `${today}-${id}`, n = 1; while (usedIds.has(c)) c = `${today}-${id}-${++n}`; usedIds.add(c); return c; };
  const sections = S.readSections();
  let retried = 0;

  const results = await L.politePool(rows, r => r.URL, 6, 1500, async row => {
    const id = row["Resource ID"] || L.slug(row.URL);
    const file = path.join(PAGES, id + ".txt");
    const before = prev[row.URL] || {};
    const base = { "Resource ID": row["Resource ID"], Institution: row.Institution, URL: row.URL, Checked: today,
                   "Previous Result": before.result || "" };

    if (!(await L.robotsAllows(row.URL))) {
      console.log(`  BLOCKED_BY_ROBOTS ${row.Institution}  ${row.URL}`);
      state[row.URL] = { ...before, result: "BLOCKED_BY_ROBOTS" };
      terms[id] = { ...(terms[id] || {}), "Resource ID": id, Institution: row.Institution, URL: row.URL,
                    "Robots.txt": "Disallowed", "Terms Checked": today };
      return { ...base, Result: "BLOCKED_BY_ROBOTS", Status: "", "Final URL": "", Title: before.title || "",
               "Text Length": "", "Page Says Updated": "", Note: "robots.txt disallows this path; nothing fetched", "Fails In A Row": "" };
    }

    // Conditional request: if the server says "not modified", reuse the saved text.
    const savedText = readSaved(file);
    const headers = {};
    // (Skipped when we haven't yet recorded the source's terms or the page's tabs and
    // accordions, which need the full page.)
    const known = savedText != null && terms[id] && sections[id];
    if (known && before.etag) headers["If-None-Match"] = before.etag;
    if (known && before.lastModified) headers["If-Modified-Since"] = before.lastModified;
    let p = await L.fetchPage(row.URL, { headers, retries: 2 });
    if (p.attempts > 1) retried++;
    if (p.status === 304) p = { ...p, ok: true, text: savedText, title: before.title || "", finalUrl: before.finalUrl || row.URL };

    const len = p.text.length;
    let result, note = "";
    if (p.error === "ENOTFOUND" || p.status === 404 || p.status === 410) result = "DEAD";
    else if (!p.ok) result = "INCONCLUSIVE";
    // 202 with (almost) nothing is a bot challenge, not a missing page: people see it fine.
    else if (p.status === 202 && len < 500) { result = "INCONCLUSIVE"; p.error = "bot check (HTTP 202)"; }
    else if (len < 3000 && (BOT_CHECK.test(p.title) || BOT_CHECK.test(p.text.slice(0, 400)))) {
      result = "INCONCLUSIVE"; p.error = `bot check (HTTP ${p.status}: "${p.title || p.text.slice(0, 60).trim()}")`; }
    else if (NOT_FOUND.test(p.title) || NOT_FOUND.test(p.text.slice(0, 400))) result = "SOFT_404";
    // Short is fine when it's about AI: some policies really are two sentences.
    else if (len < 500 && !AI_WORDS.test(p.text)) result = "SOFT_404";
    else if (L.normUrl(p.finalUrl) !== L.normUrl(row.URL)) result = "REDIRECTED";
    else result = "OK";

    const usable = result === "OK" || result === "REDIRECTED";
    const text = p.text.slice(0, MAX_TEXT);
    const newCut = p.status === 304 ? !!before.truncated : p.text.length > MAX_TEXT;
    const oldCut = savedText != null && (before.truncated === true ||
      (before.truncated === undefined && savedText.length >= LEGACY_CAP));
    const h = L.hash(L.comparable(text).join("\n"));

    if (usable && savedText != null && p.status !== 304) {
      // A cut-off read may end mid-line, so its last line is not compared.
      const lines = (t, cut) => { const ls = L.comparable(t); return cut ? ls.slice(0, -1) : ls; };
      const all = L.lineDiff(lines(savedText, oldCut), lines(text, newCut));
      // Past the last shared line, a cut-off read can't say what is or isn't there.
      const ops = all.filter(([op], i) => i < all.tailFrom || !((op === "-" && newCut) || (op === "+" && oldCut)));
      const setAside = all.length - ops.length;
      const cutNote = oldCut || newCut ? `${oldCut && newCut ? "Both reads were" : oldCut ? "The previous read was" : "This read was"} ` +
        "cut off" +
        (setAside ? `; ${setAside} line${setAside === 1 ? "" : "s"} at the end of the text set aside as unknown` : "") : "";
      if (cutNote) note = cutNote;
      if (ops.length) {
        const touched = ops.reduce((n, [, l]) => n + l.length, 0);
        const pct = Math.round(1000 * touched / Math.max(savedText.length, 1)) / 10;
        const removed = ops.filter(o => o[0] === "-").length, added = ops.length - removed;
        const kind = ops.length <= 3 && pct < 2 ? "MINOR_EDIT" : "CHANGED";
        if (result === "OK") result = kind;
        note = `${removed} lines removed, ${added} added (${pct}% of text)` + (cutNote ? `; ${cutNote[0].toLowerCase()}${cutNote.slice(1)}` : "");
        const cid = changeId(id);
        const diffRel = `history/diffs/${today}/${cid.slice(11)}.diff`;
        if (!dry) {
          fs.mkdirSync(path.join(HIST, "diffs", today), { recursive: true });
          fs.writeFileSync(path.join(L.ROOT, diffRel),
            `Resource: ${id}\nInstitution: ${row.Institution}\nURL: ${row.URL}\nFinal URL: ${p.finalUrl}\n` +
            `Previous check: ${before.checked || "unknown"}\nThis check: ${today}\n` +
            `Lines starting "-" were removed, "+" were added. Noise lines (dates, footers) are ignored.\n` +
            (cutNote ? `Truncation: ${cutNote}. Changes at the end of a cut-off read are not listed, because ` +
              `the lines may still be on the page past the cut.\n` : "") + `\n` +
            ops.map(([op, l]) => `${op} ${l}`).join("\n") + "\n");
        }
        changes.push({ "Change ID": cid, Detected: today, "Resource ID": id, Institution: row.Institution,
          URL: row.URL, "Final URL": p.finalUrl, Kind: kind, "Lines Removed": removed, "Lines Added": added,
          "Percent Changed": pct, "Old Length": savedText.length, "New Length": text.length,
          "Old Hash": L.hash(L.comparable(savedText).join("\n")), "New Hash": h, "Diff File": diffRel });
        if (!newCut) missingQuotes(tags, id, text).forEach(t => quoteChecks.push({ id, inst: row.Institution, tag: t.Tag, quote: t["Evidence (quote)"] }));
      }
    } else if (usable && savedText == null) {
      note = "first read";
      changes.push({ "Change ID": changeId(id), Detected: today, "Resource ID": id, Institution: row.Institution,
        URL: row.URL, "Final URL": p.finalUrl, Kind: "FIRST_SEEN", "Lines Removed": 0, "Lines Added": L.comparable(text).length,
        "Percent Changed": 100, "Old Length": 0, "New Length": text.length, "Old Hash": "", "New Hash": h, "Diff File": "" });
    }
    if (result === "REDIRECTED") note = ("→ " + p.finalUrl + " " + note).trim();
    if (p.error) note = p.error;
    else if (!p.ok) note = "HTTP " + p.status;
    if (p.attempts > 1) note = (note ? note + ", " : "") + `${p.attempts} tries`;

    // A fresh read (not a 304) refreshes what the source says about reuse.
    if (usable && p.status !== 304) terms[id] = { "Resource ID": id, Institution: row.Institution, URL: row.URL,
      ...sourceTerms(p), "Robots.txt": "Allowed", "Terms Checked": today };

    // Which parts of the page are closed when it loads, so a quote in one can be found.
    if (usable && p.status !== 304) sections[id] = (p.html && S.findSections(p.html)) || [];

    // Only a good read moves the baseline. Failures just count up.
    const fails = usable ? 0 : (before.fails || 0) + 1;
    if (usable) {
      state[row.URL] = { hash: h, len: text.length, truncated: newCut, title: p.title, finalUrl: p.finalUrl, checked: today,
                         etag: p.etag || before.etag || "", lastModified: p.lastModified || before.lastModified || "", fails: 0, result };
      if (!dry && p.status !== 304) fs.writeFileSync(file,
        `URL: ${row.URL}\nFinal URL: ${p.finalUrl}\nTitle: ${p.title}\nFetched: ${today}\n` +
        (newCut ? `Truncated: first ${MAX_TEXT} of ${p.text.length} characters\n` : "") + `\n${text}\n`);
    } else {
      state[row.URL] = { ...before, fails, lastFailure: today, result };
    }
    console.log(`  ${result.padEnd(12)} ${row.Institution}  ${row.URL}${note ? "  (" + note + ")" : ""}`);
    return { ...base, Result: result, Status: p.status || p.error, "Final URL": p.finalUrl, Title: p.title,
             "Text Length": len, "Page Says Updated": usable ? pageSaysUpdated(text) : "", Note: note, "Fails In A Row": fails || "" };
  });

  const order = ["DEAD", "SOFT_404", "REDIRECTED", "CHANGED", "INCONCLUSIVE", "BLOCKED_BY_ROBOTS", "MINOR_EDIT", "OK"];
  const count = Object.fromEntries(order.map(k => [k, results.filter(r => r.Result === k).length]));
  const loggable = changes;

  let md = `# Link check, ${today}\n\n${results.length} resources checked.\n\n` +
    order.map(k => `- **${k}**: ${count[k]}`).join("\n") + "\n";
  const attention = results.filter(r => ["DEAD", "SOFT_404", "REDIRECTED", "CHANGED"].includes(r.Result) ||
    (r.Result === "INCONCLUSIVE" && r["Fails In A Row"] >= 2));
  md += `\n**Needs a look: ${attention.length}** (dead, stub, moved or changed pages, and pages that failed two runs in a row).\n`;
  for (const k of order.slice(0, -1)) {
    const rs = results.filter(r => r.Result === k);
    if (!rs.length) continue;
    md += `\n## ${k}\n\n` + rs.map(r => {
      const diff = changes.find(c => c.URL === r.URL && c["Diff File"]);
      const streak = r["Fails In A Row"] >= 2 ? ` **failed ${r["Fails In A Row"]} runs in a row**` : "";
      return `- ${r["Resource ID"] || ""} ${r.Institution}: ${r.URL}${r.Note ? ` (${r.Note})` : ""}${streak}` +
        (diff ? ` · [diff](../${diff["Diff File"]})` : "");
    }).join("\n") + "\n";
  }
  if (quoteChecks.length) {
    md += `\n## Quotes to re-check\n\nThese pages changed and a quote in \`data/tags.csv\` is no longer on them word for word.\n\n` +
      quoteChecks.map(q => `- ${q.id} ${q.inst}, *${q.tag}*: “${q.quote.slice(0, 160)}”`).join("\n") + "\n";
  }

  const run = { "Run Date": today, "Started (UTC)": started, Seconds: Math.round((Date.now() - t0) / 1000),
    Commit: (process.env.GITHUB_SHA || "").slice(0, 7), Checked: results.length, ...count,
    "Changes Logged": loggable.length, "Requests Retried": retried };

  if (dry) { console.log("\n" + md); return; }
  // A partial run (--only, --limit) updates pages, state and history, but leaves
  // the full-run reports alone so they always describe a complete check.
  const partial = !!(only || limit);
  if (partial) console.log("\n" + md);
  else {
    fs.writeFileSync(path.join(OUT, "link-check.csv"), L.toCsv(results, RESULT_COLS));
    fs.writeFileSync(path.join(OUT, "link-check.md"), md);
  }
  fs.writeFileSync(STATE, JSON.stringify(state, null, 1) + "\n");
  S.writeSections(sections);
  appendCsv(CHANGES, loggable, CHANGE_COLS);
  if (!partial) appendCsv(RUNS, [run], RUN_COLS);
  const known = new Set(L.readCsv("data/resources.csv").map(r => r["Resource ID"]));
  fs.writeFileSync(TERMS, L.toCsv(Object.values(terms).filter(t => known.has(t["Resource ID"]))
    .sort((a, b) => a["Resource ID"].localeCompare(b["Resource ID"])), TERMS_COLS));
  console.log("\n" + order.map(k => `${k} ${count[k]}`).join(" · ") + ` · ${loggable.length} changes logged`);
})();
