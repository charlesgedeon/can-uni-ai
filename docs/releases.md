# Weekly releases: following changes on GitHub

Each week, after Charlie ticks **Done** on the weekly checklist, this
repository publishes a **GitHub Release** named "Weekly check, <date>": what
was applied, the changes that matter, and the whole dataset attached as a
zip. The full loop is in [`WORKFLOW.md`](../WORKFLOW.md) (step 7).

Releases are listed at
<https://github.com/charlesgedeon/can-uni-ai/releases>.

## Who writes them

Nobody types these. Each release is:

- **published by a bot.** The *Weekly approvals* workflow
  (`.github/workflows/weekly-approvals.yml`) creates it with the workflow's
  own token, so GitHub shows its author as `github-actions[bot]`.
- **opened with a line saying so.** It says the release is automatic, that
  the summaries and tag suggestions are Claude's and were not checked by a
  person, and that Charlie approved only the items listed under "Applied".
- **linked to the evidence.** Every change is on the
  [Updates page](https://canuniai.ca/updates.html), with the exact words that
  changed and who found, summarized and checked it.

## Following along

**Get a notification for each release**

1. On the [repository page](https://github.com/charlesgedeon/can-uni-ai),
   click **Watch** ▸ **Custom**.
2. Tick **Releases** and click **Apply**.

You'll hear about new releases only, not issues, pull requests or commits.
Whether that arrives by email follows your own settings at github.com ▸
Settings ▸ Notifications ▸ *Watching*.

**Use a feed reader (no GitHub account needed)**

```
https://github.com/charlesgedeon/can-uni-ai/releases.atom
```

Paste it into any feed reader. Each entry carries the full release note.
The website has its own feed, `https://canuniai.ca/updates.xml`, built from
the same files: it suits people who follow the site, and the release feed
suits people who reuse the data.

## What's in a release

| Part | What it is |
|---|---|
| Tag | `week-YYYY-MM-DD`, the date of the review. A change's date is when it was **detected**, not when the institution made it. |
| Applied | The tags and link fixes Charlie ticked |
| Changes that matter | From `reports/review.md`: Claude's summaries of the substantive changes |
| `can-uni-ai-data-YYYY-MM-DD.zip` | `data/`, `history/` (with diffs), `datapackage.json`, `CITATION.cff` and `LICENSE.md` as of the release |

The tag also pins the repository's exact state that week:
`https://github.com/charlesgedeon/can-uni-ai/tree/week-YYYY-MM-DD`.

A week is released once. To redo one, delete the release *and* its tag on
GitHub; the next Done for that week publishes it again.

## Optional: a DOI for each release (Zenodo)

Not set up. If you want a citable DOI for each weekly snapshot, Zenodo can
archive every GitHub release automatically, free:

1. Sign in at <https://zenodo.org> with GitHub.
2. Account ▸ **GitHub**, find `can-uni-ai`, and switch it on.
3. From the next release on, Zenodo stores a copy and mints a DOI. There's
   also one "concept" DOI that always points to the newest version; it can
   go in `CITATION.cff` and a README badge.

Zenodo takes the title and authors from `CITATION.cff` and copies the
release notes, so the "automatic" line travels with each archived version.
