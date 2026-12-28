#!/usr/bin/env node
/* ------------------------------------------------------------------
   build-snapshot.js — build the page's first-paint copy of data/*.csv

   Builds assets/data-snapshot.js from data/*.csv. The snapshot is what
   the page paints first, before the CSVs themselves load.

   A GitHub Action (.github/workflows/snapshot.yml) runs this whenever
   data/*.csv changes on main, so you rarely need to run it by hand:

     node tools/build-snapshot.js
   ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const TABS = ["institutions", "resources", "insights", "tags"];
/* Columns the pages don't read, left out of the snapshot to keep it small. */
const DROP = { tags: ["Group", "Page ID"] };

function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",")  { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift().map(h => h.trim());
  return rows
    .filter(r => r.some(v => v.trim() !== ""))
    .map(r => Object.fromEntries(
      head.map((h, i) => [h, (r[i] ?? "").trim()]).filter(([, v]) => v !== "")
    ));
}

const snapshot = { generated: new Date().toISOString().slice(0, 10) };

for (const tab of TABS) {
  const file = path.join(ROOT, "data", tab + ".csv");
  if (!fs.existsSync(file)) {
    console.error(`Missing data/${tab}.csv — it should be in the repo.`);
    process.exit(1);
  }
  snapshot[tab] = parseCsv(fs.readFileSync(file, "utf8"))
    .map(r => { (DROP[tab] || []).forEach(k => delete r[k]); return r; });
  console.log(`  ${tab.padEnd(13)} ${String(snapshot[tab].length).padStart(4)} rows`);
}

/* The weekly change history, for the Updates page and the homepage pill.
   Only the columns the pages read, to keep the snapshot small. */
const HISTORY = {
  changes:    ["history/changes.csv",    ["Change ID", "Detected", "Resource ID", "Institution", "URL", "Kind", "Diff File"]],
  reviews:    ["history/reviews.csv",    ["Change ID", "Model", "Status", "Substantive", "Change Type", "Headline", "Line Removed", "Line Added", "Summary", "Checked By", "Checked On"]],
  milestones: ["history/milestones.csv", null],
  corrections: ["history/corrections.csv", null],
  runs:       ["reports/runs.csv",       ["Run Date", "Checked", "SOFT_404", "DEAD", "INCONCLUSIVE", "BLOCKED_BY_ROBOTS"]],
};
snapshot.history = {};
for (const [key, [rel, keep]] of Object.entries(HISTORY)) {
  const file = path.join(ROOT, rel);
  const rows = fs.existsSync(file) ? parseCsv(fs.readFileSync(file, "utf8")) : [];
  snapshot.history[key] = keep ? rows.map(r => Object.fromEntries(keep.filter(k => k in r).map(k => [k, r[k]]))) : rows;
  console.log(`  ${key.padEnd(13)} ${String(rows.length).padStart(4)} rows`);
}

/* Quotes that sit in a closed tab or accordion on their page, so the site can say
   where to look. Worked out from the weekly check's saved pages (tools/sections.js). */
const yesTags = parseCsv(fs.readFileSync(path.join(ROOT, "data", "tags.csv"), "utf8"))
  .filter(t => t.Value === "Yes" && t["Page ID"] && t["Evidence (quote)"]);
snapshot.places = require("./sections").places(yesTags.map(t => ({ id: t["Page ID"], quote: t["Evidence (quote)"] })))
  .map((w, i) => ({ Institution: yesTags[i].Institution, Tag: yesTags[i].Tag, URL: yesTags[i].URL, Where: w.hidden }))
  .filter(p => p.Where);
console.log(`  places        ${String(snapshot.places.length).padStart(4)} quotes in a closed tab or accordion`);

/* Sanity check the join before writing anything. */
const fold = s => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[’‘]/g, "'").toLowerCase().trim();
const known = new Set(snapshot.institutions.map(i => fold(i.Institution)));
const orphans = [...new Set(
  snapshot.resources.map(r => r.Institution).filter(n => n && !known.has(fold(n)))
)];
if (orphans.length) {
  console.warn(
    "\n  WARNING — these appear in resources but not in institutions, so their\n" +
    "  documents will be invisible on the site. Check for typos:\n" +
    orphans.map(o => "    · " + o).join("\n")
  );
}

const banner = `/* ------------------------------------------------------------------
   data-snapshot.js  —  GENERATED FILE, DO NOT EDIT BY HAND
   Copy of data/*.csv and history/*.csv, taken ${snapshot.generated}.
   Regenerate with: node tools/build-snapshot.js
   ------------------------------------------------------------------ */
`;

const out = path.join(ROOT, "assets", "data-snapshot.js");
fs.writeFileSync(out, banner + "window.SNAPSHOT = " + JSON.stringify(snapshot) + ";\n");
console.log(`\n  Wrote assets/data-snapshot.js (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
