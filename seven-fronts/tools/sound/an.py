import numpy as np,subprocess,sys,os
SR=48000
def load(p,ch=1):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac',str(ch),'-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    a=np.frombuffer(r,'<f4').astype(np.float64); return a if ch==1 else a.reshape(-1,ch)
def db(x): return 20*np.log10(max(x,1e-7))
def info(p):
    x=load(p)
    if len(x)<200: return None
    pk=np.abs(x).max(); 
    f=480; n=len(x)//f; e=np.sqrt((x[:n*f].reshape(n,f)**2).mean(1)+1e-14)
    clip=(np.abs(x)>pk*.995).sum()
    fl=db(np.percentile(e,8)); top=db(np.percentile(e,99.5))
    N=min(len(x),1<<18); i=int(np.argmax(np.convolve(x**2,np.ones(1),'same'))); a=max(0,min(i-N//4,len(x)-N)); S=np.abs(np.fft.rfft(x[a:a+N]*np.hanning(N)))**2; fr=np.fft.rfftfreq(N,1/SR); c=np.cumsum(S)/S.sum()
    q=lambda v: fr[np.searchsorted(c,v)]
    # onset events: energy jumps
    ev=[k*0.01 for k in range(3,n) if e[k]>4*e[max(0,k-6):k-1].mean() and e[k]>10**((top-14)/20)]
    ev2=[t for j,t in enumerate(ev) if j==0 or t-ev[j-1]>.03]
    return dict(d=len(x)/SR,pk=db(pk),clip=int(clip),top=top,floor=fl,lo=q(.1),mid=q(.5),hi=q(.95),ev=ev2)
if __name__=='__main__':
    for p in sys.argv[1:]:
        r=info(p)
        if r is None: print(os.path.basename(p),'EMPTY');continue
        print('%-12s d%6.2f pk%6.1f clip%5d top%6.1f floor%6.1f  f10/50/95 %5d/%5d/%6d  on:%s'%(os.path.basename(p)[:-4][-12:],r['d'],r['pk'],r['clip'],r['top'],r['floor'],r['lo'],r['mid'],r['hi'],' '.join('%.2f'%t for t in r['ev'][:9])+('…%d'%len(r['ev']) if len(r['ev'])>9 else '')))
