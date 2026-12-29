# writes the [Scenery props] section of public/CREDITS.txt from the built parts; AI=1 also asks the model site for author statements
import json,re,os,time,urllib.request as U
S='/tmp/claude-0/s/259554362446/scratchpad/'; ix=json.load(open(S+'props/dist/index.json')); rows=[]
EXTRA_LICENCE={'CC Attribution':'CC BY 4.0','CC BY 4.0':'CC BY 4.0','CC0 1.0':'CC0 1.0','CC0 Public Domain':'CC0 1.0'}
for c in sorted({p['src'] for p in ix['parts'].values()}):
    if c.startswith('bext/'):
        p=json.load(open(S+'bext/prov/'+c[5:]+'.json')); r=(p['name'],p['user'].get('displayName') or p['user']['username'],p['viewerUrl'],{'by':'CC BY 4.0','cc0':'CC0 1.0'}[p['license']['slug']],c[5:])
    else:
        p=json.load(open(S+'audit/assets/'+c+'/provenance.json')); r=(p['title'],p['author'],p['url'],EXTRA_LICENCE[p['licence']],p['uid'])
    rows.append(r)
if os.environ.get('AI'):
    for r in rows:
        if len(r[4])!=32: continue
        try: d=json.loads(U.urlopen(U.Request('https://api.sketchfab.com/v3/models/'+r[4],headers={'User-Agent':'asset-client'}),timeout=60).read())
        except Exception as e: print('ERR',r[0],e); continue
        t=' '.join(x['name'] for x in d.get('tags',[]))+' | '+(d.get('description') or '').replace('\n',' ')
        print(r[0],'|',(d.get('license') or {}).get('slug') or (d.get('license') or {}).get('label'),'| ai fields',{q:d[q] for q in d if re.search(r'(^|_|[a-z])(ai|AI)([A-Z_]|$)',q) and not isinstance(d[q],(dict,list))},'| HIT',re.findall(r'.{0,50}(?:\bai\b|generat|meshy|tripo|hunyuan|rodin|midjourney|prompt|sora|ripped|from the game).{0,60}',t,re.I)[:4]); time.sleep(1.5)
head='''Scenery (ruins, rubble, fences, field walls, boats, street furniture, energy and port pieces) is assembled from parts of the models listed
here (CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ , CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/). Every one was
modified for the game: polygon count reduced, pieces removed or separated, resized, colours re-graded, textures repacked into shared sheets.
Further pieces come from the models listed under [Buildings and props]; parked cars from those under [Civil life].'''
body='\n'.join('"%s" by %s, %s, %s, modified'%(re.sub(r'\s+',' ',r[0]).strip(),r[1],r[2],r[3]) for r in sorted(rows,key=lambda r:r[0].lower()))
f='/home/user/-/seven-fronts/public/CREDITS.txt'; t=open(f).read(); tag='[Scenery props]'; sec=tag+'\n'+head+'\n'+body+'\n\n'
if tag in t:
    a=t.index(tag); b=t.index('\n[',a+5)+1; t=t[:a]+sec+t[b:]
else:
    a=t.index('[Civil life]'); t=t[:a]+sec+t[a:]
open(f,'w').write(t); print(len(rows),'models credited')
