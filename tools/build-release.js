#!/usr/bin/env node
/* ------------------------------------------------------------------
   build-release.js — notes for the automatic GitHub Release of a week

     node tools/build-release.js --dates           # weeks worth a release, oldest first
     node tools/build-release.js 2026-12-09 out/   # writes out/title.txt and out/notes.md

   Run by .github/workflows/release.yml. A week (a check date in
   history/changes.csv) is worth a release when at least one change
   detected that day has a review that called it substantive. Small
   edits, unreviewed changes and newly followed pages are counted in the
   notes but not listed.

   Every release says up front that it was published by a bot and that
   the summaries are Claude's. Each listed change names where each part
   came from: found by the weekly check script, summarized by the model
   named in history/reviews.csv, and checked by a person only if a
   "Checked By" column exists there and is filled in.

   Env (all optional): REPO (owner/name), SHA (commit of the snapshot),
   PR_NUMBER and MERGED_BY (the pull request that brought the summaries
   into main, and who merged it), ZIP_NAME (the attached snapshot).
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const { REPO = "charlesgedeon/can-uni-ai", SHA = "main", PR_NUMBER = "", MERGED_BY = "", ZIP_NAME = "" } = process.env;
const read = rel => fs.existsSync(path.join(L.ROOT, rel)) ? L.readCsv(rel) : [];
const gh = `https://github.com/${REPO}`;
const blob = rel => `${gh}/blob/${SHA}/${rel}`;

const changes = read("history/changes.csv");
const reviews = Object.fromEntries(read("history/reviews.csv").filter(r => r.Status === "ok").map(r => [r["Change ID"], r]));
const substantive = c => reviews[c["Change ID"]]?.Substantive === "Yes";

const nice = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
  .replace(/^(\w+)\.? /, "$1 ");   // "Dec. 9, 2026" -> "Dec 9, 2026"
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const args = process.argv.slice(2);

if (args[0] === "--dates") {
  const dates = [...new Set(changes.filter(substantive).map(c => c.Detected))].sort();
  process.stdout.write(dates.map(d => d + "\n").join(""));
  process.exit(0);
}

const [date, outDir] = args;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || !outDir) {
  console.error("Usage: node tools/build-release.js --dates | <YYYY-MM-DD> <out dir>");
  process.exit(2);
}

const week = changes.filter(c => c.Detected === date);
const listed = week.filter(substantive).sort((a, b) => a.Institution.localeCompare(b.Institution));
if (!listed.length) { console.error(`No substantive reviewed changes detected on ${date}.`); process.exit(1); }

const minor = week.filter(c => c.Kind !== "FIRST_SEEN" && reviews[c["Change ID"]] && !substantive(c)).length;
const waiting = week.filter(c => c.Kind !== "FIRST_SEEN" && !reviews[c["Change ID"]]).length;
const firstSeen = week.filter(c => c.Kind === "FIRST_SEEN").length;
const models = [...new Set(listed.map(c => reviews[c["Change ID"]].Model).filter(Boolean))];
const institutions = new Set(listed.map(c => c.Institution)).size;

const title = `${nice(date)}: ${plural(listed.length, "change")} to AI guidance at ${plural(institutions, "institution")}`;

const out = [];
out.push(
  "> [!NOTE]",
  "> **Published automatically** by a GitHub Actions workflow ([`release.yml`](" + blob(".github/workflows/release.yml") + ")), not written by a person.",
  "> The changes were found by a script; the summaries are by Claude, an AI model, and can be wrong. Each summary links to the exact text that changed.",
  "",
  `Pages checked on ${nice(date)} that changed since the previous check. The date is when the change was detected, not when the institution made it.`,
  "",
  "## What changed",
  ""
);

for (const c of listed) {
  const r = reviews[c["Change ID"]];
  const checked = (r["Checked By"] || "").trim();
  const checkedOn = (r["Checked On"] || "").trim();
  const links = [`[Page](${c["Final URL"] || c.URL})`];
  if (c["Diff File"]) links.push(`[What changed, word for word](${blob(c["Diff File"])})`);
  out.push(
    `### ${c.Institution}${r["Change Type"] ? ` · ${r["Change Type"]}` : ""}`,
    "",
    r.Summary || "_No summary._",
    "",
    links.join(" · "),
    "",
    `<sub>Found by the weekly check script · Summary by ${r.Model || "Claude"} · ${checked ? `Checked by ${checked}${/^\d{4}-\d{2}-\d{2}$/.test(checkedOn) ? ` on ${nice(checkedOn)}` : ""}` : "Not checked by a person"} · \`${c["Change ID"]}\`</sub>`,
    ""
  );
}

const also = [];
if (minor) also.push(`${plural(minor, "small edit")} (menus, dates, news feeds) that the review called not substantive`);
if (waiting) also.push(`${plural(waiting, "change")} not yet reviewed`);
if (firstSeen) also.push(`${plural(firstSeen, "page")} followed for the first time`);
if (also.length) {
  out.push("## Also this week", "", ...also.map(a => `- ${a.charAt(0).toUpperCase() + a.slice(1)}`), "",
    `All of them are in [\`history/changes.csv\`](${blob("history/changes.csv")}).`, "");
}

out.push("## How this was made", "");
out.push(`- **Found by a script.** The weekly check opened every page in \`data/resources.csv\` and compared its text with the previous check. No AI is used in this step.`);
out.push(`- **Summarized by Claude.** Only the changed pages were sent for review. Model: ${models.join(", ") || "see history/reviews.csv"}. Its answers are recorded in [\`history/reviews.csv\`](${blob("history/reviews.csv")}).`);
if (PR_NUMBER) {
  out.push(`- **Merged by a person.** The summaries reached the dataset through [pull request #${PR_NUMBER}](${gh}/pull/${PR_NUMBER})${MERGED_BY ? `, merged by [${MERGED_BY}](https://github.com/${MERGED_BY})` : ""}. Merging lets them in; it isn't a line-by-line check.`);
}
out.push(`- **Published by a bot.** This release was created by \`github-actions[bot]\` when the summaries landed on \`main\`. See [docs/releases.md](${blob("docs/releases.md")}).`, "");

out.push("## Data snapshot", "");
out.push(`${ZIP_NAME ? `\`${ZIP_NAME}\`` : "The attached zip"} holds the whole dataset as of commit [\`${SHA.slice(0, 7)}\`](${gh}/tree/${SHA}): \`data/\`, \`history/\` (with the diffs), \`datapackage.json\` (the codebook), \`CITATION.cff\` and \`LICENSE.md\`. The data is CC BY 4.0; the institutions' own words stay under their terms (see \`data/source-terms.csv\`).`);
out.push("");

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "title.txt"), title + "\n");
fs.writeFileSync(path.join(outDir, "notes.md"), out.join("\n"));
console.log(title);
