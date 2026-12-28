# How the weekly update works

This page explains, step by step, how campusaimonitor.ca stays current: what runs
each week, who or what does each step, where the evidence for each step is
kept, and what a person approves. Written by Claude for the project; Charlie
decides what is published.

```mermaid
flowchart TD
    A["1. Monday 11:00 UTC: weekly check<br/>(code, no AI)<br/>opens every page, saves its text, logs changes and broken links"]
    B["2. Monday ~13:10 UTC: AI review<br/>(Claude, scheduled task)<br/>judges each changed page, proposes tags with exact quotes"]
    C["3. Automatic checks<br/>(code)<br/>quotes must match the saved page; data must validate"]
    D["4. One checklist on the Weekly check issue<br/>(one @mention to Charlie)<br/>a box per tag and per broken or moved link, then Done"]
    E{"5. Charlie ticks boxes,<br/>then Done"}
    F["6. Apply and publish<br/>(weekly-approvals workflow)<br/>records every yes and no, updates the data, merges the review"]
    H["7. Weekly release<br/>(bot account, labelled automatic)"]
    A --> B --> C --> D --> E
    E -- "Done ticked" --> F --> H
    E -- "box left unticked" --> X["Declined: recorded as Reject,<br/>never reaches the site"]
```

## The steps

| Step | Who or what | What it does | Evidence kept |
|---|---|---|---|
| 1. Weekly check | `.github/workflows/weekly-check.yml`, `tools/check-links.js` (code, no AI) | Opens every URL in `data/resources.csv`, saves the main text, compares it with last week's, and notes pages that broke, moved or could not be read. It also notes each page's headings and its closed tabs and accordions, so a quote can be found again. It updates the description of the **Weekly check** issue and notifies no one. | `reports/pages/` (saved text), `history/changes.csv`, `history/diffs/` (lines removed and added), `reports/link-check.csv`, `reports/page-sections.json` |
| 2. AI review | Scheduled Claude task following `tools/weekly-review-task.md` | Reads each changed page's diff and saved text (never the live page) and records whether the change is substantive, what kind it is, who is speaking, a short summary, and tags the page supports with a quote. Opens a pull request with the results. | `history/reviews.csv` (labelled with the model; not checked by a person), `history/tag-proposals.csv`, `reports/review.md` |
| 3. Automatic checks | `tools/review_changes.py --import`, `tools/validate-data.js`, the Validate data workflow | Drops any quote that is not found word for word on the saved page. Checks every CSV against `datapackage.json`. | `Quote Found On Page` column; workflow logs |
| 4. Checklist | `tools/approvals.py comment`, posted by the AI review task | One comment on the Weekly check issue, the only notification of the week. Each quote comes with a **Where** note: the tab or accordion to open and the nearest heading. One box per tag suggestion and per link that newly broke (hide the page) or moved (point to the new address). Pages the check could not read are only counted. | The comment itself, which keeps its edit history |
| 5. Approval | Charlie | Ticks a box to approve an item; leaves it unticked to decline. Nothing happens until **Done** is ticked, so a box ticked by mistake can be unticked first. | Who ticked is checked by the workflow (it runs only for the repository owner) |
| 6. Apply and publish | `.github/workflows/weekly-approvals.yml` | Records each decision (`Accept` or `Reject`, with a link to the comment) in `history/tag-proposals.csv`, adds accepted tags to `data/tags.csv`, applies ticked link fixes to `data/resources.csv`, validates the data, merges the review pull request and replies on the issue with what changed. A tick is recorded as approval, never as "Checked By". | `history/tag-proposals.csv` (Decision, Decision Note), git history, the reply comment |
| 7. Weekly release | The same workflow, as `github-actions[bot]` | Rebuilds the data snapshot, then publishes a GitHub release named "Weekly check, <date>" whose first line says it is automatic, listing what was applied and the changes that matter. | Releases page, tag `week-<date>` |

## Larger data reviews

When many changes come at once (new pages, or a recheck of existing tags), they are
listed one per row in `corroboration/changes-<date>.csv`, each with its source, quote
and the date the quote was confirmed on the university's page. The checklist then has
one box per group instead of one per item, and works the same way: nothing is applied
until **Done** is ticked, and each row records the decision. Pages found through other
projects are leads only, and are added only after this project has read them on the
university's own site. `data/provenance.csv` shows who found each document and tag,
when it was last scanned and when its quote was last confirmed.

## Mistakes and corrections

- Before **Done**: untick the box.
- After **Done**: the reverse change is offered as a box in the next week's
  checklist (for example, pointing a link back), and published summaries
  later found wrong go into `history/corrections.csv` with what was wrong,
  how it was checked and who corrected it.

## Known limits

- The **Where** notes are worked out by code from each page's HTML. A tab or
  accordion built only by JavaScript is not recognised, and PDFs and pages
  outside the weekly check get no note.
- Changes are dated when the weekly check finds them, not when the
  institution made them.
- Summaries and tag suggestions are written by Claude from the saved text and
  are not checked by a person unless a record says `Checked By` = Charlie.
  Approving a tag means Charlie accepted the suggestion and its quote.
- Some sites block automated visitors (for example UBC's browser check).
  Those pages are counted as unreadable and keep their last saved text until
  the check can read them again.

See `docs/pipeline.md` for the technical details of each script.
