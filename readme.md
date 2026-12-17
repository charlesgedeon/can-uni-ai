# canuniai.ca — Canadian University AI Approaches

An experiment in using AI to understand AI policies and guidelines in education:
what Canadian post-secondary institutions publish about generative AI, read and
tagged against 16 yes/no questions, with a quote and a link for every Yes. The content is four CSV
files in `data/`; the site is plain HTML/CSS/JS with no build step and no
server, so it runs on GitHub Pages as-is.

## Reusing the data

The data is open under **CC BY 4.0**: use it for anything, with credit.
See [`LICENSE.md`](LICENSE.md), and use GitHub's *Cite this repository*
button (from `CITATION.cff`) for a citation. `datapackage.json` describes
every table and column.

The institutions' own words (the quotes, and the saved page text) are not
ours to license and stay under each institution's terms.
[`data/source-terms.csv`](data/source-terms.csv) lists, for every source,
the licence it states (if any), its copyright line, a link to its terms page,
and whether its robots.txt allows automated reading. The scanner respects
robots.txt, identifies itself, and reads each page about once a week.

---

## Editing the data

Everything the site shows comes from five files:

```
data/institutions.csv   one row per institution
data/resources.csv      one row per document
data/insights.csv       the Insights page
data/tags.csv           one row per institution and tag: Yes or Not found, with the quote
data/units.csv          one row per faculty or school checked: its own AI guidance, or the university's
```

`data/tags.csv` is a copy of `taxonomy/tags-2026-12.csv`. When the tagging is
re-run, copy the new file over it.

Edit them however you like (a text editor, Excel or Numbers, or an agent),
keep the header row as it is, and commit. The change is live on the next page
load once GitHub Pages has published it.

If you use a spreadsheet app, save as **CSV UTF-8** so accents and curly
apostrophes survive.

## How the page loads

The site paints instantly from `assets/data-snapshot.js`, a copy of the CSVs,
then fetches `data/*.csv` and re-renders if they arrive. This means:

- the directory is fast on mobile and works with no network,
- a CSV edit shows up on the next reload, even before the snapshot is rebuilt.

The footer says which one you're looking at: a green dot for the CSVs, an amber
dot for the bundled copy. Amber is normal if you open `index.html` straight from
disk; serve the folder instead (`python3 -m http.server`).

The snapshot rebuilds itself: `.github/workflows/snapshot.yml` runs
`node tools/build-snapshot.js` whenever `data/*.csv` changes on `main`. To do
it by hand, run that command and commit `assets/data-snapshot.js`.

---

## Scanning for new and changed pages

The full design, costs, security and a debugging guide are in
[`docs/pipeline.md`](docs/pipeline.md). In short: plain code checks every
page weekly, an LLM reads only the pages that changed, and a person decides
what goes on the site.

| When | Script | What it does | Output |
|---|---|---|---|
| Mondays | `tools/check-links.js` | Opens every URL in `data/resources.csv`, flags dead, moved, empty or blocked pages, and diffs each page's text against last week's, ignoring noise like dates and footers. No LLM. | `reports/link-check.md`, `reports/link-check.csv`, `reports/runs.csv`, `history/changes.csv`, `history/diffs/` |
| Mondays, after the check | `tools/review_changes.py` | Sends only the changed pages to Claude: does the change matter, what kind, a one-line summary, and tags the page now supports (each quote checked word for word). Skipped if no API key is set. | `history/reviews.csv`, `history/tag-proposals.csv`, `reports/review.md` |
| 1st of the month | `tools/discover.js` | For each institution's `Base URL`, reads its sitemaps and crawls its teaching, library and integrity pages (English and French), keeping pages that discuss AI. It never looks at existing URLs while searching; afterwards it reports how many it found again. | `discovery/candidates.csv`, `discovery/recall.md`, `discovery/raw/` |
| 2nd of the month | `tools/discover-units.js`, then `tools/judge_units.py` | Finds each institution's faculties, schools and departments from its directory pages and link text, then looks for AI pages inside each unit's part of the site (sitemap URLs under its path, its own sitemap, its homepage and student or policy pages). Keeps pages that discuss AI in the words of a rule. If an API key is set, Claude then judges each new candidate: is it really guidance, at which level, and the unit names as the page states them. | `discovery/units.md`, `discovery/units.csv`, `discovery/unit-candidates.csv`, `discovery/unit-judgments.csv` |
| Every push | `tools/validate-data.js` | Checks every CSV against the codebook in `datapackage.json`. | Pass or fail, with row numbers |

**Run it:** Actions ▸ *Weekly check* (or *Scan university AI pages* for
discovery) ▸ *Run workflow*. Results are committed back to the branch it ran
on, and the weekly report is posted to the open *Weekly check* issue. In weeks
with something new, a short comment @mentions you there, so GitHub emails it
(settings in `docs/pipeline.md`). For the review step, add an
`ANTHROPIC_API_KEY` repository secret.

**Then:** the candidates are sorted by hand into a review file (for example
`discovery/review-2026-12.csv`). `tools/verify-review.js` (or the *Verify
review sheet* action) opens every row and suggests Approve = Y / N / ?.
Approved rows are added to `data/resources.csv`. For faculty and department
pages, `discovery/unit-judgments.csv` already has the row filled in
(Level, names, title, type, audience, a checked quote): put `Add` in
`Decision` and copy the row across.

The crawl can't see everything. Pages on other domains (Google Sites, a
WordPress blog on a different host) and sites that block bots are missed, so
a web search per institution is still worth doing for the gaps.

---

## The data files, column by column

Every table, including the page history in `history/`, is also described
in `datapackage.json` (the [Frictionless Data](https://frictionlessdata.io/)
format), which `node tools/validate-data.js` checks on every push and which
data tools in R and Python can read directly.

### `institutions` — one row per institution

Every institution in the country belongs here, **including the ones with nothing
published**. Those are shown as "Nothing published yet", and the gap is part of
what the directory is for.

| Column | Notes |
|---|---|
| `Institution` | The join key. Must match `resources.csv` **exactly**. |
| `Province` | Groups the results. |
| `City` | Shown on the card. |
| `Institution Type` | University, Polytechnic, College, Research Institute… |
| `Language of Instruction` | English, French, Bilingual |
| `Has Published Guidance` | Reference only — the site derives this from `resources`. |
| `Institution Notes` | Free text, for your own use. |
| `Publish` | `No` hides the row. Blank means publish. |

### `resources` — one row per document

This is the important change from the old site: an institution can now have
**as many documents as it actually has**. UBC's principles, its library guide,
and a faculty-level policy are three rows, not a fight over one link.

| Column | Notes |
|---|---|
| `Institution` | Must match `institutions.csv` exactly. |
| `Resource Title` | The document's real title. Blank falls back to the type. |
| `URL` | |
| `Document Type` | Policy · Principles · Guidelines · Guidance · Statement · Library Guide · Toolkit · Sample Statements · Resource Hub |
| `Issued By` | Teaching & Learning Centre · Library · Provost / Academic Leadership · Academic Integrity Office · Faculty or School · IT Services · University-wide / Unattributed |
| `Issuing Unit (verbatim)` | The unit's own name, e.g. "MacPherson Institute". |
| `Audience` | Semicolon-separated: `Instructors; Students` |
| `Level` | Institution · Faculty or School · Department or Program. Whose courses or students the document covers, not which website hosts it. A graduate school whose rules cover every graduate program is Institution (say so in `Audience`). Required. |
| `Faculty or School` | The faculty's or school's own name, e.g. "Faculty of Medicine". Filled for Faculty or School rows, and for Department or Program rows when the page says which faculty the department is in. |
| `Department or Program` | The department's or program's own name, e.g. "Department of History and Classics". Filled for Department or Program rows only. |
| `Stance` | Permissive · Instructor discretion · Restrictive · Prohibited · Not stated |
| `Mentions Detection Tools` | Yes · No · Unclear |
| `Mentions Environmental Impact` | Yes · No |
| `Mentions Indigenous Data Sovereignty` | Yes · No |
| `Format` | Webpage · PDF · LibGuide · Google Site |
| `Language` | English · French · Bilingual |
| `Date Published`, `Last Reviewed`, `Link Checked` | |
| `Summary` | One or two sentences, shown under the title. |
| `Publish` | `No` hides the row. |

The values in the filter dropdowns are generated from whatever is actually in
the data, so adding a new `Document Type` needs no code change — but keeping
the vocabulary tight keeps the filters useful.

**Blank cells are fine.** Every field except `Institution` and `URL` degrades
gracefully; a document with only a URL still shows up.

### `insights` — one row per insight

`Body (Markdown)` accepts `## headings`, `**bold**`, `*italic*`,
`[links](https://…)`, `- bullets`, `1. numbered lists`, `> quotes`, and `---`.
Use a blockquote for the NotebookLM disclosure boxes. `Order` controls the
sequence. Each insight gets its own anchor, so you can link to one directly:
`insights.html#who-actually-writes-genai-guidance`.

### `units` — one row per faculty, school or department checked

Answers one question per unit: does it publish AI guidance of its own, or does
it follow its university's central guidance? `Approach` is `Own guidance` or
`Central only`. An `Own guidance` row needs `Own Guidance URL`, and each of its
documents also gets a row in `resources.csv`. `Central only` means none was
found, not that the unit has no rules: instructors may still set them in their
syllabi. Only checked units are listed: so far business, education, law, engineering, medicine, nursing, social
work and pharmacy. The business schools were checked by Claude with a web
search per school and the faculty crawl
(`tools/discover-units.js --focus business`), the others with a
web search each. `How Checked` says who checked a
row; write "checked by Charlie" only when Charlie did. The site shows these on
each university's page and in one panel on the Resources page, with a
switcher per `Unit Type`.

### `tags` — one row per institution and tag

`Value` is `Yes`, `Undecided` or `Not found`. `Undecided` is for when the
institution says outright that it hasn't settled the question yet (Emily Carr
on AI detectors, for example), as distinct from saying nothing; `Checked` dates
that statement. A `Yes` or `Undecided` row needs `URL` and `Evidence (quote)`;
that quote is what the site shows. (The site currently shows `Undecided` as
Not found.) `Tag` must be one of the 16 names listed in
`assets/app.js` (`DIMS`), and `Checked` is the date the pages were read.

`Source` is `Sample statement` when no official statement was found and the Yes rests on sample wording offered for
instructors to adapt (a course outline statement, for example) rather than the
institution speaking in its own voice. `Sample from` says who published it, such
as `the Centre for Teaching & Learning` or `an instructor's course outline,
shared by the Teaching Centre`. The site shows a "From a sample only" label above
these quotes. Leave both blank for everything else. When the tagging is re-run,
these come from `SAMPLE` in `taxonomy/decisions.py`.

## The pages

`assets/app.js` draws every page. `index.html` holds Home, Browse all
(`index.html#browse`) and one page per institution (`index.html#queens-university`,
the same links the old directory used). Old search links such as
`index.html?q=toronto` open Browse all with that search.

`resources.html` lists every published document in `data/resources.csv` in one
place, grouped by what it is (the `Document Type` column) and filterable by
audience, province and language. Filters live in the link, so
`resources.html#?need=reuse&for=instructors` can be shared. Small badges come
from `data/tags.csv`, matched by `Page ID`. A blank title shows as "Untitled",
and a title that is just a file name is tidied up for display, so fixing the
`Resource Title` in the CSV is the real fix.

---

## Deploying

Copy these into the repo root and push:

```
index.html
resources.html
insights.html
about.html
assets/
data/
tools/
favicon.ico          ← keep your existing one
```

GitHub Pages ▸ Settings ▸ Pages ▸ deploy from `main` / root. For the custom
domain, add a `CNAME` file containing `canuniai.ca`.

---

## Things worth knowing

**Names must match between tabs.** The old site had six manual overrides that
silently did nothing because the keys used a straight apostrophe where the data
had a curly one (`Queen's` vs `Queen's`), or added a suffix the data didn't have
(`École de technologie supérieure (ÉTS)`). The join is now accent- and
apostrophe-insensitive, and anything that still fails to match gets named in the
browser console rather than vanishing. Check the console after a big edit.

**Search covers everything.** Institution, province, city, type, and every field
of every attached document, including URLs. Accents and apostrophes are ignored,
so `universite de montreal` finds Université de Montréal.

**Every view is a link.** Filters are written to the address bar, so
`?province=Ontario&audience=Instructors` is shareable, as is
`index.html#mcgill-university` for a single institution. Press `/` to jump to
the search box.

**Two data notes carried over from the old site,** both worth a look:
UQAM's URL points at `cpu.umontreal.ca`, which belongs to Université de
Montréal; and Université de Montréal's own link is to the École de santé
publique. The PDF itself covers graduate studies across the whole
university, so its `Level` is Institution even though a school hosts it.
