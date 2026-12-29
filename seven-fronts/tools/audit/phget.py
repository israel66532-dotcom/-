import json,os,sys,urllib.request as U,concurrent.futures as F
A='/tmp/claude-0/s/259554362446/scratchpad/audit'
def g(u):
  for i in range(4):
    try: return U.urlopen(U.Request(u,headers={'User-Agent':'asset-client'}),timeout=90).read()
    except Exception as e: x=e
  raise x
M=json.load(open(A+'/ph/models.json'));T=json.load(open(A+'/ph/textures.json'))
def save(p,u):
  os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'wb').write(g(u))
def prov(d,k,meta,**x):
  json.dump(dict(key=os.path.basename(os.path.dirname(d)),uid=k,title=meta['name'],author=', '.join(meta['authors']),url='https://polyhaven.com/a/'+k,licence='CC0 1.0',licence_url='https://polyhaven.com/license',tags=meta['tags'],**x),open(d+'/provenance.json','w'),indent=1)
def mod(key,k,res='1k'):
  d=f'{A}/assets/{key}/{k}'; f=json.loads(g('https://api.polyhaven.com/files/'+k))['gltf'][res]['gltf']; save(f'{d}/{k}.gltf',f['url'])
  for p,v in f.get('include',{}).items():
    assert '..' not in p; save(f'{d}/{p}',v['url'])
  j=json.load(open(f'{d}/{k}.gltf')); n=sum(j['accessors'][p['indices']]['count']//3 for m in j['meshes'] for p in m['primitives'] if 'indices' in p)
  open(d+'/thumb.jpg','wb').write(g(f'https://cdn.polyhaven.com/asset_img/thumbs/{k}.png?width=720&height=405'))
  prov(d,k,M[k],triangles=n,meshes=len(j['meshes']),textures=len(j.get('images',[])),file=k+'.gltf'); return key,k,n
def tex(key,k,res='2k'):
  d=f'{A}/assets/{key}/{k}'; f=json.loads(g('https://api.polyhaven.com/files/'+k)); r=[]
  for a,b in (('Diffuse','diff'),('nor_gl','nor'),('arm','arm'),('Displacement','disp')):
    if a in f: save(f'{d}/{b}.jpg',f[a][res]['jpg']['url']); r.append(b)
  open(d+'/thumb.jpg','wb').write(g(f'https://cdn.polyhaven.com/asset_img/thumbs/{k}.png?width=720&height=405'))
  prov(d,k,T[k],maps=r,resolution=res,dimensions_mm=T[k].get('dimensions')); return key,k,r
J=[(tex if a[0]=='t' else mod,a[1],a[2]) for a in (x.split(':') for x in sys.argv[1:])]
with F.ThreadPoolExecutor(3) as x:
  for j in [x.submit(*q) for q in J]:
    try: print(*j.result())
    except Exception as e: print('FAIL',repr(e)[:200])
