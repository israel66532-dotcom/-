# fetch.py <listfile>: lines "key uid"; sequential, 429 backoff; glb preferred
import json,os,sys,time,struct,io,zipfile,urllib.request as U,urllib.error
A='/tmp/claude-0/s/259554362446/scratchpad/audit'
def g(u,t=240):
  for i in range(9):
    try: return U.urlopen(U.Request(u,headers={'User-Agent':'asset-client'}),timeout=t).read()
    except urllib.error.HTTPError as e:
      if e.code!=429 and e.code<500: raise
      print('  wait',e.code,flush=True); time.sleep(min(240,20*(i+1)))
    except Exception as e: print('  retry',repr(e)[:80],flush=True); time.sleep(6)
  raise RuntimeError('gave up')
def info(j,b):
  acc=j.get('accessors',[]);n=0;V=[]
  cnt=[]
  for m in j.get('meshes',[]):
    c=0
    for p in m['primitives']:
      if p.get('mode',4)==4: c+=acc[p['indices']]['count']//3 if 'indices' in p else acc[p['attributes']['POSITION']]['count']//3
    cnt.append(c)
  n=sum(cnt[x['mesh']] for x in j.get('nodes',[]) if 'mesh' in x)
  return dict(triangles=n,meshes=len(cnt),materials=[m.get('name') for m in j.get('materials',[])][:30],textures=len(j.get('images',[])),images=[im.get('name') or im.get('uri') for im in j.get('images',[])][:40])
for l in open(sys.argv[1]):
  l=l.split()
  if len(l)<2: continue
  k,u=l[:2]; d=f'{A}/assets/{k}/{u[:8]}'
  if os.path.exists(d+'/provenance.json'): continue
  try:
    m=json.loads(g('https://api.sketchfab.com/v3/models/'+u)); lic=m.get('license') or {}
    if lic.get('slug') not in ('by','cc0'): print(k,u,'LICENCE',lic.get('label')); continue
    dl=json.loads(g(f'https://api.sketchfab.com/v3/models/{u}/download')); os.makedirs(d,exist_ok=True)
    f='glb' if 'glb' in dl else 'gltf'; b=g(dl[f]['url'],600); fn='model.glb' if f=='glb' else 'model.zip'; open(d+'/'+fn,'wb').write(b)
    if f=='glb': n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n])
    else: z=zipfile.ZipFile(io.BytesIO(b)); j=json.loads(z.read([x for x in z.namelist() if x.endswith('.gltf')][0]))
    th=sorted(m['thumbnails']['images'],key=lambda i:abs(i['width']-720))[0]['url']; open(d+'/thumb.jpg','wb').write(g(th))
    p=dict(key=k,uid=u,title=m['name'],author=m['user']['displayName'],author_url=m['user']['profileUrl'],url=m['viewerUrl'],licence=lic.get('label'),licence_url=lic.get('url'),published=m.get('publishedAt'),description=(m.get('description') or '')[:1500],tags=[t['name'] for t in m.get('tags',[])],file=fn,bytes=len(b),**info(j,b)); json.dump(p,open(d+'/provenance.json','w'),ensure_ascii=False,indent=1)
    print(k,u[:8],m['name'][:40],lic.get('slug'),p['triangles'],'tris',p['textures'],'tex',f'{len(b)/1e6:.1f}MB',flush=True)
  except Exception as e: print('FAIL',k,u,repr(e)[:160],flush=True)
  time.sleep(2)
