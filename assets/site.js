/* ==================================================================
   site.js — shared configuration, data loading, and helpers
   ==================================================================

   WHERE THE DATA LIVES
   --------------------
   Five CSV files in this repo's data/ folder are the only source:
   institutions.csv, resources.csv, insights.csv, units.csv and tags.csv (the
   16 yes/no tags per institution, copied from taxonomy/).
   Edit them (by hand, in a spreadsheet app, or with an agent) and
   commit. Nothing else needs connecting.

   HOW THE DATA LOADS
   ------------------
   The page paints immediately from assets/data-snapshot.js (a copy of
   the CSVs built by tools/build-snapshot.js), then fetches the CSVs
   themselves and re-renders if they arrive. So the directory is instant
   on mobile and works offline, and a CSV edit shows up on the next
   reload even before the snapshot is rebuilt.
   ================================================================== */

const DATA = {
  /* Paths are relative to the page, so this works on GitHub Pages and
     on a local server alike. */
  base: "data/",
  tabs: ["institutions", "resources", "insights", "tags", "units"],
  /* The weekly check's change log (see history/README.md). These may be
     empty, so a missing or empty file is not an error. */
  history: {
    changes: "history/changes.csv",
    reviews: "history/reviews.csv",
    milestones: "history/milestones.csv",
    corrections: "history/corrections.csv",
    runs: "reports/runs.csv",
  },
};

/* ------------------------------------------------------------------
   Site-wide text. Edit here rather than in each HTML file.
   ------------------------------------------------------------------ */
const SITE = {
  title:    "Canadian University AI Approaches",
  tagline:  "An experiment in using AI to understand AI policies and guidelines in education.",
  author:   "Charlie Gedeon",
  authorUrl:"https://charliegedeon.com",
  contact:  "https://charliegedeon.com/contact/",
  newsletter:"https://charliegedeon.com/newsletter/",
};

/* ==================================================================
   CSV loading
   ================================================================== */

/* A small RFC-4180 CSV parser. Handles quoted fields, embedded commas,
   embedded newlines, and doubled quotes — which the Markdown insight
   bodies all rely on. Avoids pulling in a parsing library. */
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const rows = [];
  let row = [], field = "", inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",")  { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];

  const head = rows.shift().map(h => h.trim());
  return rows
    .filter(r => r.some(v => v.trim() !== ""))
    .map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

/* A history file: an empty list if it's missing or has no rows yet. */
async function fetchHistory(path) {
  const res = await fetch(path, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return parseCsv(await res.text());
}

async function fetchTab(tab) {
  const res = await fetch(DATA.base + tab + ".csv", { cache: "no-cache" });
  if (!res.ok) throw new Error(`${tab}.csv: HTTP ${res.status}`);
  const rows = parseCsv(await res.text());
  if (!rows.length) throw new Error(`${tab}.csv has no rows`);
  return rows;
}

/**
 * Render from the snapshot right away, then upgrade to the CSVs.
 * @param {(data, meta) => void} render  called once or twice
 */
async function loadData(render) {
  const snap = window.SNAPSHOT || {};
  render(snap, { source: "cached", date: snap.generated });

  try {
    const keys = Object.keys(DATA.history);
    const [tabs, hist] = await Promise.all([
      Promise.all(DATA.tabs.map(fetchTab)),
      Promise.all(keys.map(k => fetchHistory(DATA.history[k]))).catch(err => {
        console.warn("[directory] Couldn't load the change history, using the snapshot's.", err);
        return null;
      }),
    ]);
    const live = Object.fromEntries(DATA.tabs.map((t, i) => [t, tabs[i]]));
    live.history = hist ? Object.fromEntries(keys.map((k, i) => [k, hist[i]])) : snap.history;
    render(live, { source: "live" });
    setSourceNote("live");
    reportJoinProblems(live);
  } catch (err) {
    // Expected when the page is opened straight from disk (file://).
    console.warn("[directory] Couldn't load data/*.csv, showing the snapshot.", err);
    setSourceNote("cached", snap.generated,
      "The data files didn't load; this is the copy bundled with the page.");
  }
}

/** Warn in the console about resource rows pointing at unknown institutions. */
function reportJoinProblems(data) {
  const known = new Set(data.institutions.map(i => i.Institution));
  const orphans = [...new Set(
    data.resources.map(r => r.Institution).filter(n => n && !known.has(n))
  )];
  if (orphans.length) {
    console.warn(
      "[directory] These names appear in resources.csv but not in " +
      "institutions.csv, so their documents will not show up. Usually a typo " +
      "or a curly-vs-straight apostrophe:", orphans
    );
  }
}

function setSourceNote(source, date, hint) {
  const el = document.getElementById("source-note");
  if (!el) return;
  const label = source === "live"
    ? "Latest data"
    : `Cached copy${date ? " from " + fmtDate(date) : ""}`;
  /* SITE.checked is set by app.js from reports/runs.csv: when the weekly
     check last read every source page. */
  const c = SITE.checked;
  const checked = c ? ` · ${esc(c.n)} source pages checked ${esc(fmtDate(c.date + "T12:00:00"))} · <a href="updates.html">Updates</a>` : "";
  el.innerHTML =
    `<span class="src__dot src__dot--${source}"></span><span>${esc(label)}${checked}</span>`;
  if (hint) el.title = hint;
}

/* ==================================================================
   Helpers
   ================================================================== */

const esc = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Split a "Instructors; Students" cell into a clean array. */
const multi = s => String(s ?? "").split(/[;|]/).map(x => x.trim()).filter(Boolean);

/** Truthy check tolerant of how people actually type in spreadsheets. */
const yes = v => !/^(no|false|0|hidden|draft)$/i.test(String(v ?? "").trim());

/** Accent- and punctuation-insensitive key, so "Queen's" matches "Queen's". */
const fold = s => String(s ?? "")
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[’‘`´]/g, "'").replace(/[“”]/g, '"')
  .toLowerCase().trim();

const slug = s => fold(s)
  .replace(/['"]/g, "")            // Queen's → queens, not queen-s
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "");

function fmtDate(d) {
  const t = new Date(d);
  return isNaN(t) ? String(d)
    : t.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/* ==================================================================
   Minimal Markdown renderer
   Covers the subset the insights tab uses: ## / ### headings, **bold**,
   *italic*, [links](url), - and 1. lists, > quotes, `code`, ---.
   Deliberately dependency-free so the page has nothing to download.
   ================================================================== */
function markdown(src) {
  const inline = t => esc(t)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");

  const out = [];
  const blocks = String(src ?? "").replace(/\r\n/g, "\n").trim().split(/\n{2,}/);

  for (const raw of blocks) {
    const b = raw.trim();
    if (!b) continue;

    if (/^---+$/.test(b)) { out.push("<hr>"); continue; }

    if (/^#{2,4}\s/.test(b)) {
      const level = Math.min(b.match(/^#+/)[0].length, 4);
      out.push(`<h${level}>${inline(b.replace(/^#+\s*/, ""))}</h${level}>`);
      continue;
    }

    if (b.split("\n").every(l => /^>\s?/.test(l))) {
      const inner = b.split("\n").map(l => l.replace(/^>\s?/, "")).join("\n");
      out.push(`<blockquote>${markdown(inner)}</blockquote>`);
      continue;
    }

    if (b.split("\n").every(l => /^\s*[-*]\s+/.test(l))) {
      out.push("<ul>" + b.split("\n")
        .map(l => `<li>${inline(l.replace(/^\s*[-*]\s+/, ""))}</li>`).join("") + "</ul>");
      continue;
    }

    if (b.split("\n").every(l => /^\s*\d+\.\s+/.test(l))) {
      out.push("<ol>" + b.split("\n")
        .map(l => `<li>${inline(l.replace(/^\s*\d+\.\s+/, ""))}</li>`).join("") + "</ol>");
      continue;
    }

    out.push(`<p>${inline(b).replace(/\n/g, "<br>")}</p>`);
  }
  return out.join("\n");
}
