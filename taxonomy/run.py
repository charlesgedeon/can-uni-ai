import sys,json
sys.path.insert(0,'/tmp/tag')
from extract import *
res,pages=load()
insts=sorted(set(x['Institution'] for x in res if x['Publish']=='Yes'))
out={}
for tag in T:
    out[tag]={}
    for i in insts:
        hits=[]
        for pid,u,ti,txt in pages.get(i,[]):
            for sc,s in cands(txt,tag,3): hits.append((sc,pid,u,s))
        hits.sort(key=lambda x:-x[0])
        out[tag][i]=hits[:4]
json.dump(out,open('taxonomy/cands.json','w'),ensure_ascii=False)
for tag in T: print(tag, sum(1 for i in insts if out[tag][i]))
print(len(insts), sum(len(v) for v in pages.values()))
