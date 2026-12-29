# python3 -I read.py a.png ...  separation of units from the ground round them (sRGB 0-255), from the .json beside each shot
import sys,json
import numpy as np
from PIL import Image
for f in sys.argv[1:]:
    im=np.asarray(Image.open(f).convert('RGB')).astype(float); L=im@[.2126,.7152,.0722]; H,W=L.shape; yy,xx=np.mgrid[0:H,0:W]; out={}
    print(f.split('/')[-1],'mean',round(L[60:640,100:1300].mean(),1))
    for k,t,b,x,y,r in json.load(open(f[:-4]+'.json')):
        if not(110<x<1300 and 60<y<640) or (x<500 and y>640) or b: continue
        r=max(r,9); d=np.hypot(xx-x,yy-y); a=im[d<r*.6]; g=im[(d>r*1.5)&(d<r*2.4)]
        dl=a.mean(0)-g.mean(0); out.setdefault((k,t),[]).append((a.mean(),g.mean(),np.linalg.norm(dl)))
    for k,v in sorted(out.items()): m=np.mean(v,0); print('  %-10s t%d n%d unit %5.1f ground %5.1f dist %5.1f'%(*k,len(v),*m))
