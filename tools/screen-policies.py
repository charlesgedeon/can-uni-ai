#!/usr/bin/env python3
"""Screen every resource for signs that it is a formal policy.

Plain pattern matching, no LLM. Reads data/resources.csv and the saved page
text in reports/pages/<Resource ID>.txt, and writes one row per resource to
reports/policy-screen/screen-<date>.csv with the first line that matched each
signal, so anyone can open the saved text (or the live page) and check it.

A row is flagged for reading when it shows a formal-instrument signal or an
approval signal. Flagging is deliberately loose: a person or model then reads
each flagged page and records a decision in decisions-<date>.csv.

Usage:
  python3 tools/screen-policies.py [YYYY-MM-DD]           write the screen
  python3 tools/screen-policies.py --verify YYYY-MM-DD    check that every quote in
      decisions-<date>.csv appears word for word in the saved page text
"""
import csv, os, re, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else datetime.date.today().isoformat()

# Each signal: name -> regex (case-insensitive). English and French.
SIGNALS = {
    # The document is a numbered instrument or sits in an official register.
    "number": r"\b(policy|procedure|directive|politique|r[eè]glement|proc[eé]dure)\s*(no\.?|number|num[eé]ro|#)\s*[:\-]?\s*[A-Z0-9]"
              r"|^\s*(number|num[eé]ro|policy number|policy no\.?)\s*:\s*\S"
              r"|\b(policy|procedure|directive|politique)\s+[A-Z]{0,4}[\-\.\s]?\d{1,3}([\.\-]\d{1,3}){1,3}\b",
    "register": r"recueil officiel|policy (library|register|repository|manual)|official (version|copy) of this (policy|document)"
                r"|official controlled version|policies and procedures (manual|library)|r[eè]glements,? directives,? politiques",
    # The document names who approved it.
    "approver": r"approv(ed|ing) (by|body|authority)|approving (body|authority)|approval (date|history|authority)"
                r"|senate approved|approved:\s*$|board of governors approv|adopt[eé] (par|le)|^\s*adoption\b|d[eé]lib[eé]ration"
                r"|r[eé]solution (du|de la) (conseil|commission)|senate motion",
    "dates": r"effective date|date effective|original approval date|next review date|date of (next|most recent) review"
             r"|entr[eé]e en vigueur|date d.adoption",
    # The document calls itself a policy (title or body).
    "self_named": r"\b(this|the|our)\s+(policy|directive|procedure|politique|r[eè]glement)\b",
    "title_policy": None,  # filled from the title below
}
FLAG = ("number", "register", "approver")

def first_hit(rx, text):
    for line in text.splitlines():
        if re.search(rx, line, re.I | re.M):
            return line.strip()[:240]
    return ""

def main():
    res = list(csv.DictReader(open(os.path.join(ROOT, "data/resources.csv"), encoding="utf-8")))
    out_path = os.path.join(ROOT, f"reports/policy-screen/screen-{DATE}.csv")
    cols = ["Resource ID", "Institution", "Resource Title", "URL", "Document Type", "Saved text",
            "Fetched", "Words"] + [f"Signal: {k}" for k in SIGNALS] + ["Flagged"]
    n_flag = 0
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in res:
            rid = r["Resource ID"]
            p = os.path.join(ROOT, f"reports/pages/{rid}.txt")
            if not os.path.exists(p):
                w.writerow([rid, r["Institution"], r["Resource Title"], r["URL"], r["Document Type"],
                            "missing", "", 0] + [""] * len(SIGNALS) + ["no saved text"])
                continue
            raw = open(p, encoding="utf-8").read()
            head, _, body = raw.partition("\n\n")
            fetched = (re.search(r"^Fetched: (.*)$", head, re.M) or [None, ""])[1]
            hits = {}
            for k, rx in SIGNALS.items():
                if k == "title_policy":
                    t = r["Resource Title"]
                    hits[k] = t if re.search(r"\b(polic(y|ies)|politiques?|directives?|procedures?|proc[eé]dures?|r[eè]glements?)\b", t, re.I) else ""
                else:
                    hits[k] = first_hit(rx, body)
            flagged = any(hits[k] for k in FLAG) or bool(hits["title_policy"]) or r["Document Type"] == "Policy"
            n_flag += flagged
            w.writerow([rid, r["Institution"], r["Resource Title"], r["URL"], r["Document Type"],
                        f"reports/pages/{rid}.txt", fetched, len(body.split())]
                       + [hits[k] for k in SIGNALS] + ["yes" if flagged else ""])
    print(f"{len(res)} resources, {n_flag} flagged -> {os.path.relpath(out_path, ROOT)}")

def verify(date):
    path = os.path.join(ROOT, f"reports/policy-screen/decisions-{date}.csv")
    bad = 0
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    for r in rows:
        quote = r["Quote from saved text"].strip()
        if not quote:
            continue
        text = open(os.path.join(ROOT, f"reports/pages/{r['Resource ID']}.txt"), encoding="utf-8").read()
        if re.sub(r"\s+", " ", quote) not in re.sub(r"\s+", " ", text):
            bad += 1
            print(f"NOT FOUND {r['Resource ID']}: {quote[:80]}")
    n = sum(1 for r in rows if r["Quote from saved text"].strip())
    print(f"{n - bad} of {n} quotes found word for word in reports/pages/")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--verify":
        verify(sys.argv[2])
    else:
        main()
