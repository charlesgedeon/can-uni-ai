import csv,os,re,json,sys,unicodedata
import os as _o; ROOT=_o.path.dirname(_o.path.dirname(_o.path.abspath(__file__)))
AI=re.compile(r'\b(AI|IA|IAg|GenAI|GAI|ChatGPT|LLMs?|Copilot)\b|artificial intelligence|intelligence artificielle|generative|générative',re.I)
W=r'[\s\S]{0,%d}'
T={
'consulted':[r'consult(ed|ation|ations|ative)\b.{0,120}\b(students?|community|campus|faculty, staff|learners|étudiant|communauté)',r'\b(students?|community|étudiant\w*|communauté)\b.{0,80}\b(were|was|have been|been)\s+consulted',r'\bstudent (representatives?|members?|union|society|association|senators?|partners?|voices?)\b.{0,120}\b(committee|working group|task force|council|consult|feedback|input)',r'(committee|working group|task force|groupe de travail|comité).{0,160}\b(students?|étudiant\w*|undergraduate|graduate student)',r'\b(town halls?|focus groups?|surveys? of students|student survey|student input|student feedback|input from students|feedback from (the )?(campus|community|students))',r'association(s)? (des )?étudiant|consultation(s)? (auprès|de la communauté|des communautés|menée)',r'(students?|étudiant\w*).{0,60}\b(co-?creat|co-?design|helped (develop|shape|create|write)|participated in (developing|the development))'],
'literacy':[r'\b(workshops?|modules?|tutorials?|webinars?|training|online course|self-paced|sessions?|ateliers?|formations?)\b.{0,120}\b(for|to help|help|to support|support|pour|destinée?s? aux)\b.{0,30}\b(students?|learners|étudiant\w*)',r'\b(students?|learners|étudiant\w*)\b.{0,60}\b(workshops?|modules?|tutorials?|webinars?|training hub|ateliers?|formations?)\b',r'\bAI literacy\b.{0,80}\b(students?|learners)|\b(students?|learners)\b.{0,80}\bAI literacy\b|littératie (numérique|en IA|de l.IA).{0,80}étudiant'],
'assessment':[r'\b(re-?design(ing)?|re-?think(ing)?|re-?imagin(e|ing)|adapt(ing)?|modify(ing)?|revis(e|ing))\b.{0,40}\bassessments?\b',r'\bassessments?\b.{0,20}\b(re-?design|design)\b',r'\bauthentic assessments?\b|\boral (exams?|assessments?|defen[cs]es?)|\bin-class (writing|assessments?|tasks?)|\bAI Assessment Scale\b|\bAIAS\b|\btwo-lane\b|\bprocess-based (assessment|grading)|\bassessment design\b|\bassessment strateg(y|ies)\b',r'\blearning outcomes?\b.{0,100}\b(AI|GenAI|generative)|\b(AI|GenAI|generative AI)\b.{0,100}\blearning outcomes?\b',r'(repenser|revoir|adapter|concevoir|conception)\b.{0,40}\bévaluations?\b|évaluations? authentiques?|examens? oraux|niveaux d.utilisation|échelle d.utilisation|\bniveaux? (d.usage|IA)\b'],
'disclosure':[r'\bdisclos(e|ure|ing)\b',r'\backnowledg(e|ing|ement)\b.{0,60}\b(use|AI|GenAI|tools?|ChatGPT)',r'\b(cite|citing|citation)\b.{0,40}\b(AI|GenAI|ChatGPT|generative|tools?)\b',r'\bdeclar(e|ation|ing)\b.{0,40}\b(use|AI|GenAI)',r'\b(AI|GenAI) (use|usage) statement|keep (a |an )?(record|log|copy)|\bchat (history|logs?|transcripts?)|\bprompts? (and|&) (outputs?|responses?)',r'\bdéclar(er|ation)\b|\bciter\b.{0,40}\b(IA|outil)|mentionner.{0,40}utilisation'],
'detectors':[r'\bdetect(ors?|ion tools?|ion software|ion)\b.{0,250}\b(not recommend|discourag|unreliable|not reliable|should not|do not use|don.t use|not be used|not support|inaccura|false positives?|disabled|turned off|no longer|not permitted|not approved|cannot reliably|biased|not endorse)',r'\b(not recommend|discourag|unreliable|should not|do not use|not support|not endorse|cannot reliably)\b.{0,150}\bdetect',r'\bdétect\w*\b.{0,250}\b(pas fiables?|peu fiables?|déconseill|ne (doit|doivent|devrait|devraient) pas|faux positifs?|proscrit|n.est pas recommand|ne recommande pas)'],
'training':[r'\b(workshops?|webinars?|training|consultations?|communit(y|ies) of practice|learning communit|institutes?|course design support|office hours|one-on-one|1:1|drop-in|ateliers?|formations?|communauté de pratique|accompagnement)\b.{0,120}\b(instructors?|faculty|educators?|teaching staff|teachers?|enseignant\w*|professeur\w*|personnel enseignant|chargé\w* de cours)',r'\b(instructors?|faculty|educators?|enseignant\w*|professeur\w*)\b.{0,80}\b(workshops?|webinars?|training|consultations?|community of practice|ateliers?|formations?)\b',r'\b(book|request|schedule|contact).{0,40}\b(a )?consultation'],
'syllabus':[r'\b(syllabus|syllabi|course outlines?|plans? de cours)\b.{0,100}\b(statements?|language|templates?|samples?|examples?|wording|clauses?|énoncés?|modèles?|exemples?|libellés?)',r'\b(sample|example|template|suggested|model)\b.{0,40}\b(syllabus|syllabi|course outline)',r'\b(must|required to|shall|should|doivent|doit)\b.{0,60}\b(syllabus|syllabi|course outline|plan de cours)'],
'program':[r'\b(program|programme|department|departmental|faculty|discipline|unit)[- ](level|specific)\b',r'\b(programs?|departments?|faculties|disciplines?|programmes?|départements?|facultés?)\b.{0,40}\b(may|can|should|will|are encouraged to|peuvent|pourront|devraient)\b.{0,60}\b(set|develop|adopt|establish|create|define|determine|adapt|own|guidelines?|polic|rules|lignes|règles|balises)',r'\bvar(y|ies) (by|across|between) (disciplines?|programs?|departments?|faculties)|differ(s)? (by|across) disciplines?|disciplinary (norms|contexts?|differences)'],
'policy':[r'\bsenate\b.{0,150}\b(AI|GenAI|generative|artificial)|\b(AI|GenAI|generative|artificial)\b.{0,150}\bsenate\b',r'\bboard of governors\b.{0,150}\b(AI|generative|artificial)|\b(AI|generative|artificial)\b.{0,150}\bboard of governors\b',r'\b(conseil d.administration|commission des études|conseil universitaire|règlement)\b.{0,150}\b(IA|intelligence artificielle)|\b(IA|intelligence artificielle)\b.{0,150}\b(conseil d.administration|commission des études|règlement)',r'\bpolicy\s+(no\.?\s*)?[A-Z]{0,3}-?\d+(\.\d+)?\b.{0,150}\b(AI|GenAI|generative|artificial)|\b(AI|GenAI|generative|artificial)\b.{0,150}\bpolicy\s+(no\.?\s*)?[A-Z]{0,3}-?\d+(\.\d+)?\b'],
'committee':[r'\b(committee|working group|task ?force|advisory (group|council|board)|steering (group|committee)|council|comité|groupe de travail|instance)\b.{0,120}\b(AI|GenAI|artificial intelligence|IA|intelligence artificielle|generative)',r'\b(AI|GenAI|artificial intelligence|IA|intelligence artificielle|generative)\b.{0,60}\b(committee|working group|task ?force|advisory (group|council)|steering committee|comité|groupe de travail)'],
'default':[r'\bunless\b.{0,60}\b(permitted|authori[sz]ed|allowed|specified|stated|indicated|explicitly|expressly|instructed|approved)',r'\bonly (if|when|where)\b.{0,60}\b(permitted|authori[sz]ed|allowed|explicitly|expressly|approved)',r'\bby default\b|\bin the absence of\b|\bdefault (position|rule|expectation)',r'\b(if|where|when)\b.{0,40}\b(syllabus|course outline|instructor)\b.{0,40}\b(does not|doesn.t|is silent|has not)\b',r'\bsauf (indication|autorisation|mention|avis)|\bà moins (qu|d)|\bpar défaut\b|\ben l.absence\b|explicitement autoris'],
'review':[r'\b(reviewed|updated|revisited|revised|refreshed)\s+(annually|regularly|each|every|periodically|on a regular|at least|as needed|yearly|twice)',r'\bliving document\b|\breview (date|cycle|period)\b|\bnext review\b|\bwill be (reviewed|updated|revisited|revised)\b|\bregularly (reviewed|updated|revisited|revised)\b|\bannual review\b',r'\b(révis\w*|actualis\w*|mis\w* à jour)\b.{0,30}\b(annuellement|régulièrement|chaque|périodiquement|tous les)|document évolutif|révision (annuelle|périodique)'],
'environment':[r'\benvironment(al)?\b.{0,40}\b(impacts?|costs?|footprint|consequences|concerns?|effects?|sustainab)',r'\bcarbon\b|\benergy (use|usage|consumption|demands?|intensive)|\bwater (use|usage|consumption)|\bsustainability\b',r'empreinte (écologique|environnementale|carbone)|impacts? environnement|consommation (d.énergie|énergétique|d.eau|électrique)|\bdurabilité\b|écologique'],
'indigenous':[r'\bindigenous\b|\bautochtone|\bfirst nations\b|\bOCAP\b|\binuit\b|\bmétis\b'],
'license':[r'creative commons|\bCC[ -]BY|sous licence CC|licence CC|license CC'],
}
TC={k:[re.compile(p,re.I) for p in v] for k,v in T.items()}
def norm(t): return unicodedata.normalize('NFC',re.sub(r'\s+',' ',t)).replace('’',"'")
def load():
    res=list(csv.DictReader(open(ROOT+'/data/resources.csv')))
    pages={}
    for x in res:
        if x['Publish']!='Yes': continue
        p=ROOT+'/reports/pages/'+x['Resource ID']+'.txt'
        if os.path.exists(p):
            t=open(p).read(); u=re.search(r'Final URL: (\S+)',t); 
            pages.setdefault(x['Institution'],[]).append((x['Resource ID'],u.group(1) if u else x['URL'],x['Resource Title'],t.split('\n',5)[-1]))
    tp=ROOT+'/taxonomy/pages.csv'
    if os.path.exists(tp):
        for x in csv.DictReader(open(tp)):
            p=ROOT+'/taxonomy/pages/'+x['Page ID']+'.txt'
            if os.path.exists(p):
                t=open(p).read(); u=re.search(r'Final URL: (\S+)',t); ti=re.search(r'Title: (.*)',t)
                pages.setdefault(x['Institution'],[]).append((x['Page ID'],u.group(1) if u else x['URL'],ti.group(1) if ti else '',t.split('\n',5)[-1]))
    return res,pages
def cands(text,tag,maxn=4):
    t=norm(text); out=[]
    for rx in TC[tag]:
        for m in rx.finditer(t):
            s=max(0,m.start()-160); e=min(len(t),m.end()+160)
            # snap to sentence-ish
            a=t.rfind('. ',s-80,m.start()); a=a+2 if a!=-1 and a>=s-80 else s
            b=t.find('. ',m.end(),e+120); b=b+1 if b!=-1 else e
            snip=t[a:b].strip()
            score=(2 if AI.search(snip) else 0)
            out.append((score,snip[:450]))
            if len(out)>40: break
    out.sort(key=lambda x:-x[0]); seen=set(); r=[]
    for sc,s in out:
        k=s[:80]
        if k in seen: continue
        seen.add(k); r.append((sc,s))
    return r[:maxn]
if __name__=='__main__':
    res,pages=load()
    tag=sys.argv[1]; only=sys.argv[2] if len(sys.argv)>2 else None
    insts=sorted(set(x['Institution'] for x in res if x['Publish']=='Yes'))
    for i in insts:
        if only and only not in i: continue
        hits=[]
        for pid,u,ti,txt in pages.get(i,[]):
            for sc,s in cands(txt,tag,2): hits.append((sc,pid,s))
        hits.sort(key=lambda x:-x[0])
        print('==',i, '' if hits else '— none')
        for sc,pid,s in hits[:3]: print('  ',pid,'|',s[:330])
