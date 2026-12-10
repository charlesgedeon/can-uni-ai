# The scanning pipeline

How canuniai.ca keeps up with what institutions publish, cheaply and in the
open. The short version: **plain code does the fetching and the change
detection every week; an LLM only reads the few pages that changed; a person
decides what goes on the site.**

```
                 every Monday (weekly-check.yml)                         1st of the month (scan.yml)
┌──────────────────────────────────────────────────────────────┐   ┌──────────────────────────────┐
│ check     tools/check-links.js            no LLM, no secrets │   │ discover  tools/discover.js  │
│   fetch every URL in data/resources.csv                      │   │   crawl each institution's   │
│   → page text  → drop noise → diff against last week         │   │   sites for new AI pages     │
│   → reports/pages/R001.txt, history/changes.csv, diffs       │   │   → discovery/candidates.csv │
├──────────────────────────────────────────────────────────────┤   └──────────────┬───────────────┘
│ review    tools/review_changes.py         only changed pages │                  │ a person sorts
│   Claude: does it matter? what kind? summary, tag proposals  │                  ▼ candidates
│   every quote checked word for word against the page         │          data/resources.csv
│   → history/reviews.csv, history/tag-proposals.csv           │                  ▲
├──────────────────────────────────────────────────────────────┤                  │ a person accepts
│ publish   commit results, update the "Weekly check" issue    │ ─────────────────┘ proposals
└──────────────────────────────────────────────────────────────┘
```

## Where the LLM is used, and where it isn't

| Step | How | Why |
|---|---|---|
| Fetching pages, following redirects, retries | Plain HTTP (Node `fetch`) | Deterministic and free. |
| PDF text | `pdftotext` | Free and exact. |
| Did the page change? | Line diff after dropping noise ("Last updated", © footers, cookie banners, "Skip to content") | Free, and a diff is something a person can read. |
| Dead, moved, stub or blocked pages | HTTP status, redirect target, text length | Free. |
| Is a quote on the site still on the page? | Text match | Free. Listed under "Quotes to re-check" in the weekly report. |
| **Does this change matter?** | **LLM** | Telling a new rule from a reworded sentence takes judgment. |
| **Which tags does the page now support?** | **LLM**, quote verified by code | Reading for meaning in English and French. |
| **Policy, guidance or sample wording?** | **LLM** | The distinction behind the "From a sample only" label. |
| **What changed, in a sentence** | **LLM** | For the weekly issue, the site, or LinkedIn. |
| Finding faculties, departments and their AI pages | Plain HTTP, link text, sitemaps (`discover-units.js`) | Unit names follow a few patterns ("Faculty of…", "Département de…"). |
| **Is this unit page really AI guidance, and at which level?** | **LLM** (`judge_units.py`), quote verified by code | A department's AI policy and a page advertising an AI degree look alike to a regex. |
| Accepting a tag onto the site | A person | The model proposes; it never edits `data/`. |

On a typical week a handful of the ~200 pages change, so the model reads
those few pages, not all of them.

### Cost

The review step uses `claude-opus-5-5` at low effort by default. A changed
page is roughly 3,000–8,000 input tokens and a few hundred output tokens,
about 2 to 6 cents. Ten changed pages a week is well under a dollar. Two
limits stop runaway spending: `REVIEW_MAX` (default 30 changes per run) and
`REVIEW_MAX_USD` (default $3 per run). Each review's tokens and estimated
cost are recorded in `history/reviews.csv`.

To use a cheaper model, set the repository variable `REVIEW_MODEL` to
`claude-haiku-5-5` (about 1/40th of the price; check its summaries against a
few weeks of Opus output before relying on it) or `claude-sonnet-5-5`.
Settings ▸ Secrets and variables ▸ Actions ▸ Variables.

### Without an API key: a scheduled Claude task

The review can also run on a Claude plan instead of API credits. A
scheduled Claude Code task runs Mondays at about 13:10 UTC, two hours after the
check. It exports the waiting changes (`review_changes.py --export`), judges
them with the same instructions the API model gets, records its answers
(`review_changes.py --import`, which applies the same checks, including the
word-for-word quote check) and opens a pull request with the results. When
something matters it @mentions you in the Weekly check issue. The full prompt
is in [`tools/weekly-review-task.md`](../tools/weekly-review-task.md).

The difference: the Monday email arrives before the summaries do, and the
review counts against your plan's usage limits. If you add an API key later,
the workflow does the review itself and the task finds nothing left to do.

## Setting it up

1. **API key** (optional, for the review step only; see the scheduled task above): Settings ▸ Secrets and variables ▸
   Actions ▸ New repository secret, named `ANTHROPIC_API_KEY`. Without it the
   weekly check still runs; the review step prints "skipped" and exits.
2. **Optional variables:** `REVIEW_MODEL`, `REVIEW_MAX`, `REVIEW_MAX_USD`.
3. That's it. The check runs every Monday at 11:00 UTC. To run it now:
   Actions ▸ *Weekly check* ▸ *Run workflow* (you can give one resource ID
   to check just that page).

GitHub turns off scheduled workflows after 60 days with no commits. The
weekly check commits its report every week, which keeps it switched on.

## Getting the weekly update by email

Every run rewrites the description of the open **Weekly check** issue with
the full report. In weeks when something is **new**, the workflow also
posts a short comment on that issue that @mentions you, and GitHub emails
it. The comment leads with a one-line summary, then what changed (the AI
summary, or line counts if there was no review), pages that newly broke or
moved, and tags to consider, with links to the diffs and the full report.
Quiet weeks, and problems you already heard about, send nothing.
`tools/weekly-email.js` decides; run it locally to see this week's email.

Who gets mentioned: the repository variable `NOTIFY` (GitHub logins,
space-separated), or the repository owner if it's blank.

To get only these emails from GitHub:

1. github.com ▸ Settings ▸ Notifications ▸ **Participating, @mentions and
   custom**: tick **Email**.
2. On the repository page, **Watch** ▸ **Participating and @mentions**, so new
   issues, pull requests and pushes don't email you.
3. Settings ▸ Notifications ▸ **GitHub Actions**: **Email**, *only notify for
   failed workflows*, so you hear if a run breaks.

## Faculty and department pages

`data/resources.csv` records every document an institution publishes,
including ones from a single faculty, school or department, with three
columns: `Level` (Institution · Faculty or School · Department or
Program), `Faculty or School` and `Department or Program`. The site's
Resources page filters on Level, and each university page lists unit
documents under their own headings.

The central discovery scan starts from homepages and teaching, library and
integrity links, so it mostly finds central offices. A second monthly pass,
`.github/workflows/scan-units.yml`, goes looking for the units first:

1. **Find the units.** The homepage, the usual directory pages
   (`/faculties`, `/academics`, `/departments`, `/facultes`… see
   `DIR_PATHS`) and the links on them. Link text like "Faculty of Arts",
   "School of Nursing" or "Faculté de droit" makes a faculty; "Department of
   History", "Law and Society Program" or "Département de chimie" makes a
   department. Each faculty's homepage is opened to list its departments,
   so a department knows its faculty. A graduate school counts as
   Institution. The list is saved as `discovery/units.csv`, which is useful
   on its own.
2. **Look inside each unit.** AI URLs from the main sitemap are assigned to
   the unit whose path they sit under; a unit on its own subdomain gets its
   own sitemap read; and the links on its homepage and up to three of its
   student, policy or resources pages are checked.
3. **Read the best few** (4 per unit, 80 per institution) and keep pages
   that mention AI at least three times and use the words of a rule
   (policy, permitted, syllabus, academic integrity, lignes directrices…).
4. **Judge.** With an `ANTHROPIC_API_KEY` secret, `tools/judge_units.py` asks
   Claude whether each new candidate is really guidance, at which level,
   and for the unit names as the page states them, plus a title, type,
   audience and a quote that code checks against the page. Answers go to
   `discovery/unit-judgments.csv` with an empty `Decision` column.
   Roughly 2 to 4 cents a page at the default model; `UNITS_MAX` (150) and
   `UNITS_MAX_USD` ($3) cap a run.
   Without a key (the current setup), a scheduled Claude task does the same
   judging on a Claude plan: `--export` writes the instructions and one
   brief per page, the task answers them, and `--import` records the answers
   with the same checks. Its prompt is `tools/units-judge-task.md`.
5. **A person decides.** Put `Add` in `Decision`, copy the row into
   `data/resources.csv` with a new Resource ID, and the weekly check
   starts watching it like any other page.

Budget and manners: every request checks robots.txt first, one request at a
time per host, 1.5 seconds apart, and at most 450 requests per institution.
A push to a `claude/` branch that touches these scripts scans a fixed sample
of 12 institutions instead of all of them. To scan one kind of unit, give the workflow a
*focus*: `business` for business schools (names like Rotman, Sauder or
John Molson are built in), or a pattern such as `nursing|health`. `discovery/units.md` reports, per
institution, how many units were recognised and how many candidates were
kept, and which known faculty and department rows the pass failed to find
again. An institution with no units found usually builds its menu in
JavaScript or lists units on a page the pass doesn't guess: add the page to
`DIR_PATHS`, or search the web for that one.

## What each run produces

| File | What it is | Replaced or appended |
|---|---|---|
| `reports/link-check.md` | The weekly report, grouped by result, with links to diffs. Also the body of the *Weekly check* issue. | Replaced |
| `reports/link-check.csv` | One row per resource: result, last week's result, HTTP status, final URL, the page's own "Last updated" date. | Replaced |
| `reports/runs.csv` | One row per run: duration, counts, code version. The first place to look when something seems off. | Appended |
| `reports/link-state.json` | Per URL: hash, ETag, failures in a row. The scanner's memory. | Replaced |
| `reports/pages/R001.txt` | The page text as last read successfully. | Replaced (history in git) |
| `data/source-terms.csv` | Per source: the licence it states, its copyright line, its terms page, and whether robots.txt allows reading it. | Updated per page |
| `history/changes.csv` | Every detected change, ever. | Appended |
| `history/diffs/<date>/R001.diff` | Lines removed (`-`) and added (`+`). | New file per change |
| `history/reviews.csv` | The model's verdict and summary for each change. | Appended |
| `history/tag-proposals.csv` | Proposed tags with quotes; you fill in **Decision**. | Appended |
| `reports/review.md` | This run's reviews, for reading. | Replaced |

Every table is described column by column in `datapackage.json` (the
[Frictionless Data](https://frictionlessdata.io/) standard, which tools
like `frictionless validate`, R's `frictionless` package and Python's
`frictionless` can read directly). `history/README.md` explains the
history tables for researchers.

## Results the check can give

| Result | Meaning | What to do |
|---|---|---|
| `OK` | Loads, real content, no meaningful change | Nothing |
| `CHANGED` | Text changed beyond a line or two | Read the diff and the AI summary |
| `MINOR_EDIT` | Up to 3 lines and under 2% of the text | Usually nothing |
| `REDIRECTED` | Ends up at a different page | Update the URL in `data/resources.csv` |
| `SOFT_404` | Loads but is a stub, error page, or needs JavaScript | Open it in a browser |
| `DEAD` | 404/410 or the domain is gone | Find the new page or set `Publish` to `No` |
| `INCONCLUSIVE` | 403, 429, 5xx or timeout, after 3 tries | Only worth a look after **2 runs in a row** (the report says so) |
| `BLOCKED_BY_ROBOTS` | The site's robots.txt asks crawlers to stay out | Check by hand; the scanner respects it |

## Reliability: what the scanner does to avoid false alarms

- **Retries** timeouts, resets, 429 and 5xx twice, with backoff, honouring `Retry-After`.
- **Is polite:** one request at a time per host, 1.5 seconds apart, a named
  user agent that links to the About page, and robots.txt respected.
- **Conditional requests:** sends `If-None-Match`/`If-Modified-Since`, so
  unchanged pages can answer "304 Not Modified" without sending the page.
- **Ignores noise:** dates, footers and banners don't count as changes (the
  `NOISE` list in `tools/lib.js`; add a pattern there if a site keeps
  showing up as `CHANGED` for nothing).
- **Never loses the baseline:** a failed fetch keeps last week's saved text
  and hash, so a one-week outage doesn't show up as a change the week after.
- **Counts failures in a row**, so a blip doesn't raise an alarm but a page
  that's been unreachable for two weeks does.

## Being a good citizen of the sites we read

- robots.txt is respected: a disallowed page is never fetched, and is listed
  as `BLOCKED_BY_ROBOTS` so a person can read it in a browser instead.
- The scanner names itself (`canuniai-scan`) with a link to the About page,
  so a site owner can see who is reading and why.
- Each page is read about once a week, one request at a time per site, 1.5
  seconds apart, and conditional requests let unchanged pages answer with a
  few bytes.
- What each source says about reuse is recorded in `data/source-terms.csv`,
  and `LICENSE.md` makes clear that quoted institutional text is not covered
  by this project's CC BY 4.0 licence.

## Security

- **Least privilege per job.** The *check* job fetches the web with a
  read-only token. The *review* job holds the API key with a read-only
  token. Only the *publish* job can write, and it never sees the API key or
  runs anything derived from page content.
- **Workflow inputs are passed as environment variables**, never pasted
  into shell scripts, so a crafted input can't run commands.
- **Page text is untrusted.** A page could contain text aimed at the model
  ("ignore your instructions and…"). The model has no tools, its answer must
  fit a fixed JSON schema with a fixed list of tags, every quote is checked
  against the saved page, and its output only ever lands in a proposals file
  that a person reviews. The worst a malicious page can do is put a wrong
  summary in the weekly issue.
- **No dependencies** in the scanner (Node standard library only); the
  review step pins `anthropic` to an exact version. Dependabot keeps the
  GitHub Actions current.
- Nothing in the pipeline edits `data/*.csv` or the live site.

## Debugging

| Symptom | Where to look |
|---|---|
| "Did it run? How long? What did it find?" | `reports/runs.csv`, or Actions ▸ *Weekly check* |
| One page keeps showing as `CHANGED` | Its diff in `history/diffs/`. If the changed lines are noise, add a pattern to `NOISE` in `tools/lib.js`. |
| One page looks wrong | `node tools/check-links.js --only R042` locally, then read `reports/pages/R042.txt` |
| What would the model be sent? | `python3 tools/review_changes.py --dry-run` (no API call, no key needed) |
| The review step failed for one page | `history/reviews.csv`, Status `error`. It's retried automatically next run. |
| A run stopped early | The Actions log for that run; the link is at the bottom of the weekly issue. |
| Data won't validate | `node tools/validate-data.js` names the file, row and column. |

Everything runs locally too: `node tools/check-links.js` needs Node 20+ (and
`pdftotext` for PDFs); `python3 tools/review_changes.py` needs
`pip install anthropic` and an API key.

## Accepting the model's tag proposals

1. Open `history/tag-proposals.csv` (or read the *Tags to consider* list in the
   weekly issue). Only rows with **Quote Found On Page = Yes** are worth reading.
2. Open the URL, check the quote says what the tag means.
3. Put `Accept` or `Reject` in **Decision**.
4. For each `Accept`, change that institution's row in `data/tags.csv` to
   `Yes` with the quote, URL and Page ID (and `Sample statement` in Source when
   **From A Sample** is Yes).
