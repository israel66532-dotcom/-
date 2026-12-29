import json,urllib.request as U,sys
g=lambda u:json.loads(U.urlopen(U.Request(u,headers={'User-Agent':'asset-client'}),timeout=60).read())
import re
for t in ('models','textures','hdris'):
  d=g('https://api.polyhaven.com/assets?t='+t); json.dump(d,open(sys.argv[1]+'/ph/'+t+'.json','w')); print(t,len(d))
m=json.load(open(sys.argv[1]+'/ph/models.json')); print([k for k,v in m.items() if re.search(r'fence|barrier|car|vehicle|rubble|debris|ruin|wall|lamp|pole|sign|bin|trash|container|barrel|crate|bench|road|street|pipe|tank|tower|boat|stone|brick|concrete|roof|umbrella|hydrant|cable|wire|tire|tyre|utility|electric',k+' '+' '.join(v['tags']+v['categories']),re.I)])
x=json.load(open(sys.argv[1]+'/ph/textures.json')); print([k for k,v in x.items() if re.search(r'asphalt|road|burn|crater|mud|track|metal_plate|leather|paint|canvas|concrete|rust|fabric|rubble|debris|paper|camo',k+' '+' '.join(v['tags']),re.I)])
