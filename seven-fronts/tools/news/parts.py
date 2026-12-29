from relief import *
import math,sys
O='/home/user/-/seven-fronts/assets/ui/'
BZ=9
def module(w,h,hole,tl=28,tr=28,seed=0,pad=6,foot=8):
    p=P(w,h,2,2,seed,pad); d=p.cham(1,1,w-1,h+foot,(tl,tr,.01,.01)); l,t,r,b=hole
    p.body(d,BZ,3.2); p.ring(d,7.6,1.7,-1.5,BRASS)
    q=p.cham(l-5.5,t-5.5,w-r+5.5,h-b+5.5,(17,17,8,8)); p.add(q,1.7,1.3,STEEL)
    p.hole(p.cham(l,t,w-r,h-b,(14,14,5,5)),3.4)
    for x in (23,w-23): p.bolt(x,22.5,3.5)
    return p
def deck(w,h,seed=1):
    p=P(w,h,2,2,seed,6); d=p.cham(-19,1,w+19,h+19,.01); p.body(d,BZ-1.5,3); p.ring(d,7.4,1.6,-1.4,BRASS); return p
def bay(w,h,c=6,seed=2,rim=2.6):
    p=P(w,h,2,2,seed); d=p.cham(.3,.3,w-.3,h-.3,c); p.body(d,3,1.5,STEEL); e=p.cham(rim,rim,w-rim,h-rim,max(1,c-rim*.55)); p.add(e,-5.5,2.2,DARK); return p
def plate(w,h,seed=4):
    p=P(w,h,2,2,seed,6); O_=[(1,h-1),(29,17),(56,17),(69,1.5),(w-69,1.5),(w-56,17),(w-29,17),(w-1,h-1)]; d=p.poly(O_); p.body(d,BZ,3.2); p.ring(d,6.4,1.5,-1.3,BRASS)
    q=p.cham(64,8.5,w-64,h-5,9); p.add(q,2.2,1.6,STEEL); p.ring(q,2.8,1.2,.8,BRASS); p.add(p.cham(69.5,14,w-69.5,h-10.5,5),-7.5,2.4,DARK)
    for x in (43,w-43): p.bolt(x,h-17,4.8)
    return p
def tab(w,h,seed=5,cut=13):
    p=P(w,h,2,2,seed,6); d=p.poly([(1,h+18),(1,cut),(cut,1),(w-cut,1),(w-1,cut),(w-1,h+18)]); p.body(d,BZ-2,2.6); p.ring(d,5.4,1.3,-1.1,BRASS); return p
def shoulder(w,h,seed=6):
    p=P(w,h,2,2,seed,6); d=p.poly([(-19,1),(9,1),(w-3,h-1),(w-3,h+19),(-19,h+19)]); p.body(d,BZ-1,3); p.ring(d,6.8,1.5,-1.3,BRASS); return p
def cardf(w,h,seed=7,m=STEEL):
    p=P(w,h,2,2,seed); d=p.cham(.3,.3,w-.3,h-.3,6); p.body(d,3.4,1.5,m); p.hole(p.cham(3.2,3.2,w-3.2,h-3.2,4.4),1.2); return p
def key(w,h,seed=8,c=7,down=False,z=6,line=True):
    p=P(w,h,2,2,seed); p.body(p.cham(.3,.3,w-.3,h-.3,c),1.2,1,DARK); d=p.cham(2.2,2.2,w-2.2,h-2.2,c-1.2); p.a=np.maximum(p.a,0); t=np.clip(-d/2.6,0,1)
    p.z=np.where(d<0,1.2+(1.2 if down else z)*np.sin(t*np.pi/2)**.8,p.z); p.m[d<0]=PAINT
    if line: p.ring(d,4.6,1,-.8,BRASS if down else None)
    return p
def win(w,h,seed=12):
    p=P(w,h,2,2,seed,6); d=p.cham(1,1,w-1,h-1,30); p.body(d,BZ,3.2); p.ring(d,7.6,1.7,-1.5,BRASS); q=p.cham(19,19,w-19,h-19,20); p.add(q,1.8,1.4,STEEL); p.ring(q,2.8,1.1,.6,BRASS)
    e=p.cham(24.5,24.5,w-24.5,h-24.5,17); p.add(e,-8,2.6,DARK)
    for x in (23.5,w-23.5):
        for y in (23.5,h-23.5): p.bolt(x,y,3.6)
    return p
def thin(w,h,seed=13,c=8):
    p=P(w,h,2,2,seed,4); d=p.cham(.5,.5,w-.5,h-.5,c); p.body(d,4,2,STEEL); q=p.cham(3.4,3.4,w-3.4,h-3.4,c-1.6); p.add(q,.4,.6,BRASS); p.add(p.cham(4.8,4.8,w-4.8,h-4.8,c-2.2),-5,1.8,DARK); return p
def sheet(w,h,seed=14,c=8):
    p=P(w,h,2,2,seed,4); d=p.cham(.5,.5,w-.5,h-.5,c); p.body(d,5,2.4); p.ring(d,5,1.2,-.9,STEEL); return p
def groove(w,h,seed=9):
    p=P(w,h,2,2,seed); d=p.cham(.3,.3,w-.3,h-.3,4); p.body(d,2.4,1.2,STEEL); p.add(p.cham(2.4,2.4,w-2.4,h-2.4,2.8),-5,1.8,DARK); return p
def lamp(col,on,r=9):
    p=P(24,24,2,3,11); d=p.circ(12,12,10.5); p.body(d,3,1.5,BRASS); p.add(p.circ(12,12,8),-3,1.2,DARK); im=np.asarray(p.render(),np.float32)/255; H=im.shape[0]
    y,x=np.mgrid[0:H,0:H]; x=(x+.5)/2-12; y=(y+.5)/2-12; q=np.hypot(x,y); a=np.clip((7.2-q)*2,0,1)[...,None]; c=lin(col)**(1/2.2)
    k=(1.15-.5*(q/7)**2+.25*sm(2,7,y))[...,None] if on else (.34+.22*sm(-2,7,y))[...,None]; b=c*k+(np.exp(-(q/3.4)**2)[...,None]*.55 if on else 0)+np.exp(-((x/2.6)**2+((y+3.6)/1.5)**2))[...,None]*(.6 if on else .35)
    im=im.copy(); im[...,:3]=im[...,:3]*(1-a)+np.clip(b,0,1)*a; print(a.max(),b.max())
    return Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8),'RGBA')
def save(n,im,q=88): im.save(O+n+'.webp',quality=q,method=6,alpha_quality=90); im.save('out/'+n+'.png')
if __name__=='__main__':
    import os,glob; os.makedirs(O,exist_ok=True); from crest import crest
    J={
     'mod':lambda:module(258,262,(20,26,20,18)).render(), 'deck':lambda:deck(900,226).render(), 'bay':lambda:bay(240,120).render(), 'plate':lambda:plate(330,54).render(),
     'tab':lambda:tab(150,36).render(), 'shoulder':lambda:shoulder(62,34).render(), 'card':lambda:cardf(90,70).render(), 'cardh':lambda:cardf(90,70,m=BRASS).render(shade=1.15),
     'key':lambda:key(120,44).render(), 'keyd':lambda:key(120,44,down=True).render(shade=.7), 'keyh':lambda:key(120,44).render(paint='#c8501c',shade=1.1), 'groove':lambda:groove(80,22).render(), 'win':lambda:win(240,240).render(),'thin':lambda:thin(120,90).render(),'red':lambda:sheet(200,86).render(paint='#b8121b',steel='#d9cabd',wear=.35),'grn':lambda:sheet(200,86).render(paint='#34602c',steel='#c9d6bf',wear=.35),'brs':lambda:sheet(160,60).render(paint='#d08a24',steel='#e8dcb8',wear=.35),
     'crest':lambda:crest(110),
     'l0':lambda:lamp('#ff3a24',False),'lr':lambda:lamp('#ff3a24',True),'la':lambda:lamp('#ffb52a',True),'lg':lambda:lamp('#5fe07a',True)}
    for n in (sys.argv[1:] or J): save(n,J[n]())
    print(sum(os.path.getsize(f) for f in glob.glob(O+'*'))//1024,'KB'); 
