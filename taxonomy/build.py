import sys,json,csv,re
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from extract import *
exec(open('taxonomy/decisions.py').read())
c=json.load(open('taxonomy/cands.json'))
res,pages=load()
url={}
for i,l in pages.items():
    for pid,u,ti,txt in l: url[pid]=u
insts=sorted(set(x['Institution'] for x in res if x['Publish']=='Yes'))
NAMES=[('Students brought in','Student-facing guidance','aud'),('Students brought in','Students or community consulted','consulted'),('Students brought in','AI literacy support for students','literacy'),
('Assessment rethought','Assessment or outcomes rethought','assessment'),('Assessment rethought','Disclosure of AI use','disclosure'),('Assessment rethought','Detectors discouraged','detectors'),
('Instructor support','Training or consultations','training'),('Instructor support','Syllabus language','syllabus'),('Instructor support','Program or discipline adaptation','program'),
('Structure','Backed by formal policy','policy'),('Structure','Named committee','committee'),('Structure','Default rule','default'),('Structure','Review cycle','review'),
('Extra','Environmental impact','environment'),('Extra','Indigenous data sovereignty','indigenous'),('Extra','Openly licensed','license')]
def trim(s,tag):
    best=None
    for rx in TC[tag]:
        m=rx.search(s)
        if m: best=m;break
    if not best or len(s)<=320: return s
    a=max(0,best.start()-120); b=min(len(s),best.end()+150)
    if b-a>360: b=a+360
    return ('…' if a>0 else '')+s[a:b].strip()+('…' if b<len(s) else '')
rows=[]
for grp,name,tag in NAMES:
    for i in insts:
        ev=None
        if tag=='aud':
            for x in res:
                if x['Institution']==i and x['Publish']=='Yes' and 'Student' in x['Audience']:
                    ev=(x['Resource ID'],x['URL'],'Written for students: '+x['Resource Title']);break
        else:
            d=D[tag]; acc=d.get('accept',{})
            if i in acc:
                v=acc[i]
                if isinstance(v,tuple): ev=(v[0],url.get(v[0]),v[1])
                else:
                    sc,pid,u,s=c[tag][i][v]; ev=(pid,u,trim(s,tag))
            elif d.get('all') and i not in d.get('reject',[]) and c[tag].get(i):
                sc,pid,u,s=c[tag][i][0]; ev=(pid,u,trim(s,tag))
        rows.append({'Institution':i,'Group':grp,'Tag':name,'Value':'Yes' if ev else 'Not found','Page ID':ev[0] if ev else '','URL':ev[1] if ev else '','Evidence (quote)':ev[2] if ev else '','Checked':'2026-12-03',
                 'Source':'Sample statement' if ev and (tag,i) in SAMPLE else '','Sample from':SAMPLE.get((tag,i),'') if ev else ''})
w=csv.DictWriter(open('taxonomy/tags-2026-12.csv','w',newline=''),fieldnames=list(rows[0]),lineterminator='\n');w.writeheader();w.writerows(rows)

from collections import Counter
cnt=Counter(r['Tag'] for r in rows if r['Value']=='Yes')
for g,n,t in NAMES: print(f'{n:35} {cnt[n]:3}')
per=Counter(r['Institution'] for r in rows if r['Value']=='Yes')
print(sorted(per.items(),key=lambda x:x[1])[:15])
print('samples',[(r['Institution'],r['Tag']) for r in rows if r['Source']])
print('missing urls',[r['Page ID'] for r in rows if r['Value']=='Yes' and not r['URL']])
