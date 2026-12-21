#!/usr/bin/env node
/*
  post-pack.js — the material for a social media post about one week's
  approved changes. It writes facts, never post copy: Charlie writes the post.

    node tools/post-pack.js                  # the latest reviewed week
    node tools/post-pack.js --date 2026-12-21 [--force]   # an existing pack is kept unless --force

  Writes posts/<date>/pack.md (facts, numbers, quotes, sources) and, when
  Playwright is installed, posts/<date>/card.png (1080 x 1080, the style of
  the December roundup card). Only approved material goes in:
    - changes the AI review called substantive, published when Charlie ticked
      Done on the weekly checklist (which merges the review);
    - tags Charlie accepted on that checklist.
  Every summary is Claude's and says so. Quotes are copied from the saved page
  text and were matched by code; sources are the pages and the saved diffs.
*/
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const read = rel => fs.existsSync(path.join(L.ROOT, rel)) ? L.readCsv(rel) : [];
const reviews = read("history/reviews.csv").filter(r => r.Status === "ok");
const date = L.arg("--date") || reviews.map(r => r.Reviewed).sort().pop();
if (!date) { console.log("No reviews yet."); process.exit(0); }

const changes = Object.fromEntries(read("history/changes.csv").map(c => [c["Change ID"], c]));
const resources = read("data/resources.csv");
const insts = read("data/institutions.csv");
const tags = read("data/tags.csv");
const week = reviews.filter(r => r.Reviewed === date && r.Substantive === "Yes");
const accepted = read("history/tag-proposals.csv")
  .filter(p => p.Proposed === date && p.Decision.trim().toLowerCase() === "accept");

if (fs.existsSync(path.join(L.ROOT, "posts", date, "pack.md")) && !process.argv.includes("--force")) {
  console.log(`posts/${date}/pack.md already exists (use --force to rebuild).`); process.exit(0);
}
if (!week.length && !accepted.length) { console.log(`Nothing approved for ${date}: no pack.`); process.exit(0); }

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const firstSentence = s => { const m = String(s).match(/^.*?[.!?](\s|$)/); return (m ? m[0] : s).trim(); };
const nice = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const published = resources.filter(r => r.Publish !== "No");
const withGuidance = insts.filter(i => i.Publish !== "No" && i["Has Published Guidance"] === "Yes").length;
const allInsts = insts.filter(i => i.Publish !== "No").length;
const tagCount = t => new Set(tags.filter(x => x.Tag === t && x.Value === "Yes").map(x => x.Institution)).size;
const checked = [...new Set(week.map(r => changes[r["Change ID"]]?.Detected).filter(Boolean))].sort();

// ---- pack.md -------------------------------------------------------------
const md = [
  `# Post pack, week of ${nice(date)}`, "",
  "_Prepared automatically by Claude from approved items only: changes published when Charlie ticked Done, " +
  "and tags Charlie accepted. Summaries are Claude's and were not checked by a person. " +
  "There is no post text here on purpose: Charlie writes the post._", "",
  "![Card](card.png)", "",
  "## Numbers", "",
  `- The directory covers ${published.length} AI guidance resources from ${withGuidance} institutions ` +
  `(${allInsts} institutions checked).`,
  `- The weekly check${checked.length ? ` of ${checked.map(nice).join(" and ")}` : ""} found ${week.length} ` +
  `substantive change${week.length === 1 ? "" : "s"} that Charlie published.`,
  ...accepted.map(p => `- ${tagCount(p.Tag)} institutions now carry the tag “${p.Tag}” (with ${p.Institution} added this week).`),
];
if (week.length) {
  md.push("", "## What changed", "");
  for (const r of week) {
    const c = changes[r["Change ID"]] || {};
    md.push(`### ${r.Institution}`, "",
      `- Summary (Claude): ${r.Summary}`,
      `- Kind of change: ${r["Change Type"]}; page voice: ${r["Page Voice"]}`,
      `- Page: ${c["Final URL"] || c.URL || ""}`,
      c["Diff File"] ? `- Lines removed and added: \`${c["Diff File"]}\`` : "",
      `- Detected by the weekly check on ${c.Detected || "?"}; change ID ${r["Change ID"]}`, "");
  }
}
if (accepted.length) {
  md.push("## Quotes behind the accepted tags", "",
    "Copied word for word from the saved page text and matched by code.", "");
  for (const p of accepted)
    md.push(`- **${p.Institution}**, *${p.Tag}*: “${p["Evidence (quote)"]}”  \n  Source: ${p.URL}`);
  md.push("");
}
md.push("## Where to check", "",
  "- Every change: https://canuniai.ca/updates.html",
  "- Data and history: https://github.com/charlesgedeon/can-uni-ai (`history/`, `data/`)",
  "- How the weekly process works: `WORKFLOW.md`", "");

const dir = path.join(L.ROOT, "posts", date);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "pack.md"), md.filter(l => l !== null).join("\n"));
console.log(`Wrote posts/${date}/pack.md`);

// ---- card.png --------------------------------------------------------------
let chromium;
try { ({ chromium } = require("playwright")); } catch { console.log("Playwright not installed: no card."); process.exit(0); }

const items = week.slice(0, 5).map(r => `<div><b>${esc(r.Institution)}</b>: ${esc(firstSentence(r.Summary))}</div>`);
if (week.length > 5) items.push(`<div>…and ${week.length - 5} more at canuniai.ca/updates.html</div>`);
const tagLine = accepted.length
  ? `<div class="lead" style="margin-top:26px">New tags: ${accepted.map(p => `<b>${esc(p.Institution)}</b> · ${esc(p.Tag)}`).join("; ")}</div>` : "";
const font = '<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400;1,6..72,500&display=block" rel="stylesheet">';
const css = `*{margin:0;padding:0;box-sizing:border-box}
body{width:1080px;height:1080px;display:flex;flex-direction:column;justify-content:space-between;padding:72px 88px 76px;background:#F6F4F2;color:#1C1917;font-family:-apple-system,"Segoe UI",Roboto,Inter,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.top{display:flex;justify-content:space-between;font-size:20px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:#8E1B1B}.top span:last-child{color:#9A8F87}
.serif{font-family:Newsreader,Georgia,serif;font-weight:500;letter-spacing:-.025em}
.hl{color:#8E1B1B;font-style:italic}.h2{font-size:80px;line-height:1}
.lead{font-size:25px;line-height:1.4;color:#453D38;margin-top:24px}.lead b{color:#1C1917}
.list{margin-top:28px;border-top:1px solid #D3CAC4}
.list div{padding:13px 0;border-bottom:1px solid #D3CAC4;font-size:24px;line-height:1.35;color:#453D38}.list b{color:#1C1917}
.foot{display:flex;justify-content:space-between;align-items:center;font-size:22px;color:#6E635C;border-top:2px solid #8E1B1B;padding-top:24px}
.foot .site{color:#8E1B1B;font-weight:700;font-size:30px}`;
const body = `<div class="top"><span>Weekly check</span><span>${esc(nice(date))}</span></div>
<div style="margin-top:28px"><div class="serif h2">What changed <span class="hl">this week.</span></div>
<div class="lead">Changes the weekly check of ${resources.length} Canadian university AI pages found and Charlie published.</div>
${items.length ? `<div class="list">${items.join("")}</div>` : ""}${tagLine}</div>
<div class="foot"><span class="site">canuniai.ca/updates.html</span><span style="text-align:right;font-size:20px;line-height:1.35">Summaries by Claude<br>Check of ${esc(checked.map(nice).join(" and ") || nice(date))}</span></div>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8">${font}<style>${css}</style></head><body>${body}</body></html>`, { waitUntil: "networkidle" }).catch(() => {});
  await p.evaluate(() => document.fonts.ready);
  const over = await p.evaluate(() => document.body.scrollHeight > 1080);
  await p.screenshot({ path: path.join(dir, "card.png") });
  await b.close();
  console.log(`Wrote posts/${date}/card.png${over ? " (TEXT OVERFLOWS: shorten it)" : ""}`);
})();
