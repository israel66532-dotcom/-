import numpy as np
SR=48000
def bq(x,b,a):
    # direct form via FFT impulse response (stable filters)
    n=8192; h=np.zeros(n); x1=x2=y1=y2=0.
    for i in range(n):
        v=1. if i==0 else 0.; y=b[0]*v+b[1]*x1+b[2]*x2-a[1]*y1-a[2]*y2; x2=x1;x1=v;y2=y1;y1=y;h[i]=y
    return h
_h=None
def kw(x):
    global _h
    if _h is None:
        h1=bq(None,[1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585]); h2=bq(None,[1,-2,1],[1,-1.99004745483398,.99007225036621]); _h=np.convolve(h1,h2)[:16384]
    N=1<<int(np.ceil(np.log2(len(x)+len(_h)))); return np.fft.irfft(np.fft.rfft(x,N)*np.fft.rfft(_h,N),N)[:len(x)]
def mmax(x,win=.4):
    """max momentary loudness (LUFS, 400 ms, zero padded)"""
    w=int(win*SR); y=kw(np.concatenate([np.zeros(w),x,np.zeros(w)]))**2; c=np.concatenate([[0],np.cumsum(y)]); return -.691+10*np.log10(max(1e-12,(c[w:]-c[:-w]).max()/w))
def integ(x): return -.691+10*np.log10(max(1e-12,(kw(x)**2).mean()))
