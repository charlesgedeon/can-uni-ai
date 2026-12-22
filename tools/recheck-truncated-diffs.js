#!/usr/bin/env node
/* ------------------------------------------------------------------
   recheck-truncated-diffs.js — re-run past diffs that touched the old
   20,000-character cap, with the truncation rule check-links.js uses
   since 2026-12-17, and say which reported lines were artifacts.

     node tools/recheck-truncated-diffs.js            # print the report
     node tools/recheck-truncated-diffs.js --write    # also write it to history/corrections/

   For every row of history/changes.csv whose Old or New Length is at
   least 20,000 characters, the two saved page texts are read back from
   git history (reports/pages/<id>.txt, matched by their "Fetched:" date),
   diffed exactly as the weekly check diffed them then, and diffed again
   with the new rule. Lines the old diff listed and the new one sets aside
   are the ones that may be artifacts of the cut. When a version isn't in
   git (several same-day runs on 2026-12-09 were not committed), the row
   says so instead of guessing.

   No network access: everything comes from this repository.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const L = require("./lib");

const CAP = 20000;
const git = (...a) => execFileSync("git", a, { cwd: L.ROOT, encoding: "utf8", maxBuffer: 64 << 20 });
const body = t => { const i = t.indexOf("\n\n"); return i < 0 ? "" : t.slice(i + 2).replace(/\n$/, ""); };

function versions(id) {
  const rel = `reports/pages/${id}.txt`;
  return git("log", "--format=%H", "--", rel).split("\n").filter(Boolean).map(h => {
    let t = ""; try { t = git("show", `${h}:${rel}`); } catch { return null; }
    return { commit: h.slice(0, 7), fetched: (t.match(/^Fetched: (\S+)/m) || [])[1] || "", text: body(t) };
  }).filter(Boolean);
}

const rows = [];
for (const c of L.readCsv("history/changes.csv")) {
  if (!c["Diff File"] || (Number(c["Old Length"]) < CAP && Number(c["New Length"]) < CAP)) continue;
  const diffText = fs.existsSync(path.join(L.ROOT, c["Diff File"])) ? fs.readFileSync(path.join(L.ROOT, c["Diff File"]), "utf8") : "";
  const prevDate = (diffText.match(/^Previous check: (\S+)/m) || [])[1] || "";
  const vs = versions(c["Resource ID"]);
  const nw = vs.find(v => v.fetched === c.Detected);
  const od = prevDate !== c.Detected ? vs.find(v => v.fetched === prevDate) : null;
  const row = { change: c["Change ID"], inst: c.Institution, diff: c["Diff File"], prevDate, detected: c.Detected,
                oldLen: c["Old Length"], newLen: c["New Length"] };
  if (!nw || !od) {
    rows.push({ ...row, status: "not rebuilt", why: `the ${!od ? "previous" : "new"} text (fetched ${!od ? prevDate : c.Detected}) is not in git history` +
      (prevDate === c.Detected ? " (two runs on the same day)" : "") });
    continue;
  }
  const oldCut = od.text.length >= CAP, newCut = nw.text.length >= CAP;
  const asReported = L.lineDiff(L.comparable(od.text), L.comparable(nw.text));
  const lines = (t, cut) => { const ls = L.comparable(t); return cut ? ls.slice(0, -1) : ls; };
  const all = L.lineDiff(lines(od.text, oldCut), lines(nw.text, newCut));
  const kept = all.filter(([op], i) => i < all.tailFrom || !((op === "-" && newCut) || (op === "+" && oldCut)));
  const keptSet = new Set(kept.map(o => o.join(" ")));
  const artifacts = asReported.filter(o => !keptSet.has(o.join(" ")));
  rows.push({ ...row, status: artifacts.length ? "artifacts found" : "no artifacts", oldCommit: od.commit, newCommit: nw.commit,
    oldCut, newCut, reported: asReported.length, kept, artifacts });
}

const fmt = ops => ops.map(([op, l]) => `    ${op} ${l.length > 160 ? l.slice(0, 160) + "…" : l}`).join("\n");
let md = `# Re-check of diffs that touched the old 20,000-character cap\n\n` +
  `Written by \`tools/recheck-truncated-diffs.js\` (an automated script, not checked by a person). ` +
  `Run it again to reproduce: \`node tools/recheck-truncated-diffs.js\`.\n\n` +
  `${rows.length} logged changes had a saved text of 20,000 characters or more on at least one side.\n`;
for (const r of rows) {
  md += `\n## ${r.change}, ${r.inst}\n\n- Diff: [${r.diff}](../../${r.diff})\n- Compared: ${r.prevDate} → ${r.detected}` +
    (r.oldCommit ? ` (page text from commits ${r.oldCommit} and ${r.newCommit})` : "") + `\n- Saved lengths: ${r.oldLen} → ${r.newLen}` +
    (r.oldCommit ? ` (cut off: previous ${r.oldCut ? "yes" : "no"}, new ${r.newCut ? "yes" : "no"})` : "") + `\n- Result: **${r.status}**`;
  if (r.why) { md += `: ${r.why}\n`; continue; }
  md += `. ${r.reported} lines were reported; ${r.kept.length} remain under the new rule.\n`;
  if (r.artifacts.length) md += `\n  Lines reported then that the cut alone can explain:\n\n${fmt(r.artifacts)}\n`;
  if (r.kept.length) md += `\n  Lines that remain:\n\n${fmt(r.kept)}\n`;
}
console.log(md);
if (L.arg("write", false)) {
  const out = path.join(L.ROOT, "history", "corrections", "truncation-recheck.md");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, md);
  console.error("Wrote " + path.relative(L.ROOT, out));
}
