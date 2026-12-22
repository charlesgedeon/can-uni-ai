#!/usr/bin/env node
/* ------------------------------------------------------------------
   build-feed.js — write updates.xml, the RSS feed of the Updates page

   One item per weekly check that found a change worth listing (a
   review in history/reviews.csv said Substantive = Yes), plus one per
   backdated milestone in history/milestones.csv. Quiet weeks add
   nothing, so subscribers only hear about real changes.

   A summary corrected in history/corrections.csv is shown corrected in
   its week's item, with the correction note and the original wording,
   and the correction also gets an item of its own (dated the day it was
   corrected) so subscribers who already read the week hear about it.

   The weekly-check workflow runs this after each check:

     node tools/build-feed.js
   ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");
const { parseCsv } = require("./lib.js");

const ROOT = path.join(__dirname, "..");
const SITE = "https://canuniai.ca/";
const read = rel => {
  const f = path.join(ROOT, rel);
  return fs.existsSync(f) ? parseCsv(fs.readFileSync(f, "utf8")) : [];
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const monday = d => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
const long = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const rfc822 = d => new Date(d + "T12:00:00Z").toUTCString();

const reviews = Object.fromEntries(read("history/reviews.csv")
  .filter(r => r.Status === "ok" && r.Substantive === "Yes").map(r => [r["Change ID"], r]));
const GH = "https://github.com/charlesgedeon/can-uni-ai/blob/main/";
const fixes = Object.fromEntries(read("history/corrections.csv").filter(f => f["Change ID"]).map(f => [f["Change ID"], f]));
const evidence = f => f.Evidence ? ` <a href="${esc(/^https?:/.test(f.Evidence) ? f.Evidence : GH + f.Evidence)}">Evidence</a>` : "";
const fixNote = (f, original) => `<p><strong>Corrected ${esc(long(f.Corrected))}.</strong> ${esc(f["What Was Wrong"])} ` +
  `${esc(f["How It Was Checked"])}${evidence(f)}</p><p><em>Correction written by ${esc(f["Corrected By"])}. ` +
  `Original summary, as first posted:</em> <s>${esc(original)}</s></p>`;
const weeks = {};
for (const c of read("history/changes.csv")) {
  const r = reviews[c["Change ID"]];
  if (!r || !c.Detected) continue;
  (weeks[monday(c.Detected)] ||= []).push({ c, r });
}

const items = Object.entries(weeks).map(([wk, xs]) => {
  const n = new Set(xs.map(x => x.c.Institution)).size;
  const last = xs.map(x => x.c.Detected).sort().pop();
  const body = "<ul>" + xs.map(({ c, r }) => { const f = fixes[c["Change ID"]];
    return `<li><strong>${esc(c.Institution)}</strong>: ${esc(f ? f["Corrected Summary"] : r.Summary)} <a href="${esc(c.URL)}">Source page</a>` +
      (f ? fixNote(f, r.Summary) : "") + `</li>`; }).join("") +
    "</ul><p><em>Summaries are written by AI from the changed text. The exact wording is on the Updates page.</em></p>";
  return { date: last, guid: `week-${wk}`, link: `${SITE}updates.html#week-${wk}`,
    title: `Week of ${long(wk)}: ${n === 1 ? `${xs[0].c.Institution} changed its` : `${n} universities changed their`} AI guidance`, body };
});
for (const [wk, xs] of Object.entries(weeks)) for (const { c, r } of xs) {
  const f = fixes[c["Change ID"]];
  if (!f || !f.Corrected) continue;
  items.push({ date: f.Corrected, guid: `correction-${c["Change ID"]}`, link: `${SITE}updates.html#week-${wk}`,
    title: `Correction: ${c.Institution}, week of ${long(wk)}`,
    body: `<p>The summary for ${esc(c.Institution)} now reads: ${esc(f["Corrected Summary"])}</p>` + fixNote(f, r.Summary) });
}
for (const m of read("history/milestones.csv")) {
  if (!m.Date || !m.Title) continue;
  items.push({ date: m.Date, guid: `found-${m.Date}`, link: `${SITE}updates.html#found-${m.Date}`, title: m.Title,
    body: `<p>${esc(m["Body (Markdown)"] || "").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\n{2,}/g, "</p><p>")}</p>` });
}
items.sort((a, b) => b.date.localeCompare(a.date));

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Canadian University AI Monitor: weekly updates</title>
<link>${SITE}updates.html</link>
<atom:link href="${SITE}updates.xml" rel="self" type="application/rss+xml"/>
<description>What changed in Canadian universities' public guidance on generative AI, week by week.</description>
<language>en-ca</language>
${items[0] ? `<lastBuildDate>${rfc822(items[0].date)}</lastBuildDate>\n` : ""}${items.slice(0, 50).map(i => `<item>
<title>${esc(i.title)}</title>
<link>${esc(i.link)}</link>
<guid isPermaLink="false">canuniai-${esc(i.guid)}</guid>
<pubDate>${rfc822(i.date)}</pubDate>
<description>${esc(i.body)}</description>
</item>`).join("\n")}
</channel>
</rss>
`;
fs.writeFileSync(path.join(ROOT, "updates.xml"), xml);
console.log(`Wrote updates.xml (${items.length} items)`);
