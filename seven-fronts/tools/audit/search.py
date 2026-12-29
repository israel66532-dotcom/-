import json,re,sys,os,time,urllib.request as U,urllib.parse as P,urllib.error,io
from PIL import Image,ImageDraw
A=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Q=dict(l.split('=',1) for l in open(sys.argv[1]).read().split('\n') if '=' in l)
def g(u,t=40):
  for i in range(7):
    try: return U.urlopen(U.Request(u,headers={'User-Agent':'asset-client'}),timeout=t).read()
    except urllib.error.HTTPError as e:
      if e.code!=429 and e.code<500: raise
      time.sleep(8*(i+1))
    except Exception: time.sleep(4)
  raise RuntimeError('gave up')
bad=re.compile(r'ripp?ed|\brips?\b|extracted|world of tanks|war ?thunder|wargaming|battlefield|call of duty|\bcod\b|\barma ?\d?\b|armored warfare|minecraft|lego|\bsquad\b|steam workshop|\bgta\b|roblox|half.?life|\bcs:?go\b|counter.?strike|stalker|fallout|unturned|garry|\bai\b.?generated|meshy|tripo|not mine|credits? to|original(ly)? by|no copyright',re.I)
for k,qs in Q.items():
  fn=f'{A}/search/{k}.json'
  if os.path.exists(fn): continue
  r={}
  for q in qs.split('|'):
    for l in ('by','cc0'):
      try:
        for m in json.loads(g('https://api.sketchfab.com/v3/search?'+P.urlencode(dict(type='models',q=q.strip(),downloadable='true',license=l,count=24))))['results']: r[m['uid']]=dict(m,lic=l)
      except Exception as e: print(k,q,l,repr(e)[:100],flush=True)
      time.sleep(.6)
  o=[]
  for m in r.values():
    if not 60<m['faceCount']<600000: continue
    t=m['name']+' '+(m.get('description') or '')+' '+' '.join(x['name'] for x in m.get('tags',[])); b=bad.search(t)
    o.append(dict(k=k,uid=m['uid'],name=m['name'],by=m['user']['displayName'],faces=m['faceCount'],likes=m['likeCount'],lic=m['lic'],why=b[0] if b else '',img=sorted(m['thumbnails']['images'],key=lambda i:abs(i['width']-256))[0]['url'],desc=(m.get('description') or '')[:500]))
  o=sorted(o,key=lambda m:(bool(m['why']),-m['likes']))[:21]
  W=7;C=Image.new('RGB',(W*242,((len(o)+W-1)//W or 1)*166+18),'white');d=ImageDraw.Draw(C);d.text((4,3),k+'  '+qs,fill='blue')
  for i,m in enumerate(o):
    x,y=i%W*242,18+i//W*166
    try: C.paste(Image.open(io.BytesIO(g(m['img']))).convert('RGB').resize((240,135)),(x,y))
    except Exception: pass
    d.text((x+2,y+137),f"{i} {m['name'][:36]}\n{m['faces']}f {m['likes']}L {m['lic']} {m['by'][:14]} {m['why']}".encode('latin1','replace').decode('latin1'),fill='red' if m['why'] else 'black')
  C.save(f'{A}/search/{k}.jpg',quality=82); json.dump(o,open(fn,'w'),ensure_ascii=False,indent=1); print(k,len(o),flush=True)
