/* explore.js — PROTOTYPE heroes. The page's <body data-hero="a|b|c"> picks one.
   Depends on site.js (esc, slug, fold, plural, yes), data-snapshot.js and explore-data.js. */
{
  const S = window.SNAPSHOT || {};
  const INST = (S.institutions || []).filter(i => yes(i.Publish));
  const DOCS = (S.resources || []).filter(r => yes(r.Publish));
  const docCount = name => DOCS.filter(r => r.Institution === name).length;
  const withDocs = new Set(DOCS.map(r => r.Institution)).size;
  const VERDICT = { yes: "side--yes", no: "side--no", mid: "side--mid" };
  const insightSlug = id => slug(((S.insights || []).find(r => r["Insight ID"] === id) || {}).Title || "");
  const Q = id => QUESTIONS.find(q => q.id === id);
  const short = name => name.replace(/^University of /, "").replace(/ University$/, "");

  /* the quote itself, in quotes when verbatim */
  const quoteText = p => p[3] ? esc(p[1]) : `“${esc(p[1])}”`;
  const openCard = name => {
    const t = document.querySelector(`[data-tick="${slug(name)}"]`);
    if (t) t.click();
  };
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-open-inst]");
    if (a) { e.preventDefault(); openCard(a.dataset.openInst); }
  });

  /* ---------------- A: same question, opposite answers ---------------- */
  function heroA() {
    const pairs = QUESTIONS.filter(q => q.split);
    const tabs = document.getElementById("qtabs");
    tabs.innerHTML = pairs.map((q, i) =>
      `<button class="qtab" role="tab" type="button" data-q="${q.id}" aria-selected="${i === 0}">${esc(q.short)}</button>`).join("");

    const show = id => {
      const q = Q(id);
      tabs.querySelectorAll(".qtab").forEach(b => b.setAttribute("aria-selected", String(b.dataset.q === id)));
      document.getElementById("qask").textContent = q.ask;
      document.getElementById("duel").innerHTML = q.split.map(name => {
        const p = POSITIONS[name][id];
        return `
          <figure class="side ${VERDICT[p[0]]}">
            <figcaption class="side__verdict">${esc(q.sides[p[0]])}</figcaption>
            <blockquote class="side__quote">${quoteText(p)}</blockquote>
            <div class="side__who">${esc(name)}
              <a href="${esc(p[2])}" target="_blank" rel="noopener noreferrer">source</a></div>
          </figure>`;
      }).join("");
      const n = Object.values(POSITIONS).filter(x => x[id]).length;
      document.getElementById("kicker").innerHTML =
        `${esc(q.kicker)} <b>${n} institutions</b> have taken a position on this.
         <a href="insights.html#${insightSlug(q.insight)}">See all of them →</a>`;
    };
    tabs.addEventListener("click", e => { const b = e.target.closest("[data-q]"); if (b) show(b.dataset.q); });
    tabs.addEventListener("keydown", e => {
      if (!/Arrow(Left|Right)/.test(e.key)) return;
      const all = [...tabs.querySelectorAll(".qtab")];
      const i = all.findIndex(b => b.getAttribute("aria-selected") === "true");
      const next = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
      next.focus(); show(next.dataset.q);
    });
    show(pairs[0].id);
  }

  /* ---------------- B: look up your institution ---------------- */
  function heroB() {
    const input = document.getElementById("look");
    const list = document.getElementById("look-list");
    const out = document.getElementById("report");
    let active = 0, hits = [];

    const report = name => {
      const inst = INST.find(i => i.Institution === name);
      const n = docCount(name);
      const pos = POSITIONS[name] || {};
      const answered = QUESTIONS.filter(q => pos[q.id]).length;
      input.value = name; list.hidden = true;
      out.hidden = false;
      out.innerHTML = `
        <div class="report__head">
          <div>
            <div class="report__name">${esc(name)}</div>
            <div class="report__meta">${esc([inst.City, inst["Institution Type"]].filter(Boolean).join(" · "))}</div>
          </div>
          ${n ? `<a class="xbtn" href="#${slug(name)}" data-open-inst="${esc(name)}">Read its ${plural(n, "document", "documents")} ↓</a>`
              : `<span class="report__none">No published AI guidance found. <a href="${SITE.contact}" target="_blank" rel="noopener noreferrer">Know of one?</a></span>`}
        </div>
        ${n ? `<ul class="report__rows">${QUESTIONS.map(q => {
          const p = pos[q.id];
          return `<li>
            <div class="report__q">${esc(q.ask)}</div>
            <div class="report__a">${p
              ? `<span class="pill pill--${p[0]}">${esc(q.sides[p[0]])}</span>
                 <p>${quoteText(p)} <a href="${esc(p[2])}" target="_blank" rel="noopener noreferrer">source</a></p>`
              : `<span class="report__none">Not addressed in what we found.</span>`}</div>
          </li>`;
        }).join("")}</ul>
        <div class="report__foot">${answered
          ? `Takes a position on ${answered} of the ${QUESTIONS.length} questions where Canadian universities disagree.`
          : `Its published guidance doesn't take a position on any of the ${QUESTIONS.length} questions where Canadian universities disagree.`}
          <a href="insights.html">How other universities answer →</a></div>` : ""}`;
      if (out.getBoundingClientRect().top > innerHeight * 0.6)
        out.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    };

    const paint = () => {
      list.innerHTML = hits.map((i, k) => `<li><button type="button" data-pick="${esc(i.Institution)}" data-active="${k === active ? 1 : 0}">
        <span>${esc(i.Institution)}</span><small>${esc(i.Province)}</small></button></li>`).join("");
      list.hidden = !hits.length;
    };
    input.addEventListener("input", () => {
      const q = fold(input.value.trim());
      active = 0;
      hits = q ? INST.filter(i => fold(i.Institution + " " + i.City).includes(q)).slice(0, 8) : [];
      paint();
    });
    input.addEventListener("keydown", e => {
      if (list.hidden) return;
      if (e.key === "ArrowDown") { active = Math.min(active + 1, hits.length - 1); paint(); e.preventDefault(); }
      if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); paint(); e.preventDefault(); }
      if (e.key === "Enter" && hits[active]) { report(hits[active].Institution); e.preventDefault(); }
      if (e.key === "Escape") list.hidden = true;
    });
    list.addEventListener("click", e => { const b = e.target.closest("[data-pick]"); if (b) report(b.dataset.pick); });
    document.getElementById("try").addEventListener("click", e => {
      const b = e.target.closest("[data-pick]"); if (b) report(b.dataset.pick);
    });
    document.addEventListener("click", e => { if (!e.target.closest(".look")) list.hidden = true; });
    window.__report = report; // for screenshots
  }

  /* ---------------- C: the briefing ---------------- */
  function heroC() {
    const agents = Object.values(POSITIONS).filter(p => p.agents).length;
    const none = INST.length - withDocs;
    const set = (id, v) => { document.getElementById(id).textContent = v; };
    set("n-agents", `${agents} of ${withDocs}`);
    set("n-none", `${none} of ${INST.length}`);
    set("n-docs", `${DOCS.length} documents from ${withDocs} institutions`);
    set("n-date", new Date(S.generated + "T12:00:00").toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric" }));
  }

  ({ a: heroA, b: heroB, c: heroC, ab: () => { heroA(); heroB(); } })[document.body.dataset.hero]();
}
