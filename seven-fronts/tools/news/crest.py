from relief import *
import math
def crest(R=128,sc=2):
    """Seven arrows, one for each front, going out from a seven-sided hub over an engraved disc."""
    p=P(R*2,R*2,sc,2,3); c=R; pt=lambda a,r:(c+math.sin(a)*r,c-math.cos(a)*r); T=2*math.pi/7; r=R/128
    p.body(p.circ(c,c,78*r),7*r,4*r,DARK)
    d=p.circ(c,c,78*r); p.ring(d,3.5*r,6*r,3*r,BRASS); p.ring(d,11*r,1.6*r,-1.2*r)
    ang=np.arctan2(p.x-c,-(p.y-c)); rad=np.hypot(p.x-c,p.y-c)
    # fine engraving: rays that turn round the hub
    g=np.cos(ang*70+rad*.16/r)*sm(30*r,34*r,rad)*(1-sm(63*r,66*r,rad)); p.z-=.55*r*np.clip(g,0,1); 
    # steel wings between the arrows
    for i in range(7):
        a=(i+.5)*T; q=p.poly([pt(a-.16,78*r),pt(a,100*r),pt(a+.16,78*r),pt(a,73*r)]); p.a=np.maximum(p.a,np.clip(.5-q*p.k,0,1)); t=np.clip(-q/(5*r),0,1); p.z=np.where(q<0,(8+5*t)*r,p.z); p.m[q<0]=STEEL
    for i in range(7):
        a=i*T; u=lambda s_,l:(c+math.sin(a)*l*r+math.cos(a)*s_*r,c-math.cos(a)*l*r+math.sin(a)*s_*r)
        q=p.poly([u(-5,20),u(-7,82),u(-20,76),u(0,124),u(20,76),u(7,82),u(5,20)]); p.a=np.maximum(p.a,np.clip(.5-q*p.k,0,1)); t=np.clip(-q/(6.5*r),0,1); p.z=np.where(q<0,np.maximum(p.z*.6,(9+7*t)*r),p.z); p.m[q<0]=BRASS
    h=p.poly([pt(i*T+T/2,31*r) for i in range(7)]); t=np.clip(-h/(5*r),0,1); p.z=np.where(h<0,(12+5*t)*r,p.z); p.m[h<0]=STEEL
    h2=p.poly([pt(i*T+T/2,22*r) for i in range(7)]); p.add(h2,-3.4*r,2*r,PAINT)
    p.ring(h2,-1.2*r,2*r,1*r,BRASS)
    # inside the hub: a plain ridge line of hills, land
    l=p.poly([(c-15*r,c+9*r),(c-6*r,c-6*r),(c-1*r,c+1*r),(c+6*r,c-9*r),(c+15*r,c+9*r)]); p.add(l,3*r,3*r,BRASS)
    return p.render(paint='#1e5fd6',wear=.2)
if __name__=='__main__':
    im=crest(); bg=over(im.size,[(im,0,0)],'#141a17'); bg.save('out/crest_t.png'); im.save('out/crest.png')
