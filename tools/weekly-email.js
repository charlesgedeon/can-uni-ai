#!/usr/bin/env node
/* ------------------------------------------------------------------
   weekly-email.js — the short weekly comment that GitHub emails you

     node tools/weekly-email.js              # prints the comment, or says there's nothing new
     node tools/weekly-email.js /tmp/x.md    # also writes it to a file (none if nothing new)

   Run by the publish job after the check and the review. It produces a
   comment only when this week has something new:

     - a page changed, and the AI review called it substantive
       (or there was no review, so any CHANGED page counts)
     - a page newly went dead, empty, moved or blocked
     - a page failed for the second week in a row
     - the review proposed tags with verified quotes

   Known problems that haven't changed since last week are left out, so a
   quiet week sends no email. The comment @mentions the people in the
   NOTIFY environment variable (GitHub logins, space-separated); GitHub
   emails a mention to anyone who has email notifications turned on.

   Env: NOTIFY, REPO (owner/name), SHA, ISSUE_URL, RUN_URL. All optional.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const { NOTIFY = "", REPO = "", SHA = "main", ISSUE_URL = "", RUN_URL = "" } = process.env;
const out = process.argv[2] || "";
const read = rel => fs.existsSync(path.join(L.ROOT, rel)) ? L.readCsv(rel) : [];
const blob = rel => REPO ? `https://github.com/${REPO}/blob/${SHA}/${rel}` : rel;

const results = read("reports/link-check.csv");
const today = results[0]?.Checked || new Date().toISOString().slice(0, 10);
const changes = read("history/changes.csv").filter(c => c.Detected === today && c.Kind === "CHANGED");
const reviews = Object.fromEntries(read("history/reviews.csv").filter(r => r.Status === "ok").map(r => [r["Change ID"], r]));
const tags = read("history/tag-proposals.csv").filter(p => p.Proposed === today && p["Quote Found On Page"] === "Yes");

// A reviewed change that the model called not substantive isn't worth an email.
const worth = changes.filter(c => !reviews[c["Change ID"]] || reviews[c["Change ID"]].Substantive === "Yes");
const quiet = changes.length - worth.length;

const LABEL = { DEAD: "now dead", SOFT_404: "now loads an empty or error page", REDIRECTED: "has moved",
  BLOCKED_BY_ROBOTS: "now asks crawlers to stay out (robots.txt)", INCONCLUSIVE: "failed two weeks in a row" };
const problems = results.filter(r =>
  (["DEAD", "SOFT_404", "REDIRECTED", "BLOCKED_BY_ROBOTS"].includes(r.Result) && r["Previous Result"] !== r.Result) ||
  (r.Result === "INCONCLUSIVE" && r["Fails In A Row"] === "2"));

if (out && fs.existsSync(out)) fs.unlinkSync(out);
if (!worth.length && !problems.length && !tags.length) {
  console.log("Nothing new this week: no email.");
  process.exit(0);
}

const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
const headline = [
  worth.length && n(worth.length, "page changed", "pages changed"),
  problems.length && n(problems.length, "page needs fixing", "pages need fixing"),
  tags.length && n(tags.length, "tag to consider", "tags to consider"),
].filter(Boolean).join(", ");
const date = new Date(today + "T12:00:00Z").toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric" });
const mention = NOTIFY.split(/[\s,]+/).filter(Boolean).map(u => "@" + u.replace(/^@/, "")).join(" ");

let md = `${mention ? mention + " " : ""}**Weekly check, ${date}:** ${headline}.\n`;
if (worth.length) {
  md += `\n**What changed**\n` + worth.map(c => {
    const r = reviews[c["Change ID"]];
    const what = r ? r.Summary : `${c["Lines Removed"]} lines removed, ${c["Lines Added"]} added (not reviewed by AI)`;
    return `- **${c.Institution}:** ${what} [Diff](${blob(c["Diff File"])})`;
  }).join("\n") + "\n";
  if (quiet) md += `\n${n(quiet, "other page", "other pages")} changed in minor ways (wording, layout, news items).\n`;
}
if (problems.length) {
  const MAX = 10;
  md += `\n**Pages to fix**\n` + problems.slice(0, MAX).map(r => `- **${r.Institution}** ${LABEL[r.Result]}: ` +
    (r.Result === "REDIRECTED" ? `${r.URL} now goes to ${r["Final URL"]}` : r.URL)).join("\n") + "\n" +
    (problems.length > MAX ? `- …and ${problems.length - MAX} more in the full report.\n` : "");
}
if (tags.length) {
  md += `\n**Tags to consider**\n` + tags.map(p => `- **${p.Institution}**, ${p.Tag}: “${p["Evidence (quote)"].slice(0, 140)}${p["Evidence (quote)"].length > 140 ? "…" : ""}”`).join("\n") +
    `\n\nTo accept or reject them, reply with their numbers on the AI review comment in the Weekly check issue. They are recorded in [tag-proposals.csv](${blob("history/tag-proposals.csv")}).\n`;
}
md += `\n${[ISSUE_URL && `[Full report](${ISSUE_URL})`, RUN_URL && `[Run log](${RUN_URL})`].filter(Boolean).join(" · ")}\n`;

if (out) fs.writeFileSync(out, md);
console.log(md);
