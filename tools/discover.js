#!/usr/bin/env node
/* ------------------------------------------------------------------
   discover.js — find AI guidance pages on every institution's own sites

     node tools/discover.js                       # all institutions
     node tools/discover.js --only "McGill"       # one (substring match)
     node tools/discover.js --limit 10            # first 10
     node tools/discover.js --no-fetch            # list URLs, don't read pages

   For each institution in data/institutions.csv (Base URL column):
     1. Try the main host plus common subdomains (libguides, ai, genai,
        teaching, ctl, library…) and any subdomains linked from the homepage.
     2. Read every sitemap they declare (robots.txt, sitemap.xml, wp-sitemap).
     3. Crawl a little from each homepage, following teaching / library /
        integrity / student links, two levels deep.
     4. Keep URLs whose path or link text mentions AI, in English or French.
     5. Fetch the best 40 and keep pages whose text actually discusses AI.

   The run is blind: it never looks at the URLs already in resources.csv.
   Only afterwards does it compare, to measure recall (discovery/recall.md).

   Writes:
     discovery/raw/<slug>.json    candidates with page text (for classifying)
     discovery/candidates.csv     one row per candidate, no text
     discovery/recall.md          how many known URLs the run found again
   ------------------------------------------------------------------ */
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const OUT = path.join(L.ROOT, "discovery");

/* Tune these if recall is low. They are tested against the URL path,
   and for crawled links, against the link text too. */
const AI_TERM = /(^|[^a-z])(ai|ia|iag|genai|gen-ai|llms?|chatgpt|copilot|gpt)([^a-z]|$)|artificial[-_ ]?intelligence|intelligence[-_ ]?artificielle|generative|g[eé]n[eé]rati(ve|f)|machine[-_ ]?learning/i;
const ACADEMIC = /teach|learn|course|syllab|instruct|facult|student|academic|integrity|assess|pedagog|enseign|apprentiss|[eé]tudiant|cours|int[eé]grit|plagiar|librar|libguide|guide|polic|politique|principle|principe|ctl|tlc|senate|s[eé]nat|provost|registrar|r[eè]glement|regulation|use-of|usage|utilisation|toolkit|resource|ressource|faq/i;
const INTEGRITY = /academic[-_ ]?integrity|academic[-_ ]?misconduct|int[eé]grit[eé][-_ ]?(acad|intellect)|plagiar/i;
const EXCLUDE = /news|nouvelles|actualit|events?\b|[eé]v[eé]nement|\/20\d\d\/\d\d\/|stories|press|media-release|communiqu|careers?|jobs|emploi|\/people\/|\/profiles?\/|\/directory\/|alumni|dipl[oô]m[eé]s|magazine|podcast|\/tag\/|\/category\/|\/author\/|\/research\/(labs?|groups?)\/|\.(jpe?g|png|gif|svg|webp|mp4|mp3|zip|docx?|pptx?|xlsx?)$/i;
const FOLLOW = /teach|learn|enseign|p[eé]dagog|librar|biblioth|integrity|int[eé]grit|student|[eé]tudiant|faculty|instruct|academic|acad[eé]mique|provost|vice-recteur|\b(ctl|tlc|cte|citl|ctlt|cat|tls)\b|guides?|resources|ressources|policies|politiques|r[eè]glements|(^|[^a-z])(ai|ia|genai)([^a-z]|$)|artificial|artificielle|generative/i;

const SUBDOMAINS = ["libguides", "guides", "ai", "genai", "ia", "teaching", "ctl", "tlc", "cte", "citl", "ctlt",
  "teachingcommons", "library", "lib", "biblio", "bibliotheque", "learningcentre", "academicintegrity",
  "integrity", "policies", "secretariat", "wordpress", "blogs", "sites", "researchcentres", "pedagogie"];
const MAX_SITEMAPS = 150, MAX_URLS = 400000, MAX_CRAWL = 120, MAX_FETCH = 60, EXCERPT = 3500;
const SUBHOST = /teach|learn|enseign|p[eé]dagog|librar|biblio|integrit|ctl|tlc|cte|citl|ctlt|^ai$|^genai$|^ia$|wordpress|blogs|sites|researchcentres|polic|secretariat|provost|academic/i;

const pathOf = u => { try { const x = new URL(u); return decodeURIComponent(x.pathname + x.search); } catch { return u; } };

async function hostAlive(host) {
  const r = await L.get(`https://${host}/robots.txt`, { timeout: 10000 });
  if (r.error === "ENOTFOUND" || r.error === "EAI_AGAIN" || r.error === "ECONNREFUSED" || r.error === "CERT_HAS_EXPIRED") return null;
  if (r.status === 0 && r.error) return null;
  const finalHost = new URL(r.finalUrl).hostname;
  return { host, finalHost, robots: r.ok && !/<html/i.test(r.buf.toString("utf8", 0, 500)) ? r.buf.toString("utf8") : "" };
}

async function readSitemaps(starts, budget) {
  const seen = new Set(), urls = new Set(), queue = [...starts];
  while (queue.length && seen.size < MAX_SITEMAPS && urls.size < MAX_URLS) {
    const sm = queue.shift();
    if (seen.has(sm)) continue;
    seen.add(sm);
    const r = await L.get(sm, { timeout: 30000 });
    if (!r.ok) continue;
    const xml = L.maybeGunzip(r.buf).toString("utf8");
    if (!/<(urlset|sitemapindex)/i.test(xml)) continue;
    const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map(m => L.decode(m[1]));
    if (/<sitemapindex/i.test(xml)) {
      // Visit child sitemaps whose name hints at pages/posts first; skip image/video/product maps.
      const kids = locs.filter(l => !/image|video|product|attachment|media/i.test(l));
      kids.sort((a, b) => (/ai|ia|teach|enseign|page|guide/i.test(b) ? 1 : 0) - (/ai|ia|teach|enseign|page|guide/i.test(a) ? 1 : 0));
      queue.push(...kids);
    } else for (const l of locs) urls.add(l);
  }
  budget.sitemaps += seen.size;
  return urls;
}

function tierOf(url, text = "") {
  const p = pathOf(url);
  let sub = ""; try { sub = new URL(url).hostname.split(".")[0]; } catch {}
  const hay = sub + " " + p + " " + text;
  if (EXCLUDE.test(p)) return null;
  if (AI_TERM.test(hay)) return ACADEMIC.test(hay) || /\/(ai|genai|ia)\.?/i.test(url) ? "strong" : "weak";
  if (INTEGRITY.test(p)) return "context";
  return null;
}

async function discover(inst) {
  const base = new URL(inst["Base URL"]);
  const root = L.rootDomain(base.hostname);
  const label = root.split(".")[0];
  const log = { hosts: [], sitemaps: 0, sitemapUrls: 0, crawled: 0 };
  const found = new Map(); // url -> {tier, source, anchor}
  const add = (url, source, anchor = "") => {
    let u; try { u = new URL(url); } catch { return; }
    u.hash = "";
    if (!L.rootDomain(u.hostname).endsWith(root) && !u.hostname.includes(label + ".libguides.com") &&
        !u.hostname.startsWith(root + ".libguides")) return;
    const tier = tierOf(u.href, anchor);
    if (!tier) return;
    const k = L.normUrl(u.href);
    const prev = found.get(k);
    const rank = { strong: 3, weak: 2, context: 1 };
    if (!prev || rank[tier] > rank[prev.tier]) found.set(k, { url: u.href, tier, source, anchor: anchor.slice(0, 120) });
  };

  // 1. hosts
  const candidates = [base.hostname, ...SUBDOMAINS.map(s => `${s}.${root}`),
    `${label}.libguides.com`, `${root}.libguides.com`];
  const alive = (await L.pool([...new Set(candidates)], 6, hostAlive)).filter(Boolean);
  const hosts = new Map();
  for (const a of alive) if (L.rootDomain(a.finalHost).endsWith(root) || a.finalHost.includes("libguides")) hosts.set(a.finalHost, a);

  // Subdomains linked from the homepage (teaching.example.ca etc.)
  const home = await L.fetchPage(base.href);
  if (home.html) {
    for (const l of L.links(home.html, home.finalUrl)) {
      const h = new URL(l.url).hostname;
      if (!hosts.has(h) && L.rootDomain(h) === root && SUBHOST.test(h.split(".")[0])) {
        const a = await hostAlive(h);
        if (a && L.rootDomain(a.finalHost) === root) hosts.set(a.finalHost, a);
      }
      if (hosts.size > 14) break;
    }
  }
  log.hosts = [...hosts.keys()];

  // 2. sitemaps
  for (const [h, a] of hosts) {
    let starts = [...a.robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]);
    if (!starts.length) starts = [`https://${h}/sitemap.xml`, `https://${h}/sitemap_index.xml`, `https://${h}/wp-sitemap.xml`];
    const urls = await readSitemaps(starts, log);
    log.sitemapUrls += urls.size;
    for (const u of urls) add(u, "sitemap");
  }

  // 3. shallow crawl from homepages, following teaching/library/integrity links
  const queue = [...hosts.keys()].map(h => ({ url: `https://${h}/`, depth: 0 }));
  if (!hosts.has(base.hostname)) queue.unshift({ url: base.href, depth: 0 });
  const visited = new Set();
  const newHosts = new Set();
  while (queue.length && log.crawled < MAX_CRAWL) {
    const batch = [];
    while (queue.length && batch.length < 4) {
      const item = queue.shift();
      const k = L.normUrl(item.url);
      if (visited.has(k)) continue;
      visited.add(k);
      batch.push(item);
    }
    const pages = await Promise.all(batch.map(({ url }) =>
      (L.normUrl(url) === L.normUrl(base.href) && home.html) ? home : L.fetchPage(url, { timeout: 15000 })));
    log.crawled += batch.length;
    pages.forEach((p, i) => {
      if (!p.html) return;
      for (const l of L.links(p.html, p.finalUrl)) {
        add(l.url, "crawl", l.text);
        const h = new URL(l.url).hostname;
        if (L.rootDomain(h) !== root) continue;
        if (!hosts.has(h) && SUBHOST.test(h.split(".")[0])) newHosts.add(h);
        if (batch[i].depth < 2 && !EXCLUDE.test(l.url) &&
            (FOLLOW.test(pathOf(l.url)) || FOLLOW.test(l.text) || FOLLOW.test(h.split(".")[0])) && !/\.pdf$/i.test(l.url))
          queue.push({ url: l.url, depth: batch[i].depth + 1 });
      }
    });
    // Prioritise links that already look AI-related, then shallow ones.
    queue.sort((a, b) => (AI_TERM.test(b.url) ? 1 : 0) - (AI_TERM.test(a.url) ? 1 : 0) || a.depth - b.depth);
  }

  // Sitemaps of subdomains first seen while crawling (e.g. cte.example.ca).
  for (const h of [...newHosts].slice(0, 6)) {
    const a = await hostAlive(h);
    if (!a || hosts.has(a.finalHost) || L.rootDomain(a.finalHost) !== root) continue;
    hosts.set(a.finalHost, a);
    let starts = [...a.robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]);
    if (!starts.length) starts = [`https://${h}/sitemap.xml`, `https://${h}/wp-sitemap.xml`];
    const urls = await readSitemaps(starts, log);
    log.sitemapUrls += urls.size;
    for (const u of urls) add(u, "sitemap");
  }
  log.hosts = [...hosts.keys()];

  // 4. shortlist
  const rank = { strong: 0, weak: 1, context: 2 };
  let list = [...found.values()].sort((a, b) =>
    rank[a.tier] - rank[b.tier] || pathOf(a.url).split("/").length - pathOf(b.url).split("/").length);
  const ctx = list.filter(c => c.tier === "context").slice(0, 5);
  list = [...list.filter(c => c.tier !== "context"), ...ctx];
  const all = list.map(c => c.url);
  list = list.slice(0, MAX_FETCH);

  // 5. read the shortlist
  if (!L.arg("no-fetch", false)) {
    list = await L.pool(list, 6, async c => {
      const p = await L.fetchPage(c.url);
      const aiHits = (p.text.match(new RegExp(AI_TERM.source, "gi")) || []).length;
      return { ...c, status: p.status || p.error, finalUrl: p.finalUrl, kind: p.kind, title: p.title,
               textLength: p.text.length, aiMentions: aiHits, text: p.text.slice(0, EXCERPT) };
    });
    list = list.filter(c => (c.status === 200 && (c.aiMentions >= 2 || c.tier === "context") && c.textLength >= 300)
                         || (c.kind === "pdf" && c.status === 200));
  }
  return { institution: inst.Institution, province: inst.Province, base: base.href, ...log,
           rawMatches: found.size, allMatchedUrls: all, candidates: list };
}

(async () => {
  let insts = L.readCsv("data/institutions.csv").filter(i => i["Base URL"]);
  const only = L.arg("only", "");
  if (only) insts = insts.filter(i => L.fold(i.Institution).includes(L.fold(only)));
  const limit = Number(L.arg("limit", 0));
  if (limit) insts = insts.slice(0, limit);
  fs.mkdirSync(path.join(OUT, "raw"), { recursive: true });

  const results = await L.pool(insts, 4, async inst => {
    const t0 = Date.now();
    let r;
    try { r = await discover(inst); }
    catch (e) { r = { institution: inst.Institution, error: String(e.stack || e), candidates: [], allMatchedUrls: [] }; }
    fs.writeFileSync(path.join(OUT, "raw", L.slug(inst.Institution) + ".json"), JSON.stringify(r, null, 1));
    console.log(`  ${inst.Institution.padEnd(48)} hosts ${String((r.hosts || []).length).padStart(2)}  ` +
      `sitemap urls ${String(r.sitemapUrls || 0).padStart(6)}  matches ${String(r.rawMatches || 0).padStart(4)}  ` +
      `kept ${String(r.candidates.length).padStart(3)}  ${((Date.now() - t0) / 1000).toFixed(0)}s${r.error ? "  ERROR" : ""}`);
    return r;
  });

  // Flat CSV, no text.
  const known = L.readCsv("data/resources.csv");
  const knownSet = new Set(known.map(k => L.normUrl(k.URL)));
  const rows = results.flatMap(r => r.candidates.map(c => ({
    Institution: r.institution, Province: r.province, URL: c.url, Tier: c.tier, Source: c.source,
    Status: c.status, Kind: c.kind, Title: c.title, "AI Mentions": c.aiMentions, "Text Length": c.textLength,
    "Already Indexed": knownSet.has(L.normUrl(c.url)) || knownSet.has(L.normUrl(c.finalUrl || "")) ? "Yes" : "",
  })));
  fs.writeFileSync(path.join(OUT, "candidates.csv"), L.toCsv(rows));

  // Recall against what's already in data/resources.csv (only for institutions scanned).
  const scanned = new Map(results.map(r => [L.fold(r.institution), r]));
  const checks = known.filter(k => scanned.has(L.fold(k.Institution))).map(k => {
    const r = scanned.get(L.fold(k.Institution));
    const n = L.normUrl(k.URL);
    const kept = r.candidates.some(c => L.normUrl(c.url) === n || L.normUrl(c.finalUrl || "") === n);
    const matched = kept || r.allMatchedUrls.some(u => L.normUrl(u) === n);
    const sameHost = (r.hosts || []).some(h => h.replace(/^www\./, "") === new URL(k.URL).hostname.replace(/^www\./, ""));
    return { ...k, kept, matched, sameHost };
  });
  const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "n/a";
  const kept = checks.filter(c => c.kept).length, matched = checks.filter(c => c.matched).length;
  let md = `# Discovery recall, ${new Date().toISOString().slice(0, 10)}\n\n` +
    `Known URLs for scanned institutions: ${checks.length}\n\n` +
    `- Found and kept after reading the page: **${kept}** (${pct(kept, checks.length)})\n` +
    `- Matched by URL at all (before the 40-page cap and text filter): **${matched}** (${pct(matched, checks.length)})\n\n` +
    `Institutions scanned: ${results.length} · with at least one candidate: ${results.filter(r => r.candidates.length).length} · ` +
    `errors: ${results.filter(r => r.error).length}\n\n## Not found again\n\n` +
    `"host not scanned" means the URL lives on a host discovery never reached; that's a gap in the subdomain list, not the filters.\n\n` +
    checks.filter(c => !c.kept).map(c => `- ${c.Institution}: ${c.URL}` +
      (c.matched ? " (matched, dropped by cap or text filter)" : c.sameHost ? "" : " (host not scanned)")).join("\n") + "\n";
  fs.writeFileSync(path.join(OUT, "recall.md"), md);
  console.log(`\n  ${rows.length} candidates · recall ${pct(kept, checks.length)} kept, ${pct(matched, checks.length)} matched`);
})();
