import json,io,os,sys,zipfile,urllib.request as U
A='/tmp/claude-0/s/259554362446/scratchpad/audit'
g=lambda u:U.urlopen(U.Request(u,headers={'User-Agent':'asset-client'}),timeout=100).read()
for a in sys.argv[1:]:
  key,k,res=a.split(':'); d=f'{A}/assets/{key}/{k}'
  try:
    b=g(f'https://ambientcg.com/get?file={k}_{res}.zip'); z=zipfile.ZipFile(io.BytesIO(b)); os.makedirs(d,exist_ok=True); r=[]
    for n in z.namelist():
      if n.lower().endswith(('.jpg','.png')) and '/' not in n and '..' not in n: open(d+'/'+n,'wb').write(z.read(n)); r.append(n)
    json.dump(dict(key=key,uid=k,title=k,author='ambientCG (Lennart Demes)',url='https://ambientcg.com/view?id='+k,licence='CC0 1.0',licence_url='https://docs.ambientcg.com/license/',files=r),open(d+'/provenance.json','w'),indent=1); print(key,k,r)
  except Exception as e: print('FAIL',a,repr(e)[:120])
