# Weekly releases: following changes on GitHub

In weeks when an institution's public AI guidance changes in a way that
matters, this repository publishes a **GitHub Release**: a dated note of
what changed, with the whole dataset attached as a zip. Quiet weeks publish
nothing.

Releases are listed at
<https://github.com/charlesgedeon/can-uni-ai/releases>.

## Who writes them

Nobody types these. Each release is:

- **published by a bot.** The *Weekly release* workflow
  (`.github/workflows/release.yml`) creates it with the workflow's own token,
  so GitHub shows its author as `github-actions[bot]`.
- **opened with a note saying so.** The first lines of every release say it
  was published automatically, that the changes were found by a script, and
  that the summaries are by Claude, an AI model, and can be wrong.
- **labelled item by item.** Under each change: found by the weekly check
  script, summarized by the model named in `history/reviews.csv`, and
  "Not checked by a person" unless a person has recorded that they checked it.
- **linked to the evidence.** Each change links to the page and to the diff,
  the exact lines removed and added.

## Following along

**Get an email or a GitHub notification for each release**

1. On the [repository page](https://github.com/charlesgedeon/can-uni-ai),
   click **Watch** ▸ **Custom**.
2. Tick **Releases** and click **Apply**.

You'll hear about new releases only, not issues, pull requests or commits.
Whether that arrives by email or only in your GitHub inbox follows your own
settings at github.com ▸ Settings ▸ Notifications ▸ *Watching*.

**Use a feed reader (no GitHub account needed)**

GitHub publishes an Atom feed of the releases:

```
https://github.com/charlesgedeon/can-uni-ai/releases.atom
```

Paste it into any feed reader (Feedly, Inoreader, NetNewsWire, Thunderbird,
Slack's /feed, and so on). Each entry carries the full release note.

Once the website's Updates page is live, it has its own RSS feed at
`https://canuniai.ca/updates.xml`, built from the same files. The two say the
same things; the release feed also links the data snapshot.

## What's in a release

| Part | What it is |
|---|---|
| Tag | `updates-YYYY-MM-DD`, the date of the weekly check that found the changes. That's when a change was **detected**, not when the institution made it. |
| Title | e.g. "Dec 9, 2026: 4 changes to AI guidance at 4 institutions" |
| What changed | Every change from that check that the review called substantive: institution, kind of change, the summary, links, and where each part came from |
| Also this week | Counts of small edits, changes not yet reviewed, and newly followed pages |
| `can-uni-ai-data-YYYY-MM-DD.zip` | `data/`, `history/` (with diffs), `datapackage.json`, `CITATION.cff` and `LICENSE.md` as of the commit that triggered the release |

Every release also gets a git tag, so the exact state of the repository
that week is always at
`https://github.com/charlesgedeon/can-uni-ai/tree/updates-YYYY-MM-DD`.

## When a release is published

```
Monday 11:00 UTC   Weekly check finds changed pages        (script, no AI)
Monday ~13:10 UTC  Claude reviews them, opens a pull request (summaries)
whenever           A person merges that pull request
right after        Weekly release publishes the release    (bot)
```

The workflow runs whenever `history/reviews.csv` changes on `main`. It
looks for check dates that have at least one substantive change and no
release yet, and publishes one release per date, oldest first. So it never
publishes summaries that haven't been merged, it never publishes the same
week twice, and if a run fails, the next one catches up.

The release names the pull request that brought the summaries in and who
merged it. Merging lets the summaries into the dataset; it isn't a
line-by-line check, and the release says so.

## Running it by hand, and debugging

- **Preview without publishing:** Actions ▸ *Weekly release* ▸ *Run workflow*,
  tick *dry run*. Each week's notes appear in the run summary.
- **Locally:**
  ```
  node tools/build-release.js --dates            # weeks worth a release
  node tools/build-release.js 2026-12-09 /tmp/r  # writes /tmp/r/title.txt and notes.md
  ```
- **Re-publish a week** (to fix its notes): delete the release *and* its tag
  (`updates-YYYY-MM-DD`) on GitHub, then run the workflow. It publishes the
  week again from the current `main`, with today's data snapshot.
- **A week didn't get a release:** check that its changes have rows in
  `history/reviews.csv` with `Status` = `ok` and `Substantive` = `Yes`.
- **Nothing ran:** releases start from a push to `main` that touches
  `history/reviews.csv`. If reviews are ever committed straight to `main` by
  the API-key review step in `weekly-check.yml`, that push won't start this
  workflow (GitHub doesn't chain workflows on the default token). That's on
  purpose: summaries go out only after a person merges them. Run it by hand
  if you want those published.

## Optional: a DOI for each release (Zenodo)

Not set up. If you want a citable DOI for each weekly snapshot, Zenodo can
archive every GitHub release automatically, free:

1. Sign in at <https://zenodo.org> with GitHub.
2. Account ▸ **GitHub**, find `can-uni-ai`, and switch it on.
3. From the next release on, Zenodo stores a copy and mints a DOI. There's
   also one "concept" DOI that always points to the newest version; it can
   go in `CITATION.cff` and the README badge.

Zenodo takes the title and authors from `CITATION.cff` and copies the
release notes, so the "published automatically" line travels with each
archived version.
