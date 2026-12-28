#!/usr/bin/env python3
"""One checklist for everything in a weekly review that needs Charlie's yes or no.

  comment  Writes the checklist comment for the Weekly check issue: one box per
           open tag proposal, one per link to fix, and a last "Done" box.
             python3 tools/approvals.py comment --pr 30 \
               [--hide R160 "reason"] [--relink R160 https://new.url "reason"]

  apply    Reads the comment body after Charlie ticked "Done" and applies it:
           ticked tags are recorded as Accept in history/tag-proposals.csv and
           added to data/tags.csv; unticked tags are recorded as Reject; ticked
           link fixes change data/resources.csv. Every decision note says that
           Charlie ticked (or did not tick) the box, with a link to the comment.
             python3 tools/approvals.py apply --body comment.md --url <comment url>

The .github/workflows/weekly-approvals.yml workflow runs `apply` when Charlie
(and only Charlie) ticks "Done", then merges the weekly pull request.
`comment --groups <changes.csv>` writes one box per group of a larger data review
instead (see corroboration/README.md); `apply` then applies every row of a ticked group.
Ticking a box approves an item. It does not mean Charlie checked the source, so
`Checked By` stays empty.
"""
import argparse, collections, csv, datetime, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPOSALS = os.path.join(ROOT, "history", "tag-proposals.csv")
TAGS = os.path.join(ROOT, "data", "tags.csv")
RESOURCES = os.path.join(ROOT, "data", "resources.csv")
REPORT = os.path.join(ROOT, "reports", "review.md")
MARK = "<!-- weekly-approvals"
REPO = "https://github.com/" + os.environ.get("GITHUB_REPOSITORY", "charlesgedeon/can-uni-ai")
ITEM = re.compile(r"^- \[( |x|X)\] .*<!-- (tag|hide|relink|group|done)(?::(.*?))? -->\s*$")


def read_csv(path):
    with open(path, newline="", encoding="utf-8") as f:
        r = csv.DictReader(f)
        return r.fieldnames, list(r)


def write_csv(path, cols, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def open_proposals():
    _, rows = read_csv(PROPOSALS)
    return [p for p in rows if p["Quote Found On Page"] == "Yes" and not p["Decision"].strip()]


def places(props):
    """For each quote, a sentence saying where on its page to look, or "". See tools/sections.js."""
    ask = json.dumps([{"id": p["Resource ID"], "quote": p["Evidence (quote)"]} for p in props])
    try:
        out = subprocess.run(["node", os.path.join(ROOT, "tools", "sections.js")], input=ask,
                             capture_output=True, text=True, encoding="utf-8", check=True).stdout
        return [" ".join(filter(None, [
                    f"**Where:** {w['hidden']}" + (f", below the heading “{w['heading']}”" if w["heading"] else "") + "."
                    if w["hidden"] else f"**Where:** below the heading “{w['heading']}”." if w["heading"] else ""]))
                for w in json.loads(out)]
    except (OSError, subprocess.CalledProcessError, ValueError) as e:  # a missing hint must not stop the checklist
        print(f"Could not look up tabs and accordions: {e}", file=sys.stderr)
        return [""] * len(props)


def changes_that_matter():
    if not os.path.exists(REPORT):
        return []
    text = open(REPORT, encoding="utf-8").read()
    m = re.search(r"## Changes that matter\n\n(.*?)(\n## |\Z)", text, re.S)
    return [l for l in m.group(1).splitlines() if l.startswith("- ")] if m else []


LINKS = os.path.join(ROOT, "reports", "link-check.csv")


def link_items():
    """New link problems from this week's check, as (kind, rid, url, reason) items.
    Pages that could not be read (bot checks, timeouts, robots.txt) are not problems
    with the page, so they are only counted, never offered as fixes."""
    if not os.path.exists(LINKS):
        return [], []
    _, rows = read_csv(LINKS)
    items, unreadable = [], []
    for r in rows:
        res, prev = r["Result"], r["Previous Result"]
        if res == "REDIRECTED" and prev != res and r["Final URL"]:
            items.append(("relink", r["Resource ID"], r["Final URL"],
                          f"The weekly check found that the old address now redirects there."))
        elif res in ("DEAD", "SOFT_404") and prev != res:
            what = "is gone (error page)" if res == "DEAD" else "loads an empty or error page"
            items.append(("hide", r["Resource ID"], None, f"The weekly check found that the page {what}."))
        elif res in ("INCONCLUSIVE", "BLOCKED_BY_ROBOTS"):
            unreadable.append(r)
    return items, unreadable


GROUPS = {  # group in the changes file: what ticking its box does
    "pages": "Add {add page} pages, including the first for Polytechnique Montréal, with its {add yes} tags",
    "detectors": "Update the AI detector tag: add {add yes} universities, remove {remove yes}, and replace {new quote} quotes",
    "remove": "Remove {remove yes} other yeses that their page does not support",
    "requote": "Replace {new quote} quotes that are gone or weak; the yeses stay",
    "tags": "Add {add yes} new yeses, found by reading the new pages against all 16 tags",
}


def group_comment(a):
    _, rows = read_csv(os.path.join(ROOT, a.groups))
    print(f"{MARK} pr={a.pr or 'none'} -->\n@charlesgedeon The data review (written by Claude, not checked by a person) has "
          f"{len({r['Group'] for r in rows})} boxes. Tick a box to approve everything in that group; leave it unticked to say no. "
          "Nothing happens until the last box is ticked.\n")
    print(f"Every item, with its source, dates and quote: {a.review}\n")
    for g, text in GROUPS.items():
        n = collections.Counter(r["Action"] for r in rows if r["Group"] == g)
        if n:
            print(f"- [ ] {re.sub(r'{(.*?)}', lambda m: str(n[m.group(1)]), text)} <!-- group:{g}|{a.groups} -->")
    print(f"\n**Finish.**\n- [ ] Done: apply the ticked groups and publish them (merges [pull request {a.pr}]({REPO}/pull/{a.pr})) <!-- done -->"
          "\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_")


def apply_group(name, path, on, url, today, tags, res, group):
    """Apply one group of a data review. Records the decision on every row of the changes file."""
    path = os.path.normpath(path)
    if not re.fullmatch(r"corroboration/changes-[\d-]+\.csv", path):
        sys.exit(f"not a data review file: {path}")
    full = os.path.join(ROOT, path)
    cols, rows = read_csv(full)
    cols += [c for c in ("Decision", "Decision Note") if c not in cols]
    todo = [r for r in rows if r["Group"] == name and not (r.get("Decision") or "").strip()]
    next_id = max(int(r["Resource ID"][1:]) for r in res) + 1
    new = set()
    for r in todo:
        r["Decision"] = "Accept" if on else "Reject"
        r["Decision Note"] = f"Charlie {'ticked' if on else 'did not tick'} the box for this group ({url}), {today}."
        if not on:
            continue
        inst, tag = r["Institution"], r["Tag"]
        if r["Action"] == "add page":
            if any(x["URL"].rstrip("/") == r["URL"].rstrip("/") for x in res):
                continue
            row = dict.fromkeys(res[0], "")
            row.update({k: v for k, v in r.items() if k in row and k not in ("Checked By", "Checked On")})
            row.update({"Resource ID": f"R{next_id:03d}", "Resource Title": r["Title"], "Link Checked": r["Confirmed On"], "Publish": "Yes"})
            res.append(row)
            next_id += 1
            continue
        old = next((t for t in tags if t["Institution"] == inst and t["Tag"] == tag), None)
        if not old:
            old = {**dict.fromkeys(tags[0], ""), "Institution": inst, "Group": group[tag], "Tag": tag}
            tags.append(old)
            new.add(inst)
        yes = r["Action"] != "remove yes"
        old.update({"Value": "Yes" if yes else "Not found", "Page ID": r["Page ID"] if yes else "", "URL": r["URL"] if yes else "",
                    "Evidence (quote)": r["New Quote"], "Checked": r["Confirmed On"] or today, "Source": "", "Sample from": ""})
    for inst in new:  # a new institution gets a row for every tag
        have = {t["Tag"] for t in tags if t["Institution"] == inst}
        for tag, g in group.items():
            if tag not in have:
                tags.append({**dict.fromkeys(tags[0], ""), "Institution": inst, "Group": g, "Tag": tag, "Value": "Not found", "Checked": today})
    write_csv(full, cols, rows)
    n = collections.Counter(r["Action"] for r in todo)
    return f"{'Applied' if on else 'Declined'} *{name}*: " + ", ".join(f"{v} × {k}" for k, v in n.items())


def comment(a):
    if a.groups:
        return group_comment(a)
    _, res = read_csv(RESOURCES)
    title = {r["Resource ID"]: (r["Institution"], r["Resource Title"], r["URL"]) for r in res}
    lines, n = [], 0
    props = open_proposals()
    if props:
        lines += ["", "**Tags.** A ticked tag is added to the site with the quote as its evidence."]
        for p, where in zip(props, places(props)):
            n += 1
            sample = " (sample wording for instructors)" if p["From A Sample"] == "Yes" else ""
            lines.append(f"- [ ] **{p['Institution']}**: add the tag *{p['Tag']}*{sample}. "
                         f"[Page]({p['URL']}) says: “{p['Evidence (quote)']}” "
                         + (where + " " if where else "") +
                         f"<!-- tag:{p['Change ID']}|{p['Tag']} -->")
    fixes = [("hide", rid, None, why) for rid, why in a.hide] + \
            [("relink", rid, url, why) for rid, url, why in a.relink]
    auto, unreadable = link_items()
    chosen = {f[1] for f in fixes}  # Claude's own choice for a page replaces the automatic one
    fixes += [f for f in auto if f[1] not in chosen]
    if fixes:
        lines += ["", "**Links.** A ticked fix changes the directory."]
        for kind, rid, url, why in fixes:
            if rid not in title:
                sys.exit(f"unknown resource {rid}")
            inst, name, old = title[rid]
            n += 1
            if kind == "hide":
                lines.append(f"- [ ] **{inst}**: hide “{name}” from the site. {why} <!-- hide:{rid} -->")
            else:
                lines.append(f"- [ ] **{inst}**: point “{name}” to {url} instead of {old}. {why} "
                             f"<!-- relink:{rid}|{url} -->")
    matter = changes_that_matter() if a.pr else []
    if not n and not a.pr:
        print("Nothing needs Charlie.")
        return
    publish = (f"publish this week's review (merges [pull request {a.pr}]({REPO}/pull/{a.pr}))"
               if a.pr else "save the decisions")
    head = [f"{MARK} pr={a.pr or 'none'} -->",
            f"@charlesgedeon The automatic weekly review (written by Claude, not checked by a person) "
            + (f"has {n} item{'s' if n != 1 else ''} for Charlie to approve or not. "
               "Tick a box to approve it; leave it unticked to say no. Nothing happens until the last box "
               "is ticked, so a box ticked by mistake can simply be unticked. Then the ticked items are "
               "applied automatically."
               if n else "has nothing for Charlie to decide. Tick the box below to publish it.")]
    tail = ["", "**Finish.**",
            f"- [ ] Done: apply the ticked items and {publish} <!-- done -->"]
    info = list(matter)
    if unreadable:
        info.append(f"- {len(unreadable)} pages could not be read by the weekly check (their sites block "
                    "automated visitors, time out or ask robots to stay out). They are not treated as broken: a page "
                    "is only offered for fixing when the check gets a clear error or a redirect.")
    if info:
        tail += ["", "<details><summary>For information, nothing to do</summary>", "", *info, "", "</details>"]
    tail += ["", "---", "_Generated by [Claude Code](https://claude.ai/code)_"]
    print("\n".join(head + lines + tail))


def parse(body):
    items = []
    for line in body.splitlines():
        m = ITEM.match(line.strip())
        if m:
            items.append((m.group(1).lower() == "x", m.group(2), m.group(3) or ""))
    return items


def apply(a):
    body = open(a.body, encoding="utf-8").read()
    if MARK not in body:
        sys.exit("not a weekly approvals comment")
    items = parse(body)
    if not any(k == "done" and on for on, k, _ in items):
        sys.exit("Done is not ticked; nothing applied")
    today = datetime.date.today().isoformat()
    pcols, props = read_csv(PROPOSALS)
    tcols, tags = read_csv(TAGS)
    rcols, res = read_csv(RESOURCES)
    group = {t["Tag"]: t["Group"] for t in tags}
    done, touched = [], None
    for on, kind, arg in items:
        if kind == "tag":
            cid, tag = arg.split("|", 1)
            p = next((p for p in props if p["Change ID"] == cid and p["Tag"] == tag), None)
            if not p or p["Decision"].strip():
                continue
            p["Decision"] = "Accept" if on else "Reject"
            p["Decision Note"] = (f"Charlie {'ticked' if on else 'did not tick'} the box on the Weekly check "
                                  f"issue ({a.url}), {today}. Applied by the weekly-approvals workflow.")
            if on:
                row = {"Institution": p["Institution"], "Group": group.get(tag, ""), "Tag": tag,
                             "Value": "Yes", "Page ID": p["Resource ID"], "URL": p["URL"],
                             "Evidence (quote)": p["Evidence (quote)"], "Checked": p["Proposed"],
                             "Source": "Sample statement" if p["From A Sample"] == "Yes" else "",
                             "Sample from": ""}
                # The institution may already have a "Not found" row for this tag: replace it.
                old = next((t for t in tags if t["Institution"] == p["Institution"] and t["Tag"] == tag), None)
                if old:
                    old.update(row)
                else:
                    tags.append(row)
            done.append(f"{'Added' if on else 'Declined'} *{tag}* for {p['Institution']}")
        elif kind == "group":
            name, path = arg.split("|", 1)
            done.append(apply_group(name, path, on, a.url, today, tags, res, group))
            touched = path
        elif kind in ("hide", "relink") and on:
            rid, _, url = arg.partition("|")
            r = next((r for r in res if r["Resource ID"] == rid), None)
            if not r:
                continue
            if kind == "hide":
                r["Publish"] = "No"
                done.append(f"Hid {rid} ({r['Institution']}, “{r['Resource Title']}”)")
            else:
                done.append(f"Pointed {rid} ({r['Institution']}) to {url}")
                r["URL"] = url
    write_csv(PROPOSALS, pcols, props)
    write_csv(TAGS, tcols, tags)
    write_csv(RESOURCES, rcols, res)
    if touched:
        inst_path = os.path.join(ROOT, "data", "institutions.csv")
        icols, insts = read_csv(inst_path)
        have = {r["Institution"] for r in res if r["Publish"] != "No"}
        for i in insts:
            if i["Institution"] in have:
                i["Has Published Guidance"] = "Yes"
        write_csv(inst_path, icols, insts)
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "provenance.py")], check=True, stdout=sys.stderr)
        # The workflow commits only the files it knows; stage the others here.
        subprocess.run(["git", "add", touched, "data/institutions.csv", "data/provenance.csv"], cwd=ROOT, check=True)
    print("\n".join(f"- {d}" for d in done) or "- Nothing to change.")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("comment")
    c.add_argument("--pr", default="", help="the weekly review pull request, if there is one")
    c.add_argument("--groups", default="", help="changes file of a data review: one box per group")
    c.add_argument("--review", default="", help="link to the page that lists every item")
    c.add_argument("--hide", nargs=2, action="append", default=[], metavar=("RID", "REASON"))
    c.add_argument("--relink", nargs=3, action="append", default=[], metavar=("RID", "URL", "REASON"))
    p = sub.add_parser("apply")
    p.add_argument("--body", required=True)
    p.add_argument("--url", required=True)
    a = ap.parse_args()
    comment(a) if a.cmd == "comment" else apply(a)


if __name__ == "__main__":
    main()
