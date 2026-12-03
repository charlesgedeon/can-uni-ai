import csv,json,re,unicodedata,collections
R='data/'
def fold(s): return ''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')
def slug(s): return re.sub(r'^-+|-+$','',re.sub(r'[^a-z0-9]+','-',re.sub(r"['\"’]",'',fold(s))))
abbr={'Alberta':'AB','British Columbia':'BC','Manitoba':'MB','New Brunswick':'NB','Newfoundland and Labrador':'NL','Nova Scotia':'NS','Ontario':'ON','Prince Edward Island':'PE','Quebec':'QC','Québec':'QC','Saskatchewan':'SK'}
docs=collections.defaultdict(list)
for r in csv.DictReader(open(R+'resources.csv')):
    if r['Publish']!='Yes': continue
    docs[r['Institution']].append({'t':r['Resource Title'],'u':r['URL'],'k':r['Document Type'],'by':r['Issued By'],'a':r['Audience'],'l':r['Language']})
insts=[]
for r in csv.DictReader(open(R+'institutions.csv')):
    if r['Publish']!='Yes': continue
    n=r['Institution']
    insts.append({'s':slug(n),'n':n,'p':abbr.get(r['Province'],r['Province']),'prov':r['Province'],'c':r['City'],'lang':r['Language of Instruction'],'d':docs.get(n,[])})
insts.sort(key=lambda i:fold(i['n']))
ev=[]
for x in csv.DictReader(open('prototype/tags-2026-12.csv')):
    if x['Value']=='Yes':
        q=x['Evidence (quote)'].strip()
        ev.append({'i':x['Institution'],'t':x['Tag'],'q':q[:320]+('…' if len(q)>320 else ''),'u':x['URL']})
names={i['n'] for i in insts}
assert all(e['i'] in names for e in ev)
ins=[]
for r in csv.DictReader(open(R+'insights.csv')):
    if r['Publish']!='Yes': continue
    ins.append({'id':slug(r['Title'])[:60],'o':float(r['Order'] or 0),'title':r['Title'],'sum':r['Summary'],'body':r['Body (Markdown)']})
ins.sort(key=lambda x:x['o'])
data={'insts':insts,'ev':ev,'insights':ins}
js='window.DATA = '+json.dumps(data,ensure_ascii=False).replace('</','<\\/')+';\n'
open('prototype/data.js','w').write(js)
print(len(insts),len(ev),len(ins),len(js))
