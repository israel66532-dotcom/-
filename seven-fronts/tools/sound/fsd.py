import json,re,sys,csv
S='/tmp/claude-0/s/259554362446/scratchpad/sound/dl/fsdmeta/'
db={}
for sp in ('dev','eval'):
    d=json.load(open(S+sp+'_clips_info_FSD50K.json'))
    for k,v in d.items(): v['sp']=sp; db[k]=v
for sp in ('dev','eval'):
    for r in csv.DictReader(open(S+sp+'.csv')): 
        if r['fname'] in db: db[r['fname']]['labels']=r['labels']
if __name__=='__main__':
    lab,kw=sys.argv[1],sys.argv[2]; lim=int(sys.argv[3]) if len(sys.argv)>3 else 60
    n=0
    for k,v in db.items():
        L=v['license']
        if 'by-nc' in L or 'sampling' in L: continue
        if lab!='-' and not re.search(lab,v.get('labels','')): continue
        t=v['title']+' '+' '.join(v['tags'])+' '+v['description']
        if not re.search(kw,t,re.I): continue
        n+=1
        if n>lim: break
        print(k,v['sp'],'0' if 'zero' in L else 'BY','|',v['title'][:60],'|',v['uploader'],'|',re.sub(r'\s+',' ',v['description'])[:170],'|',v.get('labels','')[:60])
