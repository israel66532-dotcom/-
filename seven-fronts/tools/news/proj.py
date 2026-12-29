import sys,numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
C={}
def view(n,yaw,pitch,fov=30,w=480,h=320):
    if n not in C: C[n]=np.asarray(Image.open(n+'.jpg').convert('RGB'),np.float32)
    T=C[n];H,W=T.shape[:2];s=2;w2,h2=w*s,h*s;f=h2/2/np.tan(np.radians(fov/2));x,y=np.meshgrid(np.arange(w2)-w2/2+.5,h2/2-np.arange(h2)-.5);p=np.radians(pitch);Y=y*np.cos(p)+f*np.sin(p);Z=f*np.cos(p)-y*np.sin(p)
    lon=np.arctan2(x,Z)+np.radians(yaw);lat=np.arctan2(Y,np.hypot(x,Z));u=((lon/(2*np.pi)+.5)%1*W).astype(int)%W;v=np.clip((.5-lat/np.pi)*H,0,H-1).astype(int)
    return Image.fromarray(T[v,u].reshape(h,s,w,s,3).mean((1,3)).astype(np.uint8))
if __name__=='__main__':
    L=[('goegap',a,-10) for a in range(0,360,45)]+[('kloofendal_43d_clear',a,18) for a in (0,90,180,270)]+[('thompsons_beach_overlook',a,-6) for a in (40,70,100,130)]+[('witsand_beach_overlook',a,-5) for a in (60,90,110,130)]
    S=Image.new('RGB',(4*364,5*244))
    for i,q in enumerate(L): S.paste(view(*q).resize((360,240)),(i%4*364,i//4*244))
    S.save('views.png')
