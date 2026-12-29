import json,sys,re,glob
R=re.compile(r"\b(ai|a\.i\.|ai[- ]?(generated|made)|meshy|tripo|rodin|hunyuan|midjourney|genai|generative|text[- ]to[- ]3d|image[- ]to[- ]3d)\b",re.I)
for f in sys.argv[1:]:
    d=json.load(open(f)); m=d.get('m',d)
    out=[]
    for part,txt in (('name',m.get('name','')),('desc',m.get('description') or ''),('tags',' '.join(t if isinstance(t,str) else t['name'] for t in m.get('tags',[]))),('user',str(m.get('user')))):
        for x in R.finditer(txt): out.append(part+': '+txt[max(0,x.start()-50):x.end()+50].replace('\n',' '))
    for c in ((d.get('c') or {}).get('results',[]) if isinstance(d.get('c'),dict) else []):
        for x in R.finditer(c.get('body') or ''): out.append('comment('+c['user'].get('displayName','')+'): '+c['body'][max(0,x.start()-80):x.end()+80].replace('\n',' '))
    others=[o['name'] for o in (d.get('o') or {}).get('results',[]) if R.search(o.get('name',''))]
    print(m.get('uid','?')[:8],m['name'][:40],'| src',m.get('source'),'|',out or 'clean',others or '')
