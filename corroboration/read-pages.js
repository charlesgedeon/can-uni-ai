#!/usr/bin/env node
/* ------------------------------------------------------------------
   corroboration/read-pages.js — open the pages a data review rests on

     node corroboration/read-pages.js

   Reads corroboration/pages.csv (Page ID, Institution, URL, Why Read),
   opens each page on the university's own site and saves its text to
   corroboration/pages/<Page ID>.txt with the date it was read.
   Pages already read are skipped, so a second run only retries failures.
   robots.txt is respected, one request at a time per site.
   Writes corroboration/read-log.csv: one row per page, with the result.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("../tools/lib");

const DIR = path.join(L.ROOT, "corroboration");
const OUT = path.join(DIR, "pages");
const LOG = path.join(DIR, "read-log.csv");
const today = new Date().toISOString().slice(0, 10);

(async () => {
  const rows = L.parseCsv(fs.readFileSync(path.join(DIR, "pages.csv"), "utf8"));
  fs.mkdirSync(OUT, { recursive: true });
  const old = fs.existsSync(LOG) ? L.parseCsv(fs.readFileSync(LOG, "utf8")) : [];
  const log = Object.fromEntries(old.map(r => [r["Page ID"], r]));
  await L.politePool(rows, r => r.URL, 8, 1500, async row => {
    const id = row["Page ID"], file = path.join(OUT, id + ".txt");
    if (fs.existsSync(file) && log[id] && log[id].URL === row.URL) return;
    let p = {}, result;
    try {
      if (!(await L.robotsAllows(row.URL))) result = "Blocked by robots.txt";
      else p = await L.fetchPage(row.URL, { timeout: 30000 });
    } catch (e) { result = String(e).slice(0, 120); }
    const text = p.text || "";
    if (!result) result = p.ok && text.length > 200
      ? (/browser verification|just a moment|verify you are human|not a bot!|limited access during the holiday closure/i.test(p.title + text.slice(0, 500)) ? "Robot check or closure notice" : "OK")
      : (p.error || "HTTP " + p.status + (p.ok ? ", almost no text" : ""));
    if (result === "OK") fs.writeFileSync(file,
      `URL: ${row.URL}\nFinal URL: ${p.finalUrl}\nTitle: ${p.title}\nFetched: ${today}\n\n${text}\n`);
    log[id] = { "Page ID": id, Institution: row.Institution, URL: row.URL, "Read On": today, Result: result,
                "Final URL": p.finalUrl || "", Title: p.title || "", Length: text.length };
    console.log(`  ${result === "OK" ? "OK " : "ERR"} ${id} ${row.URL} ${result === "OK" ? "" : result}`);
  });
  fs.writeFileSync(LOG, L.toCsv(rows.map(r => log[r["Page ID"]]).filter(Boolean)));
})();
