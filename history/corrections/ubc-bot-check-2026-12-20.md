# Four UBC "changes" on 2026-12-20 were a bot-check page

Written by Claude (Claude Code session), 2026-12-20. Not checked by a person.

## What happened

The weekly check that ran on 2026-12-20 (the branch test run merged with PR #22,
row `2026-12-20` in `reports/runs.csv`) fetched four University of British
Columbia pages and got UBC's "Verify your browser" page each time: 641
characters, HTTP 200, title "Browser Verification | UBC Cybersecurity". The
check only recognized bot checks sent with HTTP 202, so it read this page as
the content and logged four changes with almost every line removed:

| Change ID | Resource | Reported |
|---|---|---|
| 2026-12-20-R012 | https://genai.ubc.ca/guidance/principles/ | 69 lines removed, 19 added |
| 2026-12-20-R154 | https://genai.ubc.ca/guidance/teaching-learning-guidelines/guidelines-for-all-uses-of-genai-in-teaching-learning/ | 122 lines removed |
| 2026-12-20-R155 | https://ctlt.ubc.ca/resources/teaching/course-syllabus/developing-generative-ai-syllabus/ | 176 lines removed, 19 added |
| 2026-12-20-R156 | https://academicintegrity.ubc.ca/genai/ | 104 lines removed, 19 added |

None of the four had been reviewed or summarized, so nothing about them had
been published as a change. The same bot page had already shown up in a
branch test run on 2026-12-18 (commit `b95e5b1`, reverted before PR #27 merged).

## What was corrected

The run is now recorded the way the fixed check (PR #29, `BOT_CHECK` in
`tools/check-links.js`) records a bot check: INCONCLUSIVE, with the saved
text and baseline unchanged.

- `history/changes.csv`: the four rows above removed, along with their diff
  files in `history/diffs/2026-12-20/`.
- `reports/pages/R012.txt`, `R154.txt`, `R155.txt`, `R156.txt`: restored to the
  last good read (commit `2b13e63`).
- `reports/link-state.json`: those four URLs restored to their last good
  baseline, with result INCONCLUSIVE and the failure counted.
- `data/source-terms.csv`: those four rows restored, because the licence and
  copyright fields had been read from the bot page.
- `reports/link-check.csv`, `reports/link-check.md`, `reports/runs.csv`: the
  four moved from CHANGED to INCONCLUSIVE. The run's counts now read
  CHANGED 3 (was 7), INCONCLUSIVE 12 (was 8), changes logged 8 (was 12).
  The "Quotes to re-check" entries for R012 and R155 were removed, since
  they compared quotes against the bot page.

## How to check

- The original records are in git: `git show ecac7fd:history/changes.csv`,
  `git show ecac7fd:history/diffs/2026-12-20/R154.diff`, and
  `git show ecac7fd:reports/pages/R154.txt` (the bot page itself).
- The bot page text is identical across the four resources, and its title is
  "Browser Verification | UBC Cybersecurity".
- Whether UBC's pages actually changed is unknown until a read gets past the
  bot check. They are INCONCLUSIVE, which `reports/link-check.md` asks a
  person to check by hand once they fail two runs in a row.
