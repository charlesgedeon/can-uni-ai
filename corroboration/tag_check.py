#!/usr/bin/env python3
"""Record of reading every new page against all 16 tags: corroboration/tag-check-2026-12-28.csv.

    python3 corroboration/tag_check.py

One row per page and tag, including the ones where nothing was found. How it was done:
  1. Code looked for passages on each page with the English and French patterns the site's
     tags were first built with (taxonomy/extract.py), then with a looser word list (LOOSE).
  2. For every tag the university didn't already have, Claude read the passages and
     judged them. New yeses are in build.py and rest on a quote matched word for word.
  3. For a tag the university already had, the page can't change the answer, so only
     whether a passage exists is recorded. Those passages were not judged.
Limits: a page that makes a point in words neither list covers is recorded as nothing found.
One AI model made the judgements. Not checked by a person.
"""
import csv, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT); sys.path.insert(0, "taxonomy"); sys.dont_write_bytecode = True
import extract as X

KEY = {"Students or community consulted": "consulted", "AI literacy support for students": "literacy",
       "Assessment or outcomes rethought": "assessment", "Disclosure of AI use": "disclosure", "Detectors discouraged": "detectors",
       "Training or consultations": "training", "Syllabus language": "syllabus", "Program or discipline adaptation": "program",
       "Backed by formal policy": "policy", "Named committee": "committee", "Default rule": "default", "Review cycle": "review",
       "Openly licensed": "license", "Environmental impact": "environment", "Indigenous data sovereignty": "indigenous"}
LOOSE = {
 "consulted": r"student (union|associat|represent|partner|voice|leader|advis)|consult(ed|ation) with|input from|feedback|co-?creat|town hall|survey|sondage|consultation",
 "literacy": r"workshop|module|tutorial|webinar|micro-?credential|AI literacy|littératie|atelier|formation",
 "assessment": r"authentic|oral|redesign|rethink|learning outcome|levels? of|scale|traffic light|in-class|scaffold|repenser|échelle|niveau",
 "disclosure": r"disclos|acknowledg|cite|citation|transparen|declar|document",
 "detectors": r"detect|détect|turnitin",
 "training": r"workshop|webinar|consultation|book a|training|educational developer|atelier|formation|accompagnement",
 "syllabus": r"syllab|course outline|plans? de cours",
 "program": r"department|discipline|unit|program(me)? ",
 "policy": r"senate|sénat|board of governors|policy|politique|règlement|regulation|calendar",
 "committee": r"committee|working group|task force|council|comité|groupe de travail|advisory",
 "default": r"unless|default|silent|not explicitly|explicitly|absence|sauf|à moins|assume|if you are unsure|sans autorisation",
 "review": r"will be (updat|revis|review)|evolv|living|last updated|subject to change|periodic|regularly|provisional|interim|évolu|mis à jour|révis|annual",
 "environment": r"environment(al|ally)|carbon|energy|water|climate|sustainab|écolog|énerg|environnement",
 "indigenous": r"indigenous|autochton|first nation|métis|inuit|OCAP|decoloni|CARE principles",
 "license": r"creative commons|CC[ -]BY|licen[cs]e"}
# Passages that would meet the test, on a page that speaks for one faculty, program or centre only.
ONE_UNIT = {("C019", "Default rule"): "If the use of AI is not explicitly permitted, it is prohibited by default. (Department of Political Studies)",
            ("C035", "Default rule"): "you should not use any artificial intelligence tools when working on assignments for this class unless your instructor has explicitly authorized their use (Academic and Technical Writing Program)",
            ("C024", "Review cycle"): "This document will be reviewed annually given the rapid changes in AI technologies and regulations. (Centre on Aging)"}


def rows(p):
    with open(p, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


ch = rows("corroboration/changes-2026-12-27.csv")
tags = {(t["Institution"], t["Tag"]): t for t in rows("data/tags.csv")}
names = list(dict.fromkeys(t["Tag"] for t in rows("data/tags.csv")))
assert len(names) == 16
prop = {(r["Institution"], r["Tag"]): r for r in ch if r["Tag"]}
out = []
for r in [r for r in ch if r["Action"] == "add page"]:
    pid, inst = r["Page ID"], r["Institution"]
    text = X.norm(open(f"corroboration/pages/{pid}.txt", encoding="utf-8").read().partition("\n\n")[2])
    for tag in names:
        p, t = prop.get((inst, tag)), tags.get((inst, tag))
        k = KEY.get(tag)
        found = bool(k) and bool(X.cands(text, k, 1) or re.search(r"\b(?:" + LOOSE[k] + ")", text, re.I))
        quote = note = ""
        if p and p["Page ID"] == pid and p["Action"] in ("add yes", "new quote"):
            res = "New yes proposed from this page" if p["Action"] == "add yes" else "New quote proposed from this page"
            quote = p["New Quote"]
        elif not k:
            res = "Written for students" if "tudent" in r["Audience"] else "Not written for students"
            note = "Decided from the document's audience, not a quote."
        elif (pid, tag) in ONE_UNIT:
            res, quote = "Meets the test for one faculty, program or centre only", ONE_UNIT[pid, tag]
            note = "Not proposed as a yes for the university."
        elif (t and t["Value"] == "Yes" and not (p and p["Action"] == "remove yes")) or (p and p["Action"] != "remove yes"):
            res = "University already a yes from another page" if t and t["Value"] == "Yes" else "Yes proposed from another page of this university"
            note = "A related passage is on this page too. It was not judged." if found else "No related passage on this page."
        else:
            res = "Passage read, does not meet the test" if found else "Nothing found"
        out.append({"Page ID": pid, "Institution": inst, "URL": r["URL"], "Tag": tag, "Result": res, "Quote": quote, "Note": note, "Read On": "2026-12-28", "Judged By": "Claude"})
with open("corroboration/tag-check-2026-12-28.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, list(out[0]), lineterminator="\n"); w.writeheader(); w.writerows(out)
import collections
print(len(out), "rows")
for k, v in collections.Counter(o["Result"] for o in out).most_common(): print(v, k)
