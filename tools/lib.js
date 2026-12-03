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

async function get(url, { timeout = 25000, raw = false } = {}) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeout),
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/xml,application/pdf;q=0.9,*/*;q=0.8",
                 "Accept-Language": "en-CA,en;q=0.9,fr-CA;q=0.8,fr;q=0.7" },
    });
    const type = (res.headers.get("content-type") || "").toLowerCase();
    let buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 25e6) buf = buf.subarray(0, 25e6);
    return { ok: res.ok, status: res.status, finalUrl: res.url || url, type, buf, ms: Date.now() - t0 };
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

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  if (i < 0) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
}

module.exports = { ROOT, UA, parseCsv, toCsv, readCsv, fold, slug, decode, htmlTitle, htmlToText, links, hash,
  normUrl, rootDomain, sleep, get, maybeGunzip, fetchPage, pool, arg };
