import glob,json,os
from PIL import Image,ImageDraw
Image.MAX_IMAGE_PIXELS=None
A='/tmp/claude-0/s/259554362446/scratchpad/audit/'
V=json.load(open(A+'tools/verdict.json'));fs=sorted(glob.glob(A+'assets/*/*/provenance.json'));W,H=300,190
def sheet(fs,o):
  c=6;C=Image.new('RGB',(c*W,-(-len(fs)//c)*(H+30)),'white');D=ImageDraw.Draw(C)
  for n,f in enumerate(fs):
    d=os.path.dirname(f);k=os.path.relpath(d,A+'assets');p=json.load(open(f));t=d+'/thumb.jpg'
    if not os.path.exists(t):
      l=[x for x in sorted(glob.glob(d+'/**/*',recursive=True)) if x.lower().endswith(('.jpg','.png'))]; q=[x for x in l if any(z in x.lower() for z in('diff','color'))] or l
      if not q: continue
      t=q[0]
    i=Image.open(t).convert('RGB');i.thumbnail((W-6,H-6));x,y=n%c*W,n//c*(H+30);C.paste(i,(x+3,y+3));r=V.get(k,'').startswith('REJ')
    D.text((x+4,y+H-2),f"{k} {p.get('triangles','')}{' REJECTED' if r else ''}",fill='red' if r else 'black');D.text((x+4,y+H+12),str(p.get('title',''))[:44].encode('ascii','ignore').decode(),fill='black')
  C.save(o,quality=85)
m=[f for f in fs if json.load(open(f)).get('triangles')];sheet(m,A+'assets/contact_models.jpg');sheet([f for f in fs if f not in m],A+'assets/contact_textures.jpg');print(len(m),len(fs)-len(m))
bad=[f for f in fs if not(json.load(open(f)).get('licence') and json.load(open(f)).get('url'))];print('no licence/url',bad)
print('no verdict',[os.path.relpath(os.path.dirname(f),A+'assets') for f in fs if os.path.relpath(os.path.dirname(f),A+'assets') not in V])
