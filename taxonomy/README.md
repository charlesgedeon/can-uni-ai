# Policy tagging (December 2026)

Tags each institution in `data/` against 16 yes/no tags. See the project doc
"Taxonomies for tagging Canadian university AI policies" for the tag set and why.

- `pages.csv` / `pages/` — extra teaching-centre pages read for tagging, fetched by
  `.github/workflows/taxonomy-pages.yml` (branch-only). `reports/pages/` holds the directory pages.
- `extract.py` — finds candidate quotes per tag with English and French patterns.
- `decisions.py` — the hand review: which candidate quote was accepted or rejected for each institution.
- `run.py` — runs extract.py over every institution and saves `cands.json`.
- `build.py` — writes `tags-2026-12.csv` (one row per institution and tag).

**Yes** means a quote on the institution's own page, linked. **Not found** means not found
on the pages read, not that the institution doesn't do it.
