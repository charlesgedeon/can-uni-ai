#!/usr/bin/env python3
"""Write data/provenance.csv: where each document and each yes came from, and when.

    python3 tools/provenance.py

One row per document in data/resources.csv and per Yes or Undecided in data/tags.csv:
  Found Via      who found it first: this project's scan, or University AI Policy Tracker
  Last Scanned   the last day this project's own reader opened the page and got its text
  Confirmed On   for a tag: the last day its quote was found word for word in that text
  Checked By/On  a person who opened the document, copied from data/resources.csv
The tracker is only ever a lead. Its dates and quotes are never used here: a date in
this file always means this project read the university's own page. When a page was
read more than once, the latest reading counts. Written by code, no AI.
"""
import collections, csv, glob, os, re, unicodedata

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
COLS = ["Item", "Resource ID", "Institution", "Tag", "Title or Quote", "URL", "Found Via", "Found On",
        "Last Scanned", "Confirmed On", "Checked By", "Checked On", "Note"]


def rows(p):
    if not os.path.exists(p): return []
    with open(p, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def norm(s):
    s = unicodedata.normalize("NFKC", s).replace("\ufffd", "").lower()
    return re.sub(r"[\W_]+", "", s)


def key(u):
    return re.sub(r"^https?://(www\.)?", "", u.strip()).rstrip("/")


link = {r["Resource ID"]: r for r in rows("reports/link-check.csv")}
READ = {"OK", "MINOR_EDIT", "CHANGED", "FIRST_SEEN"}
reads = collections.defaultdict(list)          # address -> [(day read, text)]
by_id = collections.defaultdict(list)
for d in ("taxonomy/pages", "reports/pages", "corroboration/pages"):
    for p in glob.glob(d + "/*.txt"):
        head, _, body = open(p, encoding="utf-8").read().partition("\n\n")
        f = dict(l.split(": ", 1) for l in head.splitlines() if ": " in l)
        pid, day = os.path.basename(p)[:-4], f.get("Fetched", "")
        if d == "reports/pages" and link.get(pid, {}).get("Result") in READ: day = max(day, link[pid]["Checked"])
        for u in {key(f.get("URL", "")), key(f.get("Final URL", ""))}: reads[u].append((day, norm(body)))
        by_id[pid].append((day, norm(body)))

lead = {}                                       # what the approved data reviews say about first finds
for p in sorted(glob.glob("corroboration/changes-*.csv")):
    for r in rows(p):
        if r.get("Decision") == "Accept" and r["Action"].startswith("add"):
            lead[key(r["URL"]) if r["Action"] == "add page" else (r["Institution"], r["Tag"])] = (r["Found Via"], r["Found On"])

res = rows("data/resources.csv")
person = {r["Resource ID"]: r for r in res}
out = []
for r in res:
    via, on = lead.get(key(r["URL"]), ("Campus AI Monitor", ""))
    seen = [d for d, _ in reads[key(r["URL"])] + by_id[r["Resource ID"]]]
    out.append({"Item": "Document", "Resource ID": r["Resource ID"], "Institution": r["Institution"], "Title or Quote": r["Resource Title"],
                "URL": r["URL"], "Found Via": via, "Found On": on, "Last Scanned": max(seen, default=""),
                "Checked By": r["Checked By"], "Checked On": r["Checked On"],
                "Note": ("Hidden on the site. " if r["Publish"] == "No" else "") + ("" if seen else "The site refuses automated readers.")})
for t in rows("data/tags.csv"):
    if t["Value"] == "Not found": continue
    via, on = lead.get((t["Institution"], t["Tag"]), ("Campus AI Monitor", ""))
    pages = reads[key(t["URL"])] + by_id[t["Page ID"]]
    q, p = t["Evidence (quote)"], person.get(t["Page ID"], {})
    parts = [x for x in (norm(x) for x in re.split(r"…|\.\.\.|\[[^\]]*\]", q)) if x]
    label = q.startswith("Written for students:")
    last = max((d for d, _ in pages), default="")
    ok = "" if label else max((d for d, b in pages if parts and all(x in b for x in parts)), default="")
    note = "Based on the document's audience; no quote." if label else "" if ok and ok == last else \
           "The site refuses automated readers." if not pages else "The quote was not found on the page at the last scan."
    out.append({"Item": "Tag", "Resource ID": t["Page ID"], "Institution": t["Institution"], "Tag": t["Tag"], "Title or Quote": q,
                "URL": t["URL"], "Found Via": via, "Found On": on, "Last Scanned": last, "Confirmed On": ok,
                "Checked By": p.get("Checked By", ""), "Checked On": p.get("Checked On", ""), "Note": note})
with open("data/provenance.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, COLS, restval="", lineterminator="\n"); w.writeheader(); w.writerows(out)
for item in ("Document", "Tag"):
    x = [r for r in out if r["Item"] == item]
    print(item, len(x), dict(collections.Counter(r["Last Scanned"] or "never" for r in x)), dict(collections.Counter(r["Note"] for r in x if r["Note"])))
