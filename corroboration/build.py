#!/usr/bin/env python3
"""Build corroboration/changes-2026-12-27.csv: every proposed data change, one per row.

    python3 corroboration/build.py

The lists below are Claude's judgement after reading the pages. The code checks the
rest: a page is only proposed if this project's own reader opened it, and a quote is
only proposed if it is found word for word in the saved text of the university's page.
Anything that fails stops the build. Not checked by a person.

Groups (one checkbox each on the approval checklist):
  pages       add pages to data/resources.csv
  detectors   the "Detectors discouraged" tag
  remove      yeses whose wording is gone, or never supported the tag
  requote     yeses that stay, with wording that is on the page today
  tags        new yeses found on December 28 by reading every new page against all
              16 tags (the full record, page by page, is tag-check-2026-12-28.csv)
"""
import csv, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
OUT = "corroboration/changes-2026-12-27.csv"
COLS = ["Group", "Action", "Institution", "Tag", "Page ID", "URL", "Title", "Old Quote", "New Quote", "Why",
        "Found Via", "Found On", "Confirmed On", "Document Type", "Issued By", "Issuing Unit (verbatim)",
        "Audience", "Scope", "Format", "Language", "Date Published", "Last Reviewed"]
OURS, TRACKER = "Campus AI Monitor", "University AI Policy Tracker"


def rows(p):
    with open(p, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def norm(s):
    s = unicodedata.normalize("NFKC", s).replace("\ufffd", "").lower()
    return re.sub(r"[\W_]+", "", s)


def saved(pid):
    for d in ("corroboration/pages", "reports/pages", "taxonomy/pages"):
        p = f"{d}/{pid}.txt"
        if os.path.exists(p):
            t = open(p, encoding="utf-8").read()
            head, _, body = t.partition("\n\n")
            f = dict(l.split(": ", 1) for l in head.splitlines() if ": " in l)
            return f, body
    return None


def on_page(quote, body):
    parts = [norm(x) for x in re.split(r"…|\.\.\.|\[[^\]]*\]", quote)]
    return all(p in norm(body) for p in parts if p) and any(parts)


CAND = rows("corroboration/tracker-candidates-2026-12-24.csv")
TAGS = rows("data/tags.csv")
RES = rows("data/resources.csv")
LOG = {r["URL"].rstrip("/"): r for r in rows("corroboration/read-log.csv")}
TAG = {(t["Institution"], t["Tag"]): t for t in TAGS}
out, problems = [], []

TL, PR, IT, LIB, FAC, INT, UNI = ("Teaching & Learning Centre", "Provost / Academic Leadership", "IT Services", "Library",
                                "Faculty or School", "Academic Integrity Office", "University-wide / Unattributed")
UW, FS, PG, GR = "University-wide", "Faculty/School", "Program", "Graduate only"
# Page read by the project: (document type, kind of unit, scope)
KIND = {
 "C001": ("Guidelines", UNI, UW), "C002": ("Guidelines", UNI, UW), "C003": ("Guidance", FAC, GR), "C004": ("Guidance", PR, UW),
 "C005": ("Guidance", TL, UW), "C006": ("Guidance", UNI, UW), "C007": ("Guidance", TL, UW), "C008": ("Guidance", FAC, PG),
 "C009": ("Guidelines", FAC, GR), "C010": ("Principles", PR, UW), "C011": ("Guidance", UNI, UW), "C012": ("Guidelines", PR, UW),
 "C013": ("Guidelines", PR, UW), "C014": ("Guidelines", PR, UW), "C015": ("Guidance", IT, UW), "C016": ("Sample Statements", TL, UW),
 "C017": ("Guidance", PR, UW), "C018": ("Guidelines", TL, UW), "C019": ("Guidance", FAC, PG), "C020": ("Guidance", UNI, UW),
 "C021": ("Guidance", UNI, UW), "C023": ("Guidance", FAC, GR), "C024": ("Guidance", UNI, ""), "C025": ("Guidelines", UNI, UW),
 "C026": ("Guidelines", UNI, UW), "C027": ("Guidelines", UNI, UW), "C028": ("Principles", UNI, UW), "C029": ("Guidance", INT, UW),
 "C030": ("Guidelines", FAC, PG), "C031": ("Guidance", FAC, GR), "C032": ("Guidance", PR, UW), "C033": ("Guidelines", IT, UW),
 "C034": ("Guidelines", UNI, UW), "C035": ("Guidelines", FAC, PG), "C036": ("Guidance", FAC, GR), "C037": ("Guidance", IT, UW),
 "C038": ("Guidance", FAC, GR), "C039": ("Guidance", TL, UW), "C040": ("Guidance", INT, UW), "C041": ("Guidelines", UNI, UW),
 "C042": ("Guidelines", UNI, UW), "C043": ("Guidance", FAC, FS), "C044": ("Guidance", TL, UW), "C046": ("Principles", UNI, UW),
 "C047": ("Principles", UNI, UW), "C048": ("Guidelines", UNI, UW), "C049": ("Guidelines", FAC, GR), "C050": ("Guidelines", PR, UW),
 "C051": ("Guidance", TL, UW), "C052": ("Guidance", UNI, UW), "C053": ("Policy", PR, UW), "C054": ("Guidelines", UNI, UW),
 "C055": ("Guidelines", IT, UW), "C056": ("Guidance", FAC, FS), "C057": ("Guidance", FAC, PG), "C058": ("Policy", PR, UW)}
# Candidates described in words on December 24 get a real quote.
QUOTE = {
 "C001": "The Gemini App is currently the only generative AI platform that has been approved for use with University of Alberta data.",
 "C025": "Follow the rules laid out by instructors about use of AI to act with integrity and avoid academic misconduct",
 "C026": "Researchers should be transparent about their use of AI throughout the research lifecycle.",
 "C027": "You should prioritize using AI tools approved by USask to protect equity, safety, and security.",
 "C028": "Humans are accountable for content they create with AI.",
 "C031": "The use of generative AI tools in any aspect of researching or writing of the thesis must be done with the prior approval of the supervisor(s) and supervisory committee.",
 "C034": "Researchers should embrace full transparency when it comes to communicating the role of these technologies in their work.",
 "C039": "Pour vous aider à déterminer un niveau d’autorisation d’utilisation de l’IA dans vos évaluations"}
LEFT_OUT = {"C022": "The page needs JavaScript, so the reader got almost no text.",
            "C045": "The site showed a robot check instead of the document."}
AUD = {"Supervisors": "Instructors", "Not stated": ""}


def date_of(s):
    """Only a full date from the candidate list, sorted into published or reviewed."""
    m = re.search(r"\d{4}-\d{2}-\d{2}", s or "")
    if not m: return "", ""
    return ("", m.group()) if re.match(r"(Updated|Modified|Revised)", s) else (m.group(), "")


def add(group, action, inst, tag, pid, quote, why, via=OURS, on="", **extra):
    got = saved(pid) if pid else None
    old = TAG.get((inst, tag), {})
    if pid and not got: problems.append(f"{inst} / {tag or pid}: page {pid} has no saved text"); return
    if quote and not on_page(quote, got[1]): problems.append(f"{inst} / {tag or pid}: quote not on {pid}: {quote[:70]}"); return
    out.append({**dict.fromkeys(COLS, ""), "Group": group, "Action": action, "Institution": inst, "Tag": tag, "Page ID": pid,
                "URL": got[0]["URL"] if got else old.get("URL", ""), "Old Quote": old.get("Evidence (quote)", "") if tag else "",
                "New Quote": quote, "Why": why, "Found Via": via, "Found On": on or (got[0]["Fetched"] if got else ""),
                "Confirmed On": got[0]["Fetched"] if got and quote else "", **extra})


# ---- pages ----
listed = {r["URL"].rstrip("/") for r in RES}
for c in CAND:
    if c["Group"] != "Worth adding": continue
    log = LOG[c["URL"].rstrip("/")]; pid = log["Page ID"]
    if pid in LEFT_OUT: continue
    quote = QUOTE.get(pid) or c["What it says"].strip().strip('"')
    pub, rev = date_of(c["Date on page"])
    aud = []
    for a in c["Audience"].split("; "):
        a = AUD.get(a, a)
        if a and a not in aud: aud.append(a)
    kind, by, scope = KIND[pid]
    unit = re.sub(r"\s*\((inferred|endorsed|AI at the U of A|MA).*?\)", "", c["Issuing unit"])
    if unit.startswith("Not named"): unit = ""
    french = c["Institution"].startswith("Université")
    add("pages", "add page", c["Institution"], "", pid, quote, c["Note"], TRACKER, "2026-12-24", Title=c["Title"],
        URL=log["Final URL"] if pid == "C038" else c["URL"], **{"Document Type": kind, "Issued By": by, "Issuing Unit (verbatim)": unit,
        "Audience": "; ".join(aud), "Scope": scope, "Format": "PDF" if ".pdf" in c["URL"].lower() else "Webpage",
        "Language": "French" if french else "English", "Date Published": pub, "Last Reviewed": rev})
POLY = "École Polytechnique de Montréal"
for pid, title, kind, by, unit, aud, quote, pub in [
  ("C161", "Utilisation des systèmes d’intelligence artificielle à Polytechnique dans les activités académiques", "Resource Hub", PR,
   "Direction des affaires académiques et de l’expérience étudiante", "Instructors; Students", "L’utilisation d’un SIAG est permise, sous réserve du respect de l’alinéa c) des différents règlements des études", ""),
  ("C166", "Avis DAAEE-008 : Utilisation de systèmes d’intelligence artificielle générative dans les activités académiques", "Guidance", PR,
   "Direction des affaires académiques et de l’expérience étudiante", "Instructors; Students", "les membres du corps enseignant peuvent limiter ou interdire l’utilisation des SIAG pour toute évaluation en l’indiquant dans le plan de cours", "2023-07-04"),
  ("C102", "Ajuster les évaluations pour tenir compte des SIAG", "Guidance", TL, "", "Instructors",
   "Précisez dans votre plan de cours si vous autorisez, encouragez ou limitez l’utilisation des SIAG dans les travaux.", "")]:
    add("pages", "add page", POLY, "", pid, quote, "First entry for this institution, which the site lists as having no guidance.", OURS, "2026-12-27", Title=title,
        **{"Document Type": kind, "Issued By": by, "Issuing Unit (verbatim)": unit, "Audience": aud, "Scope": UW,
           "Format": "PDF" if pid == "C166" else "Webpage", "Language": "French", "Date Published": pub})
for r in out:
    if r["URL"].rstrip("/") in listed: problems.append("already listed: " + r["URL"])

# ---- detectors ----
DET = "Detectors discouraged"
for inst, pid, quote, via in [
  ("Capilano University", "C069", "Avoid the use of AI detection tools", OURS),
  ("Carleton University", "C006", "You should not rely on AI detection tools for allegations of academic misconduct.", TRACKER),
  ("Kwantlen Polytechnic University", "C070", "Q: Can I use AI detection tools to detect academic integrity breaches? A: No. Current detection tools are not reliable and place the learners’ privacy and IP at risk.", OURS),
  ("MacEwan University", "C062", "it is usually not recommended to rely on online AI detectors", OURS),
  ("Trinity Western University", "C073", "TWU does not support tools designed to detect generative AI.", OURS),
  ("University of Guelph", "C183", "This memo , shared in Fall 2024, outlines the rationale for not authorizing the use of GenAI detection tools for the detection and prosecution of academic misconduct.", OURS),
  ("University of Ottawa", "C096", "The University discourages the use of AI-detectors on student work.", OURS),
  ("University of Prince Edward Island", "C101", "third-party tools designed to detect AI-generated content cannot be used to substantiate allegations of academic dishonesty.", OURS),
  ("University of Toronto", "C032", "The University does not support the use of AI-detection software programs on student work.", TRACKER),
  ("University of Victoria", "C077", "UVic does not permit instructors to use generative artificial intelligence tools (GAITs) to grade students’ work or to determine whether a student has violated the Policy on Academic Integrity.", OURS),
  ("University of Winnipeg", "C081", "The use of AI detectors, like GPTZero, is not recommended.", OURS),
  ("Université du Québec en Abitibi-Témiscamingue", "C109", "Les membres du personnel enseignant ne font pas usage d’outils de détection de contenu produit par l’IAG pour repérer le plagiat", OURS),
  ("Université Laval", "C110", "le Service de soutien à l’enseignement de l’Université Laval déconseille leur utilisation.", OURS),
  ("Wilfrid Laurier University", "C100", "Laurier does not endorse any generative AI detection tools and outputs from these tools will not be accepted as evidence of academic misconduct.", OURS)]:
    add("detectors", "add yes", inst, DET, pid, quote, "The page advises against detectors, and the site did not show it.", via, "2026-12-24" if via == TRACKER else "")
for inst, why in [
  ("McGill University", "McGill rewrote the page by December 9 and the advice is gone. Its student code only says a detector result is not enough by itself."),
  ("OCAD University", "Raises concerns about accuracy and privacy, but does not say to avoid detectors."),
  ("Western University", "One clause saying detectors are inaccurate, with no advice about using them.")]:
    add("detectors", "remove yes", inst, DET, "", "", why)
for inst, pid, quote, why in [
  ("Brock University", "C087", "at the present time AI detection tools cannot be used as evidence in academic misconduct investigations at Brock University.", "The old quote was only a motion. This sentence states the position."),
  ("University of Calgary", "R158", "The University of Calgary does not encourage consulting AI detectors or other similar tools.", "The old quote only warned against detectors as the main evidence."),
  ("University of Waterloo", "C097", "AI detection functionality in Turnitin will no longer be available . We recommend that instructors focus on evidence of learning rather than focusing on finding misuse of artificial intelligence.", "Adds the advice that follows the notice."),
  ("York University", "C044", "York does not currently recommend the use of any GenAI detection tools.", "York reworded the page the old quote came from."),
  ("Dalhousie University", "R024", "do not allow you to submit or upload students’ work to any tool, whether driven by AI or not, for AI detection", "A clearer sentence from the same page.")]:
    add("detectors", "new quote", inst, DET, pid, quote, why, **({"via": TRACKER, "on": "2026-12-24"} if "C001" <= pid <= "C058" else {}))

# ---- remove ----
DIS, ASM, SYL, PRG, POL, COM, DEF, LIT, CON, LIC, TRA, ENV, IND = (
  "Disclosure of AI use", "Assessment or outcomes rethought", "Syllabus language", "Program or discipline adaptation", "Backed by formal policy",
  "Named committee", "Default rule", "AI literacy support for students", "Students or community consulted", "Openly licensed",
  "Training or consultations", "Environmental impact", "Indigenous data sovereignty")
for inst, tag, why in [
  ("McGill University", LIT, "McGill removed the student module from the page by December 9."),
  ("University of Guelph", ASM, "The page is now behind a university sign-in."),
  ("University of Guelph", SYL, "The page is now behind a university sign-in."),
  ("York University", CON, "Suggests an activity for one class, not how the university’s guidance was made."),
  ("Athabasca University", DEF, "A news article telling students to ask first. No rule for a silent syllabus."),
  ("University of New Brunswick", DEF, "About handing in original work, not about whether AI is allowed."),
  ("University of Northern British Columbia", DEF, "The page contradicts itself: it also says students might assume AI use “is not restricted”."),
  ("Carleton University", PRG, "Offers to host a conversation in a department. No rules by program."),
  ("Nipissing University", COM, "A general teaching committee wrote one guide. Charlie accepted this tag on December 16."),
  ("University of Waterloo", COM, "A standing committee was consulted. No AI committee is named."),
  ("Royal Roads University", LIC, "Its sources carry a Creative Commons licence. The document names none of its own."),
  ("Bishop’s University", DIS, "The quote is a menu link. The page does not tell students to say when they used AI."),
  ("Mount Allison University", DIS, "Links to citation styles only."),
  ("Memorial University of Newfoundland", ASM, "Offers a consultation, already counted under training.")]:
    add("remove", "remove yes", inst, tag, "", "", why)

# ---- the new institution's own tags, approved together with its pages ----
for tag, pid, quote in [
  (DEF, "C161", "L’utilisation d’un SIAG est permise, sous réserve du respect de l’alinéa c) des différents règlements des études"),
  (POL, "C166", "l’utilisation des SIAG est couverte par l’article 8.1 des règlements des études du baccalauréat"),
  (SYL, "C102", "Précisez dans votre plan de cours si vous autorisez, encouragez ou limitez l’utilisation des SIAG dans les travaux."),
  (DIS, "C102", "les personnes étudiantes doivent le déclarer et sont responsables du travail final."),
  (ASM, "C102", "Vous pourriez aussi diversifier vos manières d’évaluer, par exemple par une présentation ou un examen oral, une correction par les pairs."),
  (COM, "C164", "Le Conseil académique a mis en place un comité de travail institutionnel."),
  (TRA, "C162", "une communauté de pratique, coordonnée par le Bureau d'appui et d'innovation pédagogique (BAIP) a été mise sur pied.")]:
    add("pages", "add yes", POLY, tag, pid, quote, "First tags for this institution.", OURS, "2026-12-27")

# "Student-facing guidance" is decided from a document's audience, as in taxonomy/build.py, so it has no quote to check.
add("pages", "add yes", POLY, "Student-facing guidance", "C161", "", "The page is addressed to students as well as instructors.", OURS, "2026-12-27")
out[-1]["New Quote"] = "Written for students: Utilisation des systèmes d’intelligence artificielle à Polytechnique dans les activités académiques"

# ---- requote ----
for inst, tag, pid, quote, why in [
  ("Queen’s University", PRG, "C049", "Graduate units may issue additional guidance outlining discipline- specific uses of AI in research and coursework.", "weak"),
  ("Memorial University of Newfoundland", POL, "C015", "Memorial University's Information Management policy states that users shall not use AI technology with University Records unless it has been approved by the OCIO", "vote"),
  ("McGill University", SYL, "C010", "Instructors must be explicit in course outlines about the expectations for use of generative AI tools", "gone"),
  ("McGill University", DIS, "C010", "acknowledging the use of generative AI tools, if applicable.", "gone"),
  ("McGill University", ASM, "R052", "Any use or non-use of gen AI should align with course learning outcomes.", "gone"),
  ("McGill University", COM, "C010", "established a working group in January of 2023 to develop an approach regarding Generative AI and its impacts on Teaching and Learning.", "gone"),
  ("University of Guelph", DIS, "R162", "Be transparent: If you used AI, say how", "gone"),
  ("University of Guelph", TRA, "C183", "Contact the Office of Teaching and Learning for consultations about course and assessment design or to request a customized workshop for your College, Department, or School", "gone"),
  ("University of Guelph", PRG, "C023", "Approvals must be documented and adhere to departmental and/or field-specific policies where they exist.", "weak"),
  ("York University", ASM, "C117", "consider how different assessment approaches can support learning, make students' thinking and contributions visible, and enable instructors to evaluate students' achievement of the intended learning outcomes.", "gone"),
  ("York University", POL, "R196", "Under York University's Academic Conduct Policy and Procedures , students are expected to follow the instructions established for their academic work.", "gone"),
  ("York University", DIS, "C044", "our Senate Academic Conduct Policy prohibits the undocumented or unreferenced use of GenAI by students", "weak"),
  ("Concordia University", LIT, "C118", "Short micro-modules for thinking about when and how to use GenAI in academic contexts", "gone"),
  ("Université de Montréal", DIS, "C040", "Dans les travaux étudiants, lorsqu’elle est permise, l’utilisation des outils d’IA générative doit également être clairement référencée.", "gone"),
  ("McMaster University", CON, "C014", "These revisions were informed by feedback from faculty, students and staff", "weak"),
  ("McMaster University", PRG, "C014", "any program or departmental norms and expectations relat ed to the use of generative AI", "weak"),
  ("Memorial University of Newfoundland", DIS, "C015", "Clearly indicate when AI tools have been used to generate content.", "weak"),
  ("University of Toronto", DIS, "C032", "they must cite their use according to guidelines provided by U of T Libraries or as directed by their instructor.", "weak"),
  ("University of Toronto", ASM, "C032", "traditional assignments may no longer be effective for assessing student learning.", "weak"),
  ("University of Manitoba", ASM, "R017", "Consider what the learning goals are for the assignment, and how students can best achieve those considering this new technology.", "weak"),
  ("British Columbia Institute of Technology", DIS, "C176", "Weaver encourages educators and researchers to include a statement at the end of their paper / work under headings that communicate the nature of the use.", "menu"),
  ("École de technologie supérieure", DIS, "C177", "l'ÉTS recommande de déclarer l'utilisation des outils d'IAG", "menu"),
  ("Royal Roads University", DIS, "C172", "provide citations and references to help your audience understand what tools you used and how you used them.", "menu"),
  ("Royal Roads University", ENV, "C171", "While these technologies can provide significant benefits, they also have environmental costs.", "menu"),
  ("MacEwan University", ENV, "C169", "it is still important to consider whether your use of AI is worth the environmental impact", "menu"),
  ("University of Ottawa", ENV, "C178", "it's crucial to examine the hidden environmental costs", "menu"),
  ("MacEwan University", IND, "C170", "need to meaningfully take into account concerns around Indigenous data sovereignty and First Nations OCAP", "menu"),
  ("University of Windsor", DIS, "R044", "Students and faculty who use generative AI in their academic work should acknowledge its use.", "weak"),
  ("Capilano University", DIS, "R076", "When using Generative AI as part of an assessment, this should be clearly acknowledged.", "weak"),
  ("University of the Fraser Valley", DIS, "R014", "If students are permitted to use AI-generated information, they must cite the AI tool", "weak"),
  ("Université Laval", DIS, "R059", "Mentionnez toute utilisation de l’IA générative", "weak"),
  ("Toronto Metropolitan University", ASM, "R038", "In designing assessments and learning experiences, it is important to begin with clear learning outcomes", "weak"),
  ("Toronto Metropolitan University", POL, "R038", "submitting work created in whole or in part by artificial intelligence tools unless expressly permitted", "weak"),
  ("Western University", ASM, "C099", "an AI-aware approach to assessment design can help ensure that assessments remain aligned with learning outcomes", "weak"),
  ("University of Prince Edward Island", SYL, "R048", "see Appendix A for example syllabi statements", "weak"),
  ("McGill University", PRG, "C115", "Faculties provide specific guidelines for their instructors.", "weak"),
  ("Simon Fraser University", CON, "R121", "incorporated feedback from faculty and student representative groups", "weak"),
  ("Simon Fraser University", PRG, "C137", "Developing unit-level learning and teaching guidelines", "weak"),
  ("Concordia University", ENV, "R050", "The development and maintenance of large AI systems depend on significant environmental resources", "weak"),
  ("Télé-université (TELUQ)", ENV, "R126", "Quels sont les enjeux environnementaux de l’IA?", "weak"),
  ("Mount Royal University", IND, "R108", "The growing global impact of generative AI tools call for increased critical examination of their educational, linguistic, economic, social, political, cultural, environmental, health, and legal impacts on Indigenous communities.", "weak"),
  ("Algoma University", POL, "C086", "Approved by Algoma University Senate May 2, 2025", "label"),
  ("Brandon University", POL, "R067", "The instructor must outline clearly in writing to all students at the beginning of the course/activity (ideally on the course outline) the ways in which AI use is both permitted and restricted", "label"),
  ("Université de Montréal", POL, "R138", "son utilisation par le personnel administratif de l’UdeM dans le cadre de ses fonctions doit être encadrée.", "label"),
  ("Wilfrid Laurier University", POL, "R194", "The purpose of this policy is to establish guidelines to ensure that all Members of the University Community use GenAI tools responsibly, ethically, and in compliance with applicable regulations and University policies.", "label"),
  ("Brock University", CON, "C114", "Student Associations: … Graduate Students Association … Academic departments across the university were invited to participate in these discussions.", "label"),
  ("Memorial University of Newfoundland", COM, "R104", "The Joint Ad Hoc Sub-committee on the Academic Impact of Artificial Intelligence Tools (SAIAIT) has prepared the attached statement", "label")]:
    if (inst, tag) not in TAG or TAG[inst, tag]["Value"] != "Yes": problems.append(f"no yes to requote: {inst} / {tag}"); continue
    add("requote", "new quote", inst, tag, pid, quote, {"gone": "The old wording is no longer on the page.",
        "weak": "The old quote did not show the point.", "menu": "The old quote was a menu link.",
        "vote": "The old quote was a statement sent to Senate, with no public record of the vote. This one names a policy in force.",
        "label": "The old quote was a title or a paraphrase, not the page’s own words."}[why],
        **({"via": TRACKER, "on": "2026-12-24"} if "C001" <= pid <= "C058" else {}))

# ---- tags: every new page read against all 16 tags, December 28 ----
# Only pages that speak for the whole university, or all its graduate students, count here.
# "Backed by formal policy" is counted the way the site already counts it (Toronto Metropolitan, York, TELUQ):
# the page says a named university policy or regulation, or a senate decision, applies to AI use.
REV = "Review cycle"
for inst, tag, pid, quote in [
  ("McGill University", POL, "C010", "the recommendations were endorsed by McGill’s Senate on 15 November 2023."),
  ("McMaster University", POL, "C058", "Students must complete academic work honestly, acknowledge the contributions of others, and follow requirements for collaboration, research, and the use of generative artificial intelligence."),
  ("Brock University", POL, "C005", "students who engage in unauthorized use of AI will be in clear violation of the Academic Integrity Policy"),
  ("Carleton University", POL, "C006", "are both considered to be in violation of academic integrity. See Carleton’s policy on academic integrity for more information."),
  ("University of Saskatchewan", POL, "C029", "Below are two relevant sections of the USask Academic Misconduct Regulations that may apply to academic misconduct involving GenAI use."),
  ("University of Toronto", POL, "C032", "the University would typically consider a student’s use of generative AI to be use of an “unauthorized aid” under the Code of Behaviour on Academic Matters"),
  ("University of Ottawa", POL, "C053", "This includes, for example, failure to identify content generated by any technological means, including artificial intelligence."),
  ("Université Laval", POL, "C039", "le Règlement des études stipule que le plan de formation (communément appelé plan de cours) doit contenir une mention relative aux modalités d’utilisation d’outils d’intelligence artificielle."),
  ("Université du Québec à Trois-Rivières", POL, "C046", "le Règlement sur les délits relatifs aux études prévoit qu’obtenir une aide non autorisée pour une évaluation constitue un délit et que, lorsque l’utilisation de l’IA générative n’a pas été explicitement autorisée par la personne enseignante, elle peut constituer une aide non autorisée"),
  ("McMaster University", DET, "C014", "Automatic AI detection systems are not reliable and are therefore not recommended for separating student- from AI-produced work."),
  (POLY, DET, "C102", "Vous ne pouvez donc pas compter sur l’utilisation d’outils de type “Turnitin” pour assurer la détection de textes générés."),
  ("Memorial University of Newfoundland", REV, "C015", "This guidance will be reviewed and updated regularly to reflect the evolving landscape of AI and its implications for the university."),
  ("McMaster University", REV, "C013", "As “provisional”, these Guidelines will need to evolve with changes to technology, application in practice and feedback from the McMaster community."),
  ("McGill University", REV, "C009", "these guidelines are under review at the institutional level. Revised updates to the guidelines will be posted"),
  ("University of Saskatchewan", REV, "C028", "We evolve these principles and guidelines and our use based on the outcomes."),
  ("University of Waterloo", REV, "C036", "the University of Waterloo remains committed to regularly updating its resources to stay aligned with these changes."),
  ("University of Guelph", REV, "C023", "adjust expectations as required. Please check for updates to this resource"),
  ("Queen’s University", DEF, "C048", "When a syllabus is silent, assume AI use is not authorized and ask your instructor before proceeding."),
  ("University of Toronto", DEF, "C032", "The University expects students to complete assignments on their own, without any outside assistance, unless otherwise specified."),
  ("University of Toronto", COM, "C032", "In May 2024, a U of T Artificial Intelligence Task Force was established"),
  ("University of Guelph", COM, "C023", "critical initial contributions from a working group consisting of: Karl Cottenie, Associate Dean (Graduate Studies)"),
  ("University of British Columbia", CON, "C004", "with input and feedback from Lucas Wright, CTLT, and members of the UBC Student AI Council"),
  ("University of Victoria", CON, "C034", "UVic’s guidelines for the use of generative AI in research were developed in consultation with researchers and technology experts across campus."),
  ("University of Saskatchewan", PRG, "C026", "Each unit at USask should adapt these guidelines to provide discipline-specific guidance for researchers, staff, and students, as needed."),
  ("University of Toronto", PRG, "C031", "Individual graduate units may therefore issue additional guidance outlining field-specific appropriate uses"),
  ("Memorial University of Newfoundland", PRG, "C016", "Some academic units or programs may encourage a consistent statement about GAI."),
  ("University of Toronto", SYL, "C032", "We have created sample statements for instructors to include in course syllabi"),
  ("Université de Montréal", SYL, "C040", "Les plans de cours doivent indiquer explicitement dans quelles situations l’utilisation de tels outils est permise"),
  ("University of Toronto", ENV, "C032", "There are also concerns about the environmental impacts of these technologies"),
  ("Université Laval", ENV, "C038", "Tenir compte des enjeux environnementaux"),
  (POLY, ENV, "C102", "avoir des inquiétudes par rapport à la confidentialité, à la sécurité, l’empreinte écologique, le coût, etc."),
  ("Université de Montréal", ASM, "C040", "il convient de concevoir des activités d’évaluation qui exigent un travail que ces outils ne peuvent accomplir à eux seuls."),
  ("Simon Fraser University", LIT, "C021", "Strengthen your AI literacy by actively engaging with SFU-provided resources, workshops, and training"),
  ("Queen’s University", LIT, "C048", "Queen’s AI literacy modules describe the same three risks"),
  ("Université Laval", TRA, "C039", "profiter des activités de formation offertes à l'Université Laval")]:
    add("tags", "add yes", inst, tag, pid, quote, "", TRACKER if int(pid[1:]) < 59 else OURS, "2026-12-24" if int(pid[1:]) < 59 else "")

for r in out:
    t = TAG.get((r["Institution"], r["Tag"]))
    if r["Action"] in ("remove yes", "new quote") and (not t or t["Value"] != "Yes"): problems.append(f"not a yes: {r['Institution']} / {r['Tag']}")
    if r["Action"] == "add yes" and t and t["Value"] != "Not found": problems.append(f"already {t['Value']}: {r['Institution']} / {r['Tag']}")
keys = [(r["Institution"], r["Tag"]) for r in out if r["Tag"]]
problems += [f"twice: {k}" for k in set(keys) if keys.count(k) > 1]
if problems: sys.exit("\n".join(problems))
with open(OUT, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, COLS, lineterminator="\n"); w.writeheader(); w.writerows(out)
import collections
for k, v in collections.Counter((r["Group"], r["Action"]) for r in out).items(): print(*k, v)
