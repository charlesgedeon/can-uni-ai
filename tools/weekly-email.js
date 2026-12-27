#!/usr/bin/env node
/* ------------------------------------------------------------------
   weekly-email.js — email the week's changes to subscribers, through Kit

   Run by the weekly-approvals workflow after Charlie ticks Done and the
   review is merged. The email holds every substantive change reviewed
   since the last email, plus corrections to changes emailed earlier.
   Nothing to say means no email.

     node tools/weekly-email.js --preview out.html   # write it, send nothing
     node tools/weekly-email.js                      # needs the variables below

   KIT_API_KEY         a Kit v4 key allowed to read, write and send emails
   WEEKLY_EMAIL_MODE   draft  saves a draft in Kit for a person to send
                       send   schedules it, SEND_DELAY minutes from now
                       anything else, or blank: do nothing

   history/emails.csv records what went out. Ticking Done again can't send
   a week twice: the script also looks in Kit for the week's description.
   Subscribers' addresses stay in Kit and never reach this repository.
   ------------------------------------------------------------------ */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { ROOT, parseCsv, toCsv } = require("./lib.js");

const SITE = "https://campusaimonitor.ca/";
const API = "https://api.kit.com/v4/broadcasts";
const LOG = path.join(ROOT, "history/emails.csv");
const COLS = ["Email ID", "Created", "Mode", "Reviewed Through", "Subject", "Change IDs", "Correction IDs", "Kit Broadcast ID"];
const SEND_DELAY = 15; // minutes, so a mistake can still be cancelled in Kit

const read = rel => {
  const f = path.join(ROOT, rel);
  return fs.existsSync(f) ? parseCsv(fs.readFileSync(f, "utf8")) : [];
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
  // Kit reads {{ }} and {% %} as template code, so quoted page text must not contain them.
  .replace(/[{}]/g, c => `&#${c.charCodeAt(0)};`);
const long = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const monday = d => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
const ids = s => (s || "").split(/\s+/).filter(Boolean);

/* What this email should hold, given what earlier ones held. */
function pick({ reviews, changes, corrections, log }) {
  const change = Object.fromEntries(changes.map(c => [c["Change ID"], c]));
  const fix = Object.fromEntries(corrections.map(f => [f["Change ID"], f]));
  const review = Object.fromEntries(reviews.map(r => [r["Change ID"], r]));
  const listed = reviews.filter(r => r.Status === "ok" && r.Substantive === "Yes" && change[r["Change ID"]]);
  const newest = listed.map(r => r.Reviewed).sort().pop() || "";
  const last = log.map(e => e["Reviewed Through"]).sort().pop();
  const emailed = new Set(log.flatMap(e => ids(e["Change IDs"])));
  const corrected = new Set(log.flatMap(e => ids(e["Correction IDs"])));
  // The first email holds only the latest review, not the whole history.
  const items = listed
    .filter(r => !emailed.has(r["Change ID"]) && (last ? r.Reviewed >= last : r.Reviewed === newest))
    .sort((a, b) => a.Institution.localeCompare(b.Institution))
    .map(r => ({ id: r["Change ID"], r, c: change[r["Change ID"]], f: fix[r["Change ID"]] }));
  const fixes = [...emailed].filter(id => fix[id] && !corrected.has(id) && review[id])
    .map(id => ({ id, r: review[id], c: change[id], f: fix[id] }));
  const through = [last || "", ...items.map(x => x.r.Reviewed)].sort().pop();
  return { items, fixes, through };
}

const GREY = "color:#666666", LINK = "color:#7a1f2b", BOX = "padding:18px 0;border-top:1px solid #dddddd";
const weekUrl = x => `${SITE}updates.html#week-${monday(x.c.Detected)}`;

function render({ items, fixes }) {
  const n = new Set(items.map(x => x.r.Institution)).size;
  const subject = !n ? `${fixes.length === 1 ? "A correction" : `${fixes.length} corrections`} to an earlier update`
    : `${n} ${n === 1 ? "university" : "universities"} changed ${n === 1 ? "its" : "their"} AI guidance`;
  const item = ({ r, c, f }) => `<div style="${BOX}">
<p style="margin:0;font-size:14px;${GREY}">${esc(r.Institution)}</p>
<h2 style="margin:4px 0 8px;font-size:19px;line-height:1.3">${esc(r.Headline || (f ? f["Corrected Summary"] : r.Summary))}</h2>
${r["Line Removed"] ? `<p style="margin:6px 0;${GREY}">Was: <s>“${esc(r["Line Removed"])}”</s></p>\n` : ""}${r["Line Added"] ? `<p style="margin:6px 0">Now: “${esc(r["Line Added"])}”</p>\n` : ""}${f ? `<p style="margin:6px 0;font-size:14px;${GREY}">Summary <a style="${LINK}" href="${esc(weekUrl({ c }))}">corrected ${esc(long(f.Corrected))}</a>.</p>\n` : ""}${r["Checked By"] ? `<p style="margin:6px 0;font-size:14px;${GREY}">Checked by ${esc(r["Checked By"])}${r["Checked On"] ? `, ${esc(long(r["Checked On"]))}` : ""}.</p>\n` : ""}<p style="margin:8px 0 0;font-size:14px"><a style="${LINK}" href="${esc(c["Final URL"] || c.URL)}">Source page</a></p>
</div>`;
  const correction = ({ r, c, f }) => `<div style="${BOX}">
<p style="margin:0;font-size:14px;${GREY}">${esc(r.Institution)}, week of ${esc(long(monday(c.Detected)))}</p>
<p style="margin:6px 0">${esc(f["Corrected Summary"])}</p>
<p style="margin:6px 0;font-size:14px;${GREY}">${esc(f["What Was Wrong"])} <a style="${LINK}" href="${esc(weekUrl({ c }))}">Details</a></p>
</div>`;
  const newest = items.map(x => x.c.Detected).sort().pop();
  const content = `<p style="margin:0;font-size:14px;${GREY}">Automatic weekly email from Campus AI Monitor${newest ? `, week of ${esc(long(monday(newest)))}` : ""}</p>
<h1 style="margin:8px 0 20px;font-size:26px;line-height:1.2">${esc(subject)}</h1>
${items.map(item).join("\n")}
${fixes.length && n ? `<h2 style="margin:24px 0 12px;font-size:21px">Corrections to earlier emails</h2>\n` : ""}${fixes.map(correction).join("\n")}
<p style="padding-top:18px;border-top:1px solid #dddddd"><a style="${LINK}" href="${SITE}updates.html">See every change on the site</a></p>
<p style="font-size:13px;${GREY}">A script found these changes and Claude wrote the headlines. They were not checked by a person unless an entry says so. The quoted wording is the university's. Nothing is sent in weeks without a change.</p>`;
  const who = [...new Set([...items, ...fixes].map(x => x.r.Institution))];
  const preview = who.slice(0, 4).join(", ") + (who.length > 4 ? ` and ${who.length - 4} more` : "");
  return { subject, preview, content };
}

async function kit(url, key, body) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { "X-Kit-Api-Key": key, "Content-Type": "application/json", Accept: "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Kit answered ${res.status}: ${text.slice(0, 500)}`);
  return JSON.parse(text);
}

/* An earlier run may have reached Kit and then failed to save the log. */
async function findInKit(key, description) {
  for (let after = ""; ;) {
    const page = await kit(`${API}?slim=true&per_page=500${after && `&after=${encodeURIComponent(after)}`}`, key);
    const hit = page.broadcasts.find(b => b.description === description);
    if (hit) return hit;
    if (!page.pagination?.has_next_page) return null;
    after = page.pagination.end_cursor;
  }
}

async function main() {
  const arg = process.argv.indexOf("--preview");
  const log = read("history/emails.csv");
  const picked = pick({ reviews: read("history/reviews.csv"), changes: read("history/changes.csv"),
    corrections: read("history/corrections.csv"), log });
  const { items, fixes, through } = picked;
  if (!items.length && !fixes.length) return console.log("Nothing new since the last email. No email.");
  const mail = render(picked);

  if (arg > -1) {
    const out = process.argv[arg + 1];
    if (!out) throw new Error("--preview needs a file name");
    fs.writeFileSync(out, `<!doctype html><html lang="en-CA"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(mail.subject)}</title><body style="margin:0"><div style="max-width:560px;margin:0 auto;padding:24px;font:16px/1.5 Georgia,serif;color:#222222">${mail.content}</div></body></html>\n`);
    return console.log(`Preview of "${mail.subject}" written to ${out}. Nothing was sent.`);
  }

  const mode = process.env.WEEKLY_EMAIL_MODE || "", key = process.env.KIT_API_KEY || "";
  if (mode !== "draft" && mode !== "send") return console.log("WEEKLY_EMAIL_MODE is not draft or send. No email.");
  if (!key) throw new Error("WEEKLY_EMAIL_MODE is set but KIT_API_KEY is missing.");

  const correctionIds = [...fixes, ...items.filter(x => x.f)].map(x => x.id);
  // The same contents always get the same ID, which is how a repeat run is recognized.
  const contents = [...items, ...fixes].map(x => x.id).sort().join(" ") + "|" + correctionIds.sort().join(" ");
  const emailId = `email-${through}-${crypto.createHash("sha256").update(contents).digest("hex").slice(0, 8)}`;
  const description = `Campus AI Monitor ${emailId} (automatic)`;
  let broadcast = await findInKit(key, description);
  const existed = Boolean(broadcast);
  if (!existed) {
    const now = Date.now();
    // No subscriber_filter: Kit sends to every confirmed subscriber.
    broadcast = (await kit(API, key, {
      subject: mail.subject, preview_text: mail.preview, content: mail.content, description,
      public: false, published_at: new Date(now).toISOString(),
      send_at: mode === "send" ? new Date(now + SEND_DELAY * 60000).toISOString() : null,
    })).broadcast;
  }
  log.push({ "Email ID": emailId, Created: new Date().toISOString().slice(0, 10), Mode: mode, "Reviewed Through": through,
    Subject: mail.subject, "Change IDs": items.map(x => x.id).join(" "), "Correction IDs": correctionIds.join(" "),
    "Kit Broadcast ID": String(broadcast.id) });
  fs.writeFileSync(LOG, toCsv(log, COLS));
  console.log(existed ? `Kit already has "${mail.subject}". Only recorded it.` : mode === "send" ? `"${mail.subject}" is scheduled in Kit, ${SEND_DELAY} minutes from now.` : `"${mail.subject}" is a draft in Kit.`);
}

module.exports = { pick, render };
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
