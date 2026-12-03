#!/usr/bin/env node
/* ------------------------------------------------------------------
   check-links.js — check every resource URL and flag what needs a look

     node tools/check-links.js             # all rows in data/resources.csv
     node tools/check-links.js --limit 10  # first 10 rows only

   Writes:
     reports/link-check.csv   one row per resource, with a Result column
     reports/link-check.md    the same, grouped, for reading
     reports/link-state.json  content hashes, so the next run can spot changes
     reports/pages/R001.txt   the extracted page text (for summaries later)

   Results:
     OK            loads, has real content, unchanged since last run
     REDIRECTED    ends up at a different page (not just http→https or www.)
     CHANGED       text length moved >10% since last run: re-read it
     MINOR_EDIT    small change since last run
     SOFT_404      loads but is a stub, error page or JS-only shell
     DEAD          404/410, or the host no longer resolves
     INCONCLUSIVE  403/429/5xx/timeout: often bot-blocking, check by hand
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const OUT = path.join(L.ROOT, "reports");
const STATE = path.join(OUT, "link-state.json");
const NOT_FOUND = /page not found|404 error|page introuvable|page non trouv|cannot be found|n'existe pas|no longer available/i;

(async () => {
  let rows = L.readCsv("data/resources.csv").filter(r => r.URL);
  const limit = Number(L.arg("limit", 0));
  if (limit) rows = rows.slice(0, limit);
  fs.mkdirSync(path.join(OUT, "pages"), { recursive: true });
  const prev = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};
  const state = { ...prev };
  const today = new Date().toISOString().slice(0, 10);

  const results = await L.pool(rows, 6, async row => {
    const p = await L.fetchPage(row.URL);
    const len = p.text.length;
    const h = L.hash(p.text);
    let result, note = "";
    if (p.error === "ENOTFOUND" || p.status === 404 || p.status === 410) result = "DEAD";
    else if (!p.ok) result = "INCONCLUSIVE";
    else if (len < 500 || NOT_FOUND.test(p.title) || NOT_FOUND.test(p.text.slice(0, 400))) result = "SOFT_404";
    else if (L.normUrl(p.finalUrl) !== L.normUrl(row.URL)) result = "REDIRECTED";
    else result = "OK";

    const before = prev[row.URL];
    if ((result === "OK" || result === "REDIRECTED") && before && before.hash !== h) {
      const delta = Math.abs(len - before.len) / Math.max(before.len, 1);
      note = `text ${before.len}→${len} chars`;
      if (result === "OK") result = delta > 0.1 ? "CHANGED" : "MINOR_EDIT";
    }
    if (result === "REDIRECTED") note = ("→ " + p.finalUrl + " " + note).trim();
    if (p.error) note = p.error;
    else if (!p.ok) note = "HTTP " + p.status;

    // Failed reads keep the previous hash so one bad week doesn't wipe the baseline.
    if (p.ok && len) {
      state[row.URL] = { hash: h, len, title: p.title, checked: today };
      fs.writeFileSync(path.join(OUT, "pages", (row["Resource ID"] || L.slug(row.URL)) + ".txt"),
        `URL: ${row.URL}\nFinal URL: ${p.finalUrl}\nTitle: ${p.title}\nFetched: ${today}\n\n${p.text.slice(0, 20000)}\n`);
    }
    process.stdout.write(`  ${result.padEnd(12)} ${row.Institution}  ${row.URL}\n`);
    return { "Resource ID": row["Resource ID"], Institution: row.Institution, URL: row.URL, Result: result,
             Status: p.status || p.error, "Final URL": p.finalUrl, Title: p.title, "Text Length": len, Note: note,
             Checked: today };
  });

  fs.writeFileSync(path.join(OUT, "link-check.csv"), L.toCsv(results));
  fs.writeFileSync(STATE, JSON.stringify(state, null, 1) + "\n");

  const order = ["DEAD", "SOFT_404", "REDIRECTED", "CHANGED", "INCONCLUSIVE", "MINOR_EDIT", "OK"];
  const count = Object.fromEntries(order.map(k => [k, results.filter(r => r.Result === k).length]));
  let md = `# Link check, ${today}\n\n${results.length} resources checked.\n\n` +
    order.map(k => `- **${k}**: ${count[k]}`).join("\n") + "\n";
  for (const k of order.slice(0, -1)) {
    const rs = results.filter(r => r.Result === k);
    if (!rs.length) continue;
    md += `\n## ${k}\n\n` + rs.map(r => `- ${r.Institution}: ${r.URL}${r.Note ? ` (${r.Note})` : ""}`).join("\n") + "\n";
  }
  fs.writeFileSync(path.join(OUT, "link-check.md"), md);
  console.log("\n" + order.map(k => `${k} ${count[k]}`).join(" · "));
})();
