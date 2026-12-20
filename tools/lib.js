/* ------------------------------------------------------------------
   lib.js — shared helpers for the scan tools. No dependencies; Node 20+.
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { execFileSync } = require("child_process");
const os = require("os");

const ROOT = path.join(__dirname, "..");
const UA = "Mozilla/5.0 (compatible; canuniai-scan/1.0; +https://canuniai.ca/about.html)";

/* ---------- CSV ---------- */
function parseCsv(text) {
  text = text.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift().map(h => h.trim());
  return rows
    .filter(r => r.some(v => v.trim() !== ""))
    .map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

function toCsv(rows, cols) {
  cols = cols || [...new Set(rows.flatMap(r => Object.keys(r)))];
  const esc = v => {
    v = v == null ? "" : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  return [cols.map(esc).join(","), ...rows.map(r => cols.map(c => esc(r[c])).join(","))].join("\n") + "\n";
}

function readCsv(rel) { return parseCsv(fs.readFileSync(path.join(ROOT, rel), "utf8")); }

/* ---------- text ---------- */
const fold = s => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/[’‘]/g, "'").toLowerCase().trim();
const slug = s => fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘",
  rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç",
  ecirc: "ê", ocirc: "ô", icirc: "î", ucirc: "û", acirc: "â", Eacute: "É", hellip: "…" };
function decode(s) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

function htmlTitle(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decode(m[1]).replace(/\s+/g, " ").trim() : "";
}

/* Main-content text: drop scripts, nav, header, footer; prefer <main>. */
function htmlToText(html) {
  let h = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
              .replace(/<!--[\s\S]*?-->/g, " ");
  const main = h.match(/<main[\s\S]*?<\/main>/i) || h.match(/<article[\s\S]*?<\/article>/i);
  if (main && main[0].length > 1500) h = main[0];
  else h = h.replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, " ");
  return decode(h.replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|section)>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{2,}/g, "\n").trim();
}

function links(html, baseUrl) {
  const out = [];
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    try {
      const u = new URL(decode(m[1]), baseUrl);
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = "";
      out.push({ url: u.href, text: decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() });
    } catch {}
  }
  return out;
}

function hash(s) { return require("crypto").createHash("sha256").update(s).digest("hex").slice(0, 16); }

/* Normalize a URL for comparison: drop scheme, www., trailing slash, index.html, query. */
function normUrl(u) {
  try {
    const x = new URL(u);
    let p = x.pathname.replace(/\/(index|default)\.(html?|php|aspx?)$/i, "/").replace(/\/+$/, "");
    return (x.hostname.replace(/^www\d?\./, "") + p).toLowerCase();
  } catch { return String(u).toLowerCase(); }
}

/* Registrable-ish domain: last two labels, or three for *.xx.ca-style hosts. */
function rootDomain(host) {
  const parts = host.toLowerCase().split(".");
  if (parts.length > 2 && /^(qc|on|nl|ns|nb|bc|ab|mb|sk|pe)$/.test(parts[parts.length - 2])) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

/* ---------- HTTP ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* One HTTP GET. With retries > 0, retries timeouts, resets, 429 and 5xx (with backoff,
   honouring a short Retry-After). Never retries 404/410/403: those are answers. */
const RETRYABLE = new Set(["TIMEOUT", "ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT"]);
async function get(url, { timeout = 25000, retries = 0, headers = {} } = {}) {
  let r, attempts = 0;
  for (;;) {
    attempts++;
    r = await getOnce(url, timeout, headers);
    const again = (r.status === 0 && RETRYABLE.has(r.error)) || r.status === 429 || (r.status >= 500 && r.status < 600);
    if (!again || attempts > retries) break;
    const ra = Number(r.retryAfter);
    await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra, 30) * 1000 : 2000 * attempts * attempts);
  }
  return { ...r, attempts };
}

async function getOnce(url, timeout, headers) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeout),
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/xml,application/pdf;q=0.9,*/*;q=0.8",
                 "Accept-Language": "en-CA,en;q=0.9,fr-CA;q=0.8,fr;q=0.7", ...headers },
    });
    const type = (res.headers.get("content-type") || "").toLowerCase();
    let buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 25e6) buf = buf.subarray(0, 25e6);
    return { ok: res.ok, status: res.status, finalUrl: res.url || url, type, buf, ms: Date.now() - t0,
             etag: res.headers.get("etag") || "", lastModified: res.headers.get("last-modified") || "",
             retryAfter: res.headers.get("retry-after") || "" };
  } catch (e) {
    const code = e.name === "TimeoutError" ? "TIMEOUT" : (e.cause && e.cause.code) || e.name || "ERROR";
    return { ok: false, status: 0, error: code, finalUrl: url, type: "", buf: Buffer.alloc(0), ms: Date.now() - t0 };
  }
}

function maybeGunzip(buf) {
  if (buf[0] === 0x1f && buf[1] === 0x8b) { try { return zlib.gunzipSync(buf); } catch {} }
  return buf;
}

let havePdftotext = null;
function pdfText(buf) {
  if (havePdftotext === null) {
    try { execFileSync("pdftotext", ["-v"], { stdio: "ignore" }); havePdftotext = true; } catch { havePdftotext = false; }
  }
  if (!havePdftotext) return "";
  const f = path.join(os.tmpdir(), "scan-" + process.pid + "-" + Math.random().toString(36).slice(2) + ".pdf");
  try {
    fs.writeFileSync(f, buf);
    return execFileSync("pdftotext", ["-layout", "-l", "15", f, "-"], { maxBuffer: 2e7 }).toString("utf8")
      .replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
  } catch { return ""; } finally { try { fs.unlinkSync(f); } catch {} }
}

/* Fetch a page and return { status, finalUrl, kind, title, text, html }. */
async function fetchPage(url, opts) {
  const r = await get(url, opts);
  const isPdf = r.type.includes("pdf") || r.buf.subarray(0, 5).toString() === "%PDF-";
  let html = "", text = "", title = "";
  if (isPdf) {
    text = pdfText(r.buf);
    title = decodeURIComponent(new URL(r.finalUrl).pathname.split("/").pop() || "");
  } else if (r.buf.length) {
    html = r.buf.toString("utf8");
    title = htmlTitle(html);
    text = htmlToText(html);
  }
  return { ...r, buf: undefined, kind: isPdf ? "pdf" : "html", title, text, html };
}

/* Run fn over items with a concurrency limit. */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

/* Like pool, but at most one request at a time per host, with a pause
   between requests to the same host. Different hosts run in parallel. */
async function politePool(items, keyOf, n, gapMs, fn) {
  const groups = new Map();
  items.forEach((it, k) => {
    let h; try { h = new URL(keyOf(it)).hostname; } catch { h = "?" + k; }
    if (!groups.has(h)) groups.set(h, []);
    groups.get(h).push(k);
  });
  const out = new Array(items.length);
  await pool([...groups.values()], n, async ks => {
    for (let j = 0; j < ks.length; j++) {
      if (j) await sleep(gapMs);
      out[ks[j]] = await fn(items[ks[j]], ks[j]);
    }
  });
  return out;
}

/* ---------- what counts as an AI page (discover.js and discover-units.js) ----------
   Tested against URL paths and link text. Tune here if recall is low. */
const AI_TERM = /(^|[^a-z])(ai|ia|iag|genai|gen-ai|llms?|chatgpt|copilot|gpt)([^a-z]|$)|artificial[-_ ]?intelligence|intelligence[-_ ]?artificielle|generative|g[eé]n[eé]rati(ve|f)|machine[-_ ]?learning/i;
const EXCLUDE = /news|nouvelles|actualit|events?\b|[eé]v[eé]nement|\/20\d\d\/\d\d\/|stories|press|media-release|communiqu|careers?|jobs|emploi|\/people\/|\/profiles?\/|\/directory\/|alumni|dipl[oô]m[eé]s|magazine|podcast|\/tag\/|\/category\/|\/author\/|\/research\/(labs?|groups?)\/|\.(jpe?g|png|gif|svg|webp|mp4|mp3|zip|docx?|pptx?|xlsx?)$/i;

/* ---------- robots.txt ---------- */
/* Reads the group for our agent ("canuniai") or "*", and applies the
   longest matching Allow/Disallow rule. A robots.txt we can't read allows. */
const robotsCache = new Map();
async function robotsAllows(url) {
  let u; try { u = new URL(url); } catch { return true; }
  if (!robotsCache.has(u.origin)) robotsCache.set(u.origin, (async () => {
    const r = await get(u.origin + "/robots.txt", { timeout: 10000, retries: 1 });
    const body = r.ok ? r.buf.toString("utf8") : "";
    return /<html/i.test(body.slice(0, 500)) ? [] : parseRobots(body);
  })());
  const rules = await robotsCache.get(u.origin);
  const p = u.pathname + u.search;
  let best = null;
  for (const rule of rules) {
    if (rule.re.test(p) && (!best || rule.len > best.len || (rule.len === best.len && rule.allow))) best = rule;
  }
  return !best || best.allow;
}

function parseRobots(text) {
  const groups = []; let cur = null, lastWasAgent = false;
  for (let line of text.split(/\r?\n/)) {
    line = line.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") {
      if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase()); lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (!cur || (k !== "allow" && k !== "disallow") || !v) continue;
      const re = new RegExp("^" + v.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
      cur.rules.push({ allow: k === "allow", re, len: v.length });
    }
  }
  const mine = groups.filter(g => g.agents.some(a => a !== "*" && "canuniai-scan".includes(a)));
  const chosen = mine.length ? mine : groups.filter(g => g.agents.includes("*"));
  return chosen.flatMap(g => g.rules);
}

/* ---------- change detection ---------- */
/* Lines that change without the page's meaning changing. They are ignored
   when comparing two versions of a page, but kept in the saved text. */
const NOISE = [
  /^(page )?(last )?(updated|modified|reviewed|revised)\b.{0,60}$/i,
  /^(derni[eè]re )?(mise à jour|modifi[eé]e? le|r[eé]vis[eé]e? le)\b.{0,60}$/i,
  /^(©|copyright\s*(©|&copy;|\(c\)|\d{4}))/i,              // footer: "© 2026 University", not "Copyright and AI"
  /^.{0,80}(all rights reserved|tous droits r[eé]serv[eé]s)\.?$/i,
  /^(skip to|aller au) (main )?(content|contenu)/i,
  /^(cookie (notice|settings|preferences|policy)|we use cookies|this (web)?site uses cookies|nous utilisons des (t[ée]moins|cookies))/i,
  /^(posted|published|publi[eé]) (on|le)\b.{0,40}$/i,
  /^[\d\s\/.,:-]{4,30}$/,                                  // a bare date or time
  /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,? .{0,40}\d{4}$/i,  // "Tuesday, December 9, 2026"
];

/* The page as a list of lines to compare: whitespace and quotes tidied, noise dropped. */
function comparable(text) {
  return String(text || "").normalize("NFC").replace(/[’‘]/g, "'").replace(/[“”]/g, '"')
    .split("\n").map(l => l.replace(/\s+/g, " ").trim())
    .filter(l => l && !NOISE.some(re => re.test(l)));
}

/* Line diff (longest common subsequence). Returns the removed and added lines in order.
   ops.tailFrom is the index of the first op that comes after the last line the
   two versions share. Ops from there on sit at the very end of the text, which
   is the only place a cut-off (truncated) read can invent changes, so callers
   comparing a truncated read can set them aside. When the huge-rewrite fallback
   is used the order is lost, so every op counts as tail (tailFrom = 0). */
function lineDiff(a, b) {
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const A = a.slice(s, a.length - e), B = b.slice(s, b.length - e);
  const ops = [];
  if (A.length * B.length > 4e6) {             // huge rewrite: fall back to set difference
    const sa = new Set(A), sb = new Set(B);
    A.forEach(l => { if (!sb.has(l)) ops.push(["-", l]); });
    B.forEach(l => { if (!sa.has(l)) ops.push(["+", l]); });
    ops.tailFrom = e > 0 ? ops.length : 0;
    return ops;
  }
  const n = A.length, m = B.length, W = m + 1;
  const T = new Uint32Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    T[i * W + j] = A[i] === B[j] ? T[(i + 1) * W + j + 1] + 1 : Math.max(T[(i + 1) * W + j], T[i * W + j + 1]);
  let i = 0, j = 0, tailFrom = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { i++; j++; tailFrom = ops.length; }
    else if (T[(i + 1) * W + j] >= T[i * W + j + 1]) ops.push(["-", A[i++]]);
    else ops.push(["+", B[j++]]);
  }
  while (i < n) ops.push(["-", A[i++]]);
  while (j < m) ops.push(["+", B[j++]]);
  // A shared line after the middle section (e > 0) means nothing here is at the very end.
  ops.tailFrom = e > 0 ? ops.length : tailFrom;
  return ops;
}

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
}

module.exports = { AI_TERM, EXCLUDE, ROOT, UA, parseCsv, toCsv, readCsv, fold, slug, decode, htmlTitle, htmlToText, links, hash,
  normUrl, rootDomain, sleep, get, maybeGunzip, fetchPage, pool, politePool, robotsAllows, parseRobots,
  comparable, lineDiff, arg };
