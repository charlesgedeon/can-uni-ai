# Notes for AI agents working on this repository

## Voice and authorship

- Only text Charlie typed by hand may be written as "I" or in Charlie's voice.
  Anything an agent writes (site copy, insights, release notes, summaries,
  PR descriptions that end up on the site) is written in the third person,
  for example "Charlie spot-checks…" or "Claude summarized…".
- Say who did what. Label agent-written or automated output as such
  ("Written by Claude", "Found by the weekly check script", "Not checked by a
  person"). Only say "checked by Charlie" when Charlie actually checked it.
- Use Charlie's name rather than pronouns when referring to Charlie.
- Automated posts (GitHub releases, scheduled PRs) come from a bot account
  and say they are automatic in their first line.
- When Charlie says they checked a source by hand (for example by sending a
  screenshot or PDF in chat), record it: fill `Checked By` = `Charlie` and
  `Checked On` = the date in `history/reviews.csv` for that change, or the
  existing `Checked` date in `data/tags.csv`. Never fill these from a merge or
  approval alone. Charlie never has to click or toggle anything for this.
