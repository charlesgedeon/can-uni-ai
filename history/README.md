# Page history

A week-by-week record of how Canadian post-secondary institutions' public
pages about generative AI change. Written by the weekly check
(`tools/check-links.js`) and the review step (`tools/review_changes.py`);
see `docs/pipeline.md` for how. Column definitions are in
`datapackage.json` at the repo root.

| File | One row per | Written by |
|---|---|---|
| `changes.csv` | detected change to a page | code (no LLM) |
| `diffs/<date>/<Resource ID>.diff` | change: the lines removed (`-`) and added (`+`) | code |
| `reviews.csv` | reviewed change: substantive or not, kind of change, page voice, summary | Claude, unverified |
| `milestones.csv` | change found before weekly checks began, worked out by hand from git history | a person |
| `tag-proposals.csv` | tag a changed page seems to support, with a quote | Claude; quotes checked by code; Decision by a person |
| `corrections.csv` | published summary later found wrong: the corrected summary, what was wrong, how it was checked, evidence | whoever made the correction (named in the row) |
| `corrections/` | evidence for corrections: `truncation-recheck.md` (code, `tools/recheck-truncated-diffs.js`) and notes on records removed or fixed, such as `ubc-bot-check-2026-12-20.md` | code, or whoever made the correction (named in the file) |

## Things to know before using it

- **A change's date is when it was detected**, not when the institution made
  it. Checks run weekly, so a change happened at some point since the
  previous check (the diff file names both dates).
- **"Changed" ignores noise.** Lines such as "Last updated …", copyright
  footers and cookie banners are dropped before comparing, so a page whose
  only change is its date doesn't appear. The list is `NOISE` in
  `tools/lib.js`.
- **Text, not layout.** What's compared is the main text of the page
  (navigation, headers and footers removed; first 15 pages of a PDF), saved
  in `reports/pages/`. Full earlier versions of that text are in this
  repository's git history: `git log -p reports/pages/R042.txt`.
- **Coverage follows `data/resources.csv`.** A page enters the history when it's
  added there (Kind `FIRST_SEEN`). Pages that failed to load in a given week
  have no row that week; see `reports/link-check.csv` and `reports/runs.csv`.
- **The model's columns are its reading, not fact.** `reviews.csv` and
  `tag-proposals.csv` record which model answered. Use the diff when it
  matters. Only tags a person accepted reach `data/tags.csv`.
- **`Checked By` / `Checked On` in `reviews.csv` mean a person opened the
  source and confirmed the summary.** They stay empty otherwise, and the site's
  footer says entries are unchecked unless marked. Merging the weekly review PR approves
  the batch to go live; it does not fill these columns.
- **Corrections are added, never edited in.** A wrong summary keeps its
  row in `reviews.csv`; `corrections.csv` holds the fix, and the Updates
  page and RSS feed show the corrected summary, the correction note and
  the original wording. A correction also gets its own RSS item.
- **Until 2026-12-17 the saved text was cut at 20,000 characters.** On long
  pages that could make lines at the end look removed or added when they
  had only crossed the cut (TMU, 2026-12-14, now corrected). The check now
  keeps the whole page and, when a read is cut off, sets aside changes at
  the very end instead of reporting them. `tools/recheck-truncated-diffs.js`
  re-runs every past diff that touched the old cap; its output is in
  `corrections/truncation-recheck.md`.
- Tracking started on 2026-12-09. Earlier snapshots of the page text exist in
  git from 2026-12-04.

## Joining

`Resource ID` joins to `data/resources.csv`; `Institution` joins to
`data/institutions.csv`; `Change ID` joins `changes.csv`, `reviews.csv` and
`tag-proposals.csv`.

## On the site

`updates.html` shows this history week by week: changes a review called
substantive are listed with a headline, the key wording that
changed (`Line Removed`, `Line Added`, checked by code against the diff), the
AI summary and the diff; small edits
are counted, and `milestones.csv` fills in what came before 2026-12-09.
The homepage lists the six latest changes and the state of the last check. `updates.xml` is the RSS feed, built by `tools/build-feed.js`.
The reviews dated 2026-12-10 were written by Claude in a Claude Code
session, before the API key was set up; their Model column says so.
