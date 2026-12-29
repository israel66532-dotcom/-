import sys,re,collections
S='/tmp/claude-0/s/259554362446/scratchpad/sound';sys.path.insert(0,S+'/tools')
import fsd
src=open(S+'/tools/cut.py').read();a=src.index('D={ #');b=src.index('def main')
use=collections.OrderedDict()
import cut
rec=[]
cut.L=lambda k,*a,**o:(rec.append(k),(None,0))[1]
cut.eng=lambda k,*a,**o:[cut.L(k)]
ns=dict(vars(cut));
name=None
# evaluate entry by entry so that each source is tied to its game sound
for m in re.finditer(r"^(?:AMB=\{[^\n]*\n)?.*",'',re.M): pass
import ast
tree=ast.parse(src[a:b])
for st in tree.body:
    d=st.value
    for k,v in zip(d.keys,d.values):
        rec.clear(); val=eval(compile(ast.Expression(v),'x','eval'),ns)
        if st.targets[0].id=='AMB': rec.extend(x[0] for x in val[2])
        for r in rec:
            u=use.setdefault('fire' if '/' in r else r,[]); n=ast.literal_eval(k).rstrip('~')
            if n not in u: u.append(n)
L=['[Sounds]',
'Recordings; every one is a real recording, changed for the game: cut, filtered, levelled, some pitched or layered with each other, mixed to mono and encoded as Opus.',
'Names in square brackets are the sounds of the game that use the recording. The music, the siren and the interface tones are original and belong to the game.',
'The Freesound clips were taken from the data set FSD50K by Eduardo Fonseca, Xavier Favory, Jordi Pons, Frederic Font and Xavier Serra (https://zenodo.org/record/4060432), CC BY 4.0; each clip keeps the licence named here.',
'"The Free Firearm Sound Library" by Ben Jaszczak, Brian Nelson, Kevin Heras and Matthew Nanney (Still North Media), https://archive.org/details/the-free-firearm-sound-effects-library-by-still-north-media, CC0 ['+', '.join(use.pop('fire'))+']',
'"NASA Marshall Fires Up Motor to Prepare for Moon Landings" (hybrid rocket motor test firing) by NASA, https://images.nasa.gov/details/PSI_Test-ID_28, public domain; no endorsement by NASA is implied ['+', '.join(use.pop('psi'))+']']
by=[];z=[]
for k,u in use.items():
    d=fsd.db[k];l=d['license'];B='/by/' in l
    assert B or 'zero' in l,(k,l)
    t=re.sub(r'\s+',' ',d['title']).strip();lic='CC BY '+re.search(r'/by/([\d.]+)',l)[1] if B else 'CC0'
    (by if B else z).append(f'"{t}" by {d["uploader"]}, https://freesound.org/people/{d["uploader"].replace(" ","%20")}/sounds/{k}/, {lic} [{", ".join(u)}]')
L+=by+z+['CC BY 3.0: https://creativecommons.org/licenses/by/3.0/ — CC0: https://creativecommons.org/publicdomain/zero/1.0/','']
p='/home/user/-/seven-fronts/public/CREDITS.txt';s=open(p,encoding='utf8').read()
s=re.sub(r'\[Sounds\]\n.*?(?=^\[)','',s,flags=re.S|re.M); i=s.index('[Interface]'); open(p,'w',encoding='utf8').write(s[:i]+'\n'.join(L)+'\n'+s[i:])
print(len(by),'BY',len(z),'CC0');print('\n'.join(L))
