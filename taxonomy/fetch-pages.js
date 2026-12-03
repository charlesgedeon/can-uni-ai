#!/usr/bin/env node
/* ------------------------------------------------------------------
   taxonomy/fetch-pages.js — fetch the extra pages read for tagging

     node taxonomy/fetch-pages.js

   Reads taxonomy/pages.csv (Page ID, Institution, URL) and writes the
   page text to taxonomy/pages/<Page ID>.txt, in the same format as
   reports/pages. Run by .github/workflows/taxonomy-pages.yml.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("../tools/lib");

const DIR = path.join(L.ROOT, "taxonomy");
const OUT = path.join(DIR, "pages");
const today = new Date().toISOString().slice(0, 10);

(async () => {
  const rows = L.parseCsv(fs.readFileSync(path.join(DIR, "pages.csv"), "utf8"));
  fs.mkdirSync(OUT, { recursive: true });
  const log = [];
  await L.pool(rows, 6, async row => {
    const file = path.join(OUT, row["Page ID"] + ".txt");
    if (fs.existsSync(file)) return;
    let p;
    try { p = await L.fetchPage(row.URL, { timeout: 30000 }); } catch (e) { p = { error: String(e) }; }
    const ok = p.ok && p.text && p.text.length > 200;
    if (ok) fs.writeFileSync(file,
      `URL: ${row.URL}\nFinal URL: ${p.finalUrl}\nTitle: ${p.title}\nFetched: ${today}\n\n${p.text.slice(0, 40000)}\n`);
    log.push({ "Page ID": row["Page ID"], Institution: row.Institution, URL: row.URL,
               Result: ok ? "OK" : (p.error || "HTTP " + p.status), Length: p.text ? p.text.length : 0 });
    process.stdout.write(`  ${ok ? "OK " : "ERR"} ${row["Page ID"]} ${row.URL}\n`);
  });
  log.sort((a, b) => a["Page ID"].localeCompare(b["Page ID"]));
  fs.writeFileSync(path.join(DIR, "fetch-log.csv"), L.toCsv(log));
})();
