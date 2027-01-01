#!/usr/bin/env python3
"""Pick the items Charlie spot-checks: three from each group of the data review.

    python3 corroboration/sample.py

How the pick works, so anyone can repeat it: every row of the changes file gets a
fingerprint, SHA-256 of "2026-12-28|Group|Action|Institution|Tag|URL". In each group
the three lowest fingerprints are picked. The date is the day the sample was drawn;
Nobody chose the items by hand. The close calls are left out first,
because Charlie reads all of those anyway.

It also works out where each quote sits on its page: the PDF page, or the closed tab
or accordion and the nearest heading (corroboration/sections.js). For a yes that is
being removed, it looks for the old quote.

Writes corroboration/spot-check-2026-12-28.csv. "Checked By" and "Checked On" are
filled only when Charlie says an item was checked against its page.
"""
import csv, hashlib, json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(os.path.dirname(HERE))
SEED, CHANGES, OUT = "2026-12-28", "corroboration/changes-2026-12-27.csv", "corroboration/spot-check-2026-12-28.csv"
DET = "Detectors discouraged"
CLOSE = [("Carleton University", DET), ("University of Prince Edward Island", DET), ("MacEwan University", DET),
         ("University of Guelph", DET), ("OCAD University", DET), ("Nipissing University", "Named committee"),
         ("University of Northern British Columbia", "Default rule"),
         ("Carleton University", "Backed by formal policy")]


def rows(p):
    with open(p, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def fingerprint(r):
    return hashlib.sha256("|".join([SEED] + [r[k] for k in ("Group", "Action", "Institution", "Tag", "URL")]).encode()).hexdigest()


def text_of(pid):
    for d in ("corroboration/pages", "reports/pages", "taxonomy/pages"):
        if os.path.exists(f"{d}/{pid}.txt"):
            return open(f"{d}/{pid}.txt", encoding="utf-8").read().partition("\n\n")[2]
    return ""


def where(items):
    """[(page id, quote)] -> a phrase saying where to look, or ""."""
    js = """const S=require('./corroboration/sections.js'),all=S.readSections(),L=require('./tools/lib');
      const sq=s=>L.fold(s).replace(/[^\\p{L}\\p{N}]+/gu,'');
      console.log(JSON.stringify(JSON.parse(require('fs').readFileSync(0,'utf8')).map(({id,quote,text})=>{
        const part=quote.split(/…|\\.\\.\\./).map(s=>s.trim()).filter(Boolean).sort((a,b)=>b.length-a.length)[0]||'';
        const pages=text.split('\\f'), n=pages.findIndex(p=>sq(p).includes(sq(part)));
        return {...S.whereIs(part,text,all[id]),found:!!part&&sq(text).includes(sq(part)),pdf:pages.length>1?n+1:0};})))"""
    ask = json.dumps([{"id": i, "quote": q, "text": text_of(i)} for i, q in items])
    out = json.loads(subprocess.run(["node", "-e", js], input=ask, capture_output=True, text=True, check=True).stdout)
    res = []
    for w, asked in zip(out, items):
        if not w["found"]: res.append("search the page for “Creative Commons”" if "Creative Commons" in asked[1] else "")
        elif not (w["pdf"] or w["hidden"] or w["heading"]): res.append("search the page for “" + " ".join(asked[1].split()[:5]) + "”")
        elif w["pdf"]: res.append(f"page {w['pdf']} of the PDF")
        elif w["hidden"]: res.append(w["hidden"] + (f", below the heading “{w['heading']}”" if w["heading"] else ""))
        else: res.append(f"below the heading “{w['heading']}”")
    return res


if __name__ == "__main__":
    ch = rows(CHANGES)
    tag = {(t["Institution"], t["Tag"]): t["Page ID"] for t in rows("data/tags.csv")}
    close = [next(r for r in ch if (r["Institution"], r["Tag"]) == c) for c in CLOSE]
    picks = [("Close call", r) for r in close]
    for g in ("pages", "detectors", "remove", "requote", "tags"):
        rest = [r for r in ch if r["Group"] == g and r not in close]
        picks += [("Random", r) for r in sorted(rest, key=fingerprint)[:3]]
    pid = lambda r: r["Page ID"] or tag.get((r["Institution"], r["Tag"]), "")
    places = where([(pid(r), r["New Quote"] or r["Old Quote"]) for _, r in picks])
    cols = ["Pick", "Group", "Action", "Institution", "Tag", "Page ID", "URL", "Quote", "Where", "Why", "Checked By", "Checked On", "Result"]
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, cols, lineterminator="\n"); w.writeheader()
        for (kind, r), at in zip(picks, places):
            w.writerow({"Pick": kind, **{k: r[k] for k in ("Group", "Action", "Institution", "Tag", "URL", "Why")}, "Page ID": pid(r),
                        "Quote": r["New Quote"] or r["Old Quote"], "Where": at, "Checked By": "", "Checked On": "", "Result": ""})
