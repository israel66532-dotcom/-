import json,sys,os
A='/tmp/claude-0/s/259554362446/scratchpad/audit/search/'
for a in sys.argv[1:]:
  k,i=a.split(':')
  L=json.load(open(A+k+'.json'))
  for j in i.split(','): m=L[int(j)]; print(f"[{k}:{j}] {m['uid']} {m['name']} | {m['by']} | {m['faces']}f {m['lic']} | {' '.join(m['desc'].split())[:330]}")
