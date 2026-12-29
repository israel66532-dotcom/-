"""Relief renderer: a height field with materials taken from CC0 scans, lit from above, to the metal parts of the interface."""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G
A='/tmp/claude-0/s/259554362446/scratchpad/audit/assets/ui/'; M='/tmp/claude-0/s/259554362446/scratchpad/news/mat/'
def tex(p): return np.asarray(Image.open(p).convert('RGB'),np.float32)/255
def norm(t): return (t-t.mean())/ (t.std()+1e-6)
PC=tex(A+'PaintedMetal006/PaintedMetal006_1K-JPG_Color.jpg'); PM=tex(A+'PaintedMetal006/PaintedMetal006_1K-JPG_Metalness.jpg')[...,0]; PN=tex(A+'PaintedMetal006/PaintedMetal006_1K-JPG_NormalGL.jpg')
rust=np.clip((PC[...,0]-PC[...,1])*3,0,1); lum=PC.mean(-1)
paintL=norm(np.where(rust>.3,np.median(lum),lum))
SC=tex(A+'Metal046B/Metal046B_1K-JPG_Color.jpg').mean(-1); steelL=norm(SC); SN=tex(A+'Metal046B/Metal046B_1K-JPG_NormalGL.jpg')
WD=norm(tex(A+'metal_plate_02/diff.jpg').mean(-1)[::2,::2]); BR=norm(tex(M+'Metal009/Metal009_1K-JPG_Color.jpg').mean(-1))
def tile(t,h,w,oy=0,ox=0): return t[np.ix_((np.arange(h)+oy)%t.shape[0],(np.arange(w)+ox)%t.shape[1])]
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lin(c): c=np.array([int(c[i:i+2],16) for i in (1,3,5)],np.float32)/255; return c**2.2
PAINT,STEEL,BRASS,DARK,GLASS=range(5)
class P:
    """A part of w x h css px, drawn at s times that size."""
    def __init__(s,w,h,sc=2,ss=2,seed=0,pad=0):
        s.w,s.h,s.sc,s.k,s.seed,s.pad=w,h,sc,sc*ss,seed,pad; w,h=w+2*pad,h+2*pad; s.ss=ss; H,W=int(round(h*s.k)),int(round(w*s.k)); s.H,s.W=H,W
        s.y,s.x=np.mgrid[0:H,0:W].astype(np.float32); s.x=(s.x+.5)/s.k-pad; s.y=(s.y+.5)/s.k-pad
        s.z=np.zeros((H,W),np.float32); s.m=np.zeros((H,W),np.int8); s.a=np.zeros((H,W),np.float32); s.sh=np.zeros((H,W),np.float32)
    # signed distances, negative inside
    def poly(s,pts):
        x,y=s.x,s.y; d=np.full(x.shape,1e9,np.float32); inside=np.zeros(x.shape,bool); n=len(pts)
        for i in range(n):
            (ax,ay),(bx,by)=pts[i],pts[(i+1)%n]; ex,ey=bx-ax,by-ay; wx,wy=x-ax,y-ay; t=np.clip((wx*ex+wy*ey)/(ex*ex+ey*ey+1e-9),0,1); d=np.minimum(d,np.hypot(wx-ex*t,wy-ey*t))
            if ay!=by: inside^=((ay>y)!=(by>y))&(x<ex*(y-ay)/ey+ax)
        return np.where(inside,-d,d)
    def cham(s,x0,y0,x1,y1,c):
        a,b,e,f=c if hasattr(c,'__len__') else (c,)*4   # tl tr br bl
        return s.poly([(x0+a,y0),(x1-b,y0),(x1,y0+b),(x1,y1-e),(x1-e,y1),(x0+f,y1),(x0,y1-f),(x0,y0+a)] if min(a,b,e,f)>0 else [p for p in [(x0+a,y0),(x1-b,y0),(x1,y0+b),(x1,y1-e),(x1-e,y1),(x0+f,y1),(x0,y1-f),(x0,y0+a)]])
    def circ(s,x,y,r): return np.hypot(s.x-x,s.y-y)-r
    def body(s,d,z=6,b=3,m=PAINT):
        """raised plate: bevel of width b up to height z"""
        t=np.clip(-d/b,0,1); s.z=np.maximum(s.z*(d>0),z*np.sin(t*np.pi/2)**.8)*1.0; s.m[d<0]=m; s.a=np.maximum(s.a,np.clip(.5-d*s.k,0,1)); return s
    def add(s,d,dz,b=1.5,m=None):
        t=sm(0,b,-d); s.z=s.z+dz*t
        if m is not None: s.m[d<0]=m
        return s
    def ring(s,d,at,w,dz,m=None):
        """a groove (dz<0) or a bead (dz>0) along the outline, at distance `at` inside it"""
        e=np.abs(d+at)-w/2; s.z+=dz*np.sqrt(np.clip(-e/(w/2),0,1)); 
        if m is not None: s.m[e<0]=m
        return s
    def hole(s,d,b=3):
        """an opening; its edge falls away and throws a shadow inward"""
        t=np.clip(-d/b,0,1); s.z=np.where(d<0,s.z*(1-t),s.z); s.hd=np.minimum(getattr(s,'hd',1e9),d); return s
    def bolt(s,x,y,r=4,m=STEEL,hexa=True):
        d=s.circ(x,y,r); s.add(s.circ(x,y,r*1.45),-1.1,.8); c=np.cos; q=s.x-x; p=s.y-y; a=np.radians(17+x*7%60)
        q,p=q*np.cos(a)-p*np.sin(a),q*np.sin(a)+p*np.cos(a); hx=np.maximum(np.abs(q),np.abs(q)*.5+np.abs(p)*.866)-r*.88
        s.add(hx if hexa else d,2.4,1.1,m); s.add(s.circ(x,y,r*.42),-.8,.7); return s
    def rivet(s,x,y,r=1.9,m=None):
        d=s.circ(x,y,r); s.z-=.5*np.clip(1-np.abs(d-.5)/.8,0,1); s.z+=np.sqrt(np.clip(1-((d+r)/r)**2,0,1))*1.7*(d<0)
        if m is not None: s.m[d<0]=m
        return s
    def render(s,paint='#4b523b',steel='#8b9189',brass='#d9a441',dark='#1b201b',wear=1.,shade=1.,rough=1.):
        k=s.k; H,W=s.H,s.W; z=s.z*k; o=s.seed*137
        n1=tile(steelL,H,W,o,o*3); n2=tile(paintL,H,W,o*2,o); n3=tile(WD,H,W,o*5,o*7); mk=tile(rust,H,W,o*3+200,o+90)
        pn=tile(PN,H,W,o*2,o)-.5; sn=tile(SN,H,W,o,o*3)-.5
        mt=[(s.m==i).astype(np.float32) for i in range(5)]; mt=[G(q,.35*s.ss) for q in mt]
        # worn paint: on outer edges, and where the scan is chipped
        cv=(z-G(z,2.2*k/2))/k; edge=np.clip(cv*2.6-.18+n3*.10+n2*.05,0,1)*wear; w=np.clip(edge*2.2,0,1)*mt[PAINT]; chip=np.clip((mk-.72)*4,0,1)*mt[PAINT]*.0; w=np.maximum(w,chip)
        gy,gx=np.gradient(z); N=np.stack([-gx+sn[...,0]*.20*rough,gy*1.0+sn[...,1]*.20*rough,np.ones_like(z)],-1)  # y up
        N[...,0]+=pn[...,0]*.25*mt[PAINT]*(1-w); N[...,1]+=pn[...,1]*.25*mt[PAINT]*(1-w); N/=np.linalg.norm(N,axis=-1,keepdims=True)
        L=np.array([-.22,.74,.63]); L=L/np.linalg.norm(L); V=np.array([0,0,1.]); Hh=(L+V)/np.linalg.norm(L+V); nl=np.clip(N@L,0,1); nh=np.clip(N@Hh,0,1)
        # shadow from what stands above, and occlusion in the corners
        S=np.zeros_like(z); 
        for i in range(1,int(9*k),max(1,k//2)): S[i:]=np.maximum(S[i:],z[:-i]-z[i:]-i*.85)
        sh=1-.6*np.clip(G(S,.5*k)/ (1.6*k),0,1); ao=np.ones_like(z)
        for q,f in ((1.2,.55),(3.5,.4),(9,.22)): ao*=1-f*np.clip((G(z,q*k)-z)/(q*k*.55),0,1)
        ry=2*N[...,2]*N[...,1]; env=.10+.34*sm(-.7,.12,ry)+.95*sm(.1,.75,ry)-.35*sm(.8,1,ry); env*=1+.05*n1
        yy=s.y/s.h; fall=1.10-.28*yy
        grime=np.clip((G(z,3*k)-z)/(3*k)*1.3+.05*n3,0,.75)
        pa=lin(paint)[None,None]*(1+.10*n2+.10*n3)[...,None]*(1-.75*grime)[...,None]; pa=pa*(1+mk[...,None]*np.array([.10,-.02,-.08]))
        c=pa*(.20+1.0*nl*sh)[...,None]+(.10*nh**26*sh+.035*env)[...,None]
        def met(col,g,br): return lin(col)[None,None]*((env*1.0+.55*nl*sh)*(1+g*n1+.05*n3)*(1-.6*grime))[...,None]+ (br*nh**60*sh)[...,None]*lin(col)[None,None]*1.6
        st=met(steel,.07,.9); bs=met(brass,.06,1.3); dk=lin(dark)[None,None]*(.25+.9*nl*sh+.25*env)[...,None]*(1+.08*n1)[...,None]
        c=c*(1-w)[...,None]+st*.85*w[...,None]
        t=sum(mt)[...,None]+1e-6; c=(c*mt[0][...,None]+st*mt[1][...,None]+bs*mt[2][...,None]+dk*mt[3][...,None]+dk*.5*mt[4][...,None])/t
        c=c*(ao*fall*shade)[...,None]*1.25; c=np.clip(c,0,None); c=c/(1+c*.28)
        a=s.a.copy()
        if hasattr(s,'hd'):   # opening: only the shadow of its edge stays
            d=s.hd; t=np.clip(-d*s.k/1.0,0,1); top=np.clip(1-(-d)/7,0,1)**2*.75; c=c*(1-t)[...,None]; a=a*(1-t)+top*t
        rgb=np.clip(c,0,1)**(1/2.2); q=np.dstack([rgb*a[...,None],a])
        if s.pad:   # soft shadow on what lies behind
            b=G(np.pad(s.a,((int(1.5*k),0),(0,0)))[:H],2.2*k,mode='constant')*.7*(1-s.a); q[...,3]=np.maximum(q[...,3],b)
        f=s.ss; h2,w2=H//f,W//f; q=q[:h2*f,:w2*f].reshape(h2,f,w2,f,4).mean((1,3)); al=q[...,3:]; q[...,:3]=np.where(al>0,q[...,:3]/np.maximum(al,1e-5),0)
        return Image.fromarray((np.clip(q,0,1)*255+.5).astype(np.uint8),'RGBA')
def over(size,parts,bg='#6d7a4e'):
    im=Image.new('RGBA',size,bg)
    for p,x,y in parts: im.alpha_composite(p,(x,y))
    return im
