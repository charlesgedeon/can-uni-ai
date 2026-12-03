#!/usr/bin/env node
/* ------------------------------------------------------------------
   verify-review.js — open every suggested URL in a review sheet and
   recommend Approve = Y / N / ? for each row

     node tools/verify-review.js discovery/review-2026-12.csv

   Writes <same name>-verified.csv next to the input, adding:
     Verified       HTTP status and where the page ended up
     AI Mentions    how often the page text mentions AI
     Excerpt        the first ~300 characters of page text
     Approve        Y  loads, on the institution's own site, discusses AI
                    N  dead, or not about AI
                    ?  blocked, off-site, or thin: open it yourself
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const AI = /\b(ai|ia|iag|genai|chatgpt|llms?|copilot)\b|artificial intelligence|intelligence artificielle|generative|g[ée]n[ée]rative?/gi;
const CHECK_ACTIONS = new Set(["NEW", "REPLACEMENT", "REPLACEMENT?", "NEW INSTITUTION?", "UPDATE URL", "CHECK", "DEAD"]);

(async () => {
  const file = process.argv[2];
  if (!file) { console.error("Usage: node tools/verify-review.js <review.csv>"); process.exit(1); }
  const rows = L.parseCsv(fs.readFileSync(path.resolve(file), "utf8"));
  const insts = Object.fromEntries(L.readCsv("data/institutions.csv").map(i => [L.fold(i.Institution), i]));

  await L.pool(rows, 6, async row => {
    if (!row.URL || !CHECK_ACTIONS.has(row.Action)) return;
    const p = await L.fetchPage(row.URL, { timeout: 30000 });
    const mentions = (p.text.match(AI) || []).length;
    const inst = insts[L.fold(row.Institution)];
    const root = inst ? L.rootDomain(new URL(inst["Base URL"]).hostname) : "";
    const host = (() => { try { return new URL(p.finalUrl).hostname; } catch { return ""; } })();
    const label = root.split(".")[0];
    const onSite = !root || host.endsWith(root) || host.includes(label + ".libguides") || host.startsWith(root + ".libguides");

    let rec, why;
    if (p.error === "ENOTFOUND" || p.status === 404 || p.status === 410) { rec = "N"; why = "dead"; }
    else if (!p.ok) { rec = "?"; why = p.error ? p.error : "HTTP " + p.status + " (may be bot-blocking)"; }
    else if (p.kind === "pdf" && !p.text) { rec = "?"; why = "PDF, no text extracted"; }
    else if (p.text.length < 400) { rec = "?"; why = "very little text (JS page or stub)"; }
    else if (mentions < 3) { rec = "N"; why = "hardly mentions AI"; }
    else if (!onSite) { rec = "?"; why = "not on " + root; }
    else { rec = "Y"; why = "ok"; }

    row.Verified = `${p.status || p.error}${L.normUrl(p.finalUrl) !== L.normUrl(row.URL) ? " → " + p.finalUrl : ""}; ${why}`;
    row["AI Mentions"] = mentions;
    row["Page Title"] = p.title;
    row.Excerpt = p.text.replace(/\s+/g, " ").slice(0, 300);
    row.Approve = rec;
    console.log(`  ${rec} ${String(mentions).padStart(4)}  ${row.Institution}  ${row.URL}  (${why})`);
  });

  const out = file.replace(/\.csv$/, "") + "-verified.csv";
  const cols = [...Object.keys(rows[0]), "Verified", "AI Mentions", "Page Title", "Excerpt"]
    .filter((c, i, a) => a.indexOf(c) === i);
  fs.writeFileSync(out, L.toCsv(rows, cols));
  const n = k => rows.filter(r => r.Approve === k).length;
  console.log(`\n  Y ${n("Y")} · N ${n("N")} · ? ${n("?")}  →  ${out}`);
})();
