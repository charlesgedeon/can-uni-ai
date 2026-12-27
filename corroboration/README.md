# Data review, December 27, 2026

Written by Claude. Not checked by a person unless a record says `Checked By` = Charlie.

A one-time check of the whole dataset against the universities' own pages, and the
place where larger batches of data changes are proposed before Charlie approves them.

| File | What it is | Made by |
|---|---|---|
| `tracker-candidates-2026-12-24.csv` | Pages found through [University AI Policy Tracker](https://eduaipolicy.org) (Sam Song, CC BY 4.0). Leads only. | Claude |
| `pages.csv` | 186 pages to read, and why | Claude |
| `read-pages.js`, `pages/`, `read-log.csv` | The reader, the text it saved with the date, and one result per page (171 read, 15 not) | code, run by `.github/workflows/corroboration.yml` |
| `build.py` | Claude's judgement on each item, with code that stops if a quote is not on the saved page | Claude; quotes checked by code |
| `changes-2026-12-27.csv` | Every proposed change, one per row: old quote, new quote, reason, who found it, when it was confirmed. `Decision` is filled when Charlie ticks. | code, from `build.py` |

`data/provenance.csv` (written by `tools/provenance.py`, refreshed by the weekly check)
then says, for every document and every yes, who found it, when this project last
read the page, and when the quote was last found there.

## Rules

- **A tracker record is a lead, never evidence.** A page is proposed only after this
  project's reader has opened it on the university's site. The tracker's dates and
  quotes are not used.
- **The latest reading wins.** If a page was read twice, the later text counts.
- **"Detectors discouraged"** needs the page to tell people not to use or rely on
  detectors, or to say the university does not support or allow them. Doubts about
  accuracy, "not as sole evidence", or "not switched on yet" are not enough.

## Known limits

- One AI model made the judgements. The detector positions were read twice, by two
  separate Claude sessions, which is not the same as a second person.
- 15 pages could not be read (blocked, sign-in, script-only or down). They are in `read-log.csv`.
- 66 "Student-facing guidance" yeses rest on a document's listed audience, not a quote.
- `build.py` compares with the data as it was before approval, so it is not meant to be run again afterwards.
