# Insights changelog

This file records each refresh of the insights on [insights.html](../insights.html).
The site shows only the current version, from `data/insights.csv`. Every earlier
version is archived word for word in [`docs/insights-archive/`](insights-archive/),
one CSV per refresh, named by the date it was last live. Comparing the archives
shows how each topic has moved over time.

**How to refresh:**

1. Copy `data/insights.csv` to `docs/insights-archive/<date>.csv`, where `<date>` is when that version was last current.
2. Edit `data/insights.csv`. Keep each `Insight ID` stable, so the same topic can be followed across archives. New topics get a new ID.
3. Add an entry at the top of this file: what changed for each insight, and the measures you track (counts of institutions and documents).
4. Run `node tools/build-snapshot.js`. On `main` a GitHub Action also does this.

---

## 2026-12-17: Policy labels checked

**Basis:** the 198 resources in `data/resources.csv`. Claude opened each of the 9 documents labelled Policy and recorded its number, approving body, scope and audience. Not checked by a person yet: Charlie is opening four of the pages (Regina, Trinity Western, Acadia History, uOttawa Medicine).
**Previous version:** [`insights-archive/2026-12-17.csv`](insights-archive/2026-12-17.csv)

**Rule now used for "Policy":** a number or a place in the official policy register, a named approving body, and institution-wide reach. Procedures and directives that meet all three count. Department, program and faculty rules are labelled Guidelines even when they call themselves policies.

### Data changes

- R041 uOttawa Faculty of Medicine, R062 Acadia History and Classics, R063 Acadia Law and Society: Policy → Guidelines.
- R060 Regina OPS-080-050: audience Students; Instructors; Staff → Instructors; Staff (the page says "All University employees").
- R138 Université de Montréal Directive 10.70: audience Students; Instructors; Staff → Staff (the directive is for administrative staff).

### Trend markers

| Measure | 3 Dec 2026 | 17 Dec 2026 |
|---|---|---|
| Resources in the directory | 197 | 198 |
| Documents typed as "Policy" | 9 of 197 | 6 of 198 |

### Changes by insight

- **I001 Policy vs guidelines: corrected.** 6 of 198, not 9 of 197. The claim that real policies "mostly govern staff, IT and procurement rather than the classroom" was too strong: three do, Trinity Western and Brandon set rules for courses, and SAIT covers both. Added Brandon's Academic Integrity Policy and uOttawa Medicine, and stated the rule.

---

## 2026-12-03 (evening): Five insights from the policy tags

**Basis:** the 16 tags applied to 75 institutions in `taxonomy/tags-2026-12.csv`, read from the full text of pages in `reports/pages/` and `taxonomy/pages/`. Every quote was checked word for word by script against the fetched text. No existing insight changed, so no archive file was needed. Each new insight adds a "What's working elsewhere" section with international practice.

- **I014 Who gets a say when AI guidance is written?: new.** 11 of 75 say students or the community were consulted, through working groups (Laval, OCAD, Saint Mary's), campus surveys (Trent, Cape Breton, Carleton, Concordia, Brock) and consultation that changed the rules (Mount Royal, McGill).
- **I015 Who trains the instructors, and who trains the students?: new.** 21 offer instructor training, 22 offer student AI literacy, and 14 do both.
- **I016 Living documents: new.** 19 commit to reviewing their guidance. UQTR updates every term, Laval each spring, and Trinity Western's policy names a 2029 review date.
- **I017 Who shares their AI guidance openly?: new.** 13 openly license guidance, five of them in Québec.
- **I018 Who covers all four?: new.** Brock, Carleton, Concordia, Mount Royal and Saint Mary's show evidence on students, assessment, instructor support and structure.

The five are ordered after the existing insights.

## 2026-12-03 (later): Four contradictions added

**Basis:** the full text of 188 fetched pages in `reports/pages/`, compared side by side on specific questions instead of tallied by theme. Every quote was checked word for word by script against the fetched text. No existing insight changed, so no archive file was needed.

- **I010 The silent syllabus: new.** York allows documented AI use when the syllabus is silent. TMU, Capilano, UFV and ÉTS forbid it, uOttawa (Medicine, graduate) treats it like peer help, and McGill sets no default. UNBC gives both answers on one page.
- **I011 Is Grammarly AI?: new.** It is exempt at Calgary (graduate) and Carleton, possible misconduct at TMU, an automatic zero in a Lethbridge sample statement, and both at once on Regina's page.
- **I012 Can AI help grade?: new.** Positions range from "a grade is a human decision" (Guelph) and "advised not to" (TMU, UQAM) to "you can be supported by AI" (USask) and "give better feedback" (Saint Mary's).
- **I013 Can students say no to AI?: new.** Brock, Carleton and UFV support opting out, while UNBC asks for a reason and UPEI leaves it to the instructor.

The four new insights are ordered first on the page.

**Considered and left out:** "same act, different offence" (Queen's vs UFV on contract cheating). On a second look, both treat unauthorized use as misconduct and only name it differently.

---

## 2026-12-03: December refresh

**Basis:** the 197 resources in `data/resources.csv` (61 from July plus 136 added in
the December 2026 scan). The full text of each page was fetched on 3 Dec 2026, and
190 were readable. Every example cited was checked against that text.
Drafted by Claude and reviewed by Charlie.
**Previous version:** [`insights-archive/2026-07-31.csv`](insights-archive/2026-07-31.csv)

### Trend markers

| Measure | July 2026 | December 2026 |
|---|---|---|
| Resources in the directory | 61 | 197 |
| Institutions with at least one resource | 61 | 75 |
| Documents typed as "Policy" | 4 cited (not all real policies) | 9 of 197 |
| Institutions mentioning AI's environmental cost | "a small subset" (6 cited) | more than 20 |
| Institutions addressing Indigenous data sovereignty | "a small number" (6 cited) | ~15 |
| Institutions discouraging or banning AI detectors | not tracked (McGill cited) | nearly 20 |
| Institutions addressing agentic AI | 0 | 7 |

### Changes by insight

- **I001 Policy vs guidelines: rewritten.** The main claim still holds: very few call it a policy. But the July examples (MacEwan, Western, SFU) weren't policies, and two links had died. The new version cites real policies: Regina OPS-080-050, Laurier 9.6, SAIT AD.2.15.3 and UdeM Directive 10.70. They mostly govern staff, IT and procurement. It also covers Trinity Western's Senate teaching policy, department-level policies, and the new "framework" and *balises* labels.
- **I002 Who writes the guidance: refreshed.** Replaced authorship that ChatGPT inferred from URL patterns with counts from the directory's Issued By field. Added senates, boards and IT services.
- **I003 Environment: main claim reversed.** "Most universities barely mention it" became "more than 20 institutions do". Added Quebec's *sobriété numérique* (UQAM, UQAT, Sherbrooke, INRS, UQAR), Cape Breton's employee expectation, SFU, Windsor, Laurier and Guelph. Kept UNB, KPU, UBC, Concordia and UPEI.
- **I004 Consciousness: examples replaced.** Dropped Winnipeg (page gone), and Queen's, Western and McGill (claims no longer found on their pages). Added BCIT, UQAM, Université de Montréal and MacEwan, plus a new section on the vocabulary universities now question. Kept VIU and Capilano.
- **I005 Indigenous data sovereignty: main claim updated.** It went from "a small number" to about 15 institutions. Added SFU, Manitoba, Alberta, OCAD U, Cape Breton, UNBC and Mount Allison. Kept KPU, Concordia, UBC, Saint Mary's and NSCAD.
- **I006 Mental health: citations fixed.** Removed claims not found on current pages: Ontario Tech's "arms race" (now credited to UNBC, where the phrase appears), Queen's distress guidance, Laurier's temporality reading, Saint Mary's writing confidence, and Regina (page gone). Added UQAR and Carleton, which now name mental health outright.
- **I007 AI detectors: new.**
- **I008 Agentic AI: new.**
- **I009 From teaching tips to institutional frameworks: new.**

All insights now carry one disclosure that names the refresh date and links here.
They replace the earlier NotebookLM and ChatGPT disclosures, which are kept in the archive.

---

## 2026-07-31: First published set

Six insights (I001–I006), drafted with NotebookLM and ChatGPT 5.2.
Archived as [`insights-archive/2026-07-31.csv`](insights-archive/2026-07-31.csv).
