# Which documents are policies? (screen of 17 December 2026)

Written by Claude. Not checked by a person yet: Charlie plans to open four of
the pages (Regina, Trinity Western, Acadia History, uOttawa Medicine) before
the result is posted.

**Result:** 6 of the 198 resources in `data/resources.csv` are institution-wide
policies, at 6 of the 75 institutions. 192 are not.

## What counts as a policy

A resource is labelled `Policy` only if its own text shows all three:

1. **Formal instrument.** It has a policy, procedure or directive number, or it
   says it sits in the institution's official policy register.
2. **Approver.** It names who approved it: a Board of Governors, a Senate, a
   President, or an executive committee such as a Comité de direction.
3. **Reach.** It applies to the whole institution, not to one department,
   program or faculty.

What a document calls itself doesn't decide anything. A department page titled
"policy" fails test 3, and a numbered directive passes. A guide approved by a
Senate but without a number or a place in a register fails test 1. These are
listed in the decisions file, so a reader who prefers a looser rule can recount.

## How the screen was done

1. **Saved text.** The weekly link check (`tools/check-links.js`) saves the text
   of every resource to `reports/pages/<Resource ID>.txt`, with its fetch date
   in the header. 193 of the 198 have saved text. The other 5 refused the
   automated fetch (HTTP 403, or 202 with no content).
2. **Pattern screen, no AI.** `tools/screen-policies.py` searches each saved
   text for numbers (`Number: OPS-080-050`, `Procedure AD.2.15.3`), register
   wording (`Recueil officiel`, `official version of this policy`), approval
   wording (`Approved by`, `Approving Body`, `Senate Approved`, `Adoption`,
   `Délibération`) and review dates, in English and French. It also flags
   every title containing policy, directive, procedure or règlement, and every
   resource already labelled Policy. Output:
   [`screen-2026-12-17.csv`](screen-2026-12-17.csv), one row per resource,
   with the first matching line for each signal. 32 resources were flagged.
3. **Reading.** Claude read each flagged page against the three tests and
   recorded the decision, the number, the approver, the reach and a quote:
   [`decisions-2026-12-17.csv`](decisions-2026-12-17.csv). Most flags were
   false matches, such as "approved" referring to approved software, and each
   is explained.
4. **Quote check.** `python3 tools/screen-policies.py --verify 2026-12-17`
   confirms every quote in the decisions file appears word for word in the
   saved text. All 15 do.

The search did not rely on the word "policy". 99 of the 162 unflagged pages
mention "policy", almost always to point to another policy (such as an academic
integrity policy). That is why the word alone was not used as a signal.

## Re-run it

```
python3 tools/screen-policies.py 2026-12-17
python3 tools/screen-policies.py --verify 2026-12-17
```

The screen is deterministic. The same saved text gives the same flags.

## Known limits

- **Only documents in the directory were screened.** A policy that exists but
  was never added to the directory is not counted. The count is "6 of the 198
  documents in the directory", not "6 Canadian institutions have a policy".
- **The pattern screen can miss things.** A policy whose page shows no number,
  approver or register wording, and has no policy word in its title, would
  not be flagged. The 162 unflagged rows can be read in the screen file.
- **5 resources have no saved text.** R007 Emily Carr was read live on
  17 December: it calls itself guidelines and names no number or approver.
  R009, R018, R028 and R198 were judged from title and type only.
- **Saved text dates from 4 to 14 December** (157 of the 193 from 14 December). A page may have changed since.
  The weekly link check reports changes.
- **Judgement calls.** Brandon's Academic Integrity Policy passes all three
  tests but is about academic integrity in general, with an AI section.
  Counting only AI-specific policies gives 5. SAIT's document is a procedure
  and Montréal's is a directive; both pass the tests.
- **Who decided.** The decisions are Claude's reading. Rows say "Claude (not
  checked by a person)" until someone checks them.
