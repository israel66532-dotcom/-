# Cuts, levels and packs the recordings. usage: python3 -I cut.py
import sys,os,json,subprocess,numpy as np
S='/tmp/claude-0/s/259554362446/scratchpad/sound'; sys.path.insert(0,S+'/tools')
import loud
SR=48000; HERE=os.path.dirname(os.path.abspath(__file__)); OUT=HERE+'/../../assets/audio'; JS=HERE+'/../../src/audio-bank.js'
G=S+'/dl/firearm/x/Prepared SFX Library/'
def path(k):
    if k=='psi': return S+'/dl/nasa/psi.wav'
    if '/' in k: return G+k+'.wav'
    return S+'/dl/fsd/'+k+'.wav'
_c={}
def load(k,rate=1.):
    if (k,rate) not in _c:
        # rate changes pitch and speed together, like tape
        ch=['-af','pan=mono|c0=.5*c0+.5*c1'] if '/' in k else ['-ac','1']
        r=subprocess.run(['ffmpeg','-v','error','-i',path(k)]+ch+['-ar',str(int(round(SR/rate))),'-f','f32le','-'],capture_output=True,check=True).stdout
        _c[(k,rate)]=np.frombuffer(r,'<f4').astype(float)
    return _c[(k,rate)]
def fftf(x,H):
    n=1<<int(np.ceil(np.log2(len(x)+SR//4))); f=np.fft.rfftfreq(n,1/SR); return np.fft.irfft(np.fft.rfft(x,n)*H(f),n)[:len(x)]
def hp(x,fc,o=2): return fftf(x,lambda f:1/np.sqrt(1+(fc/np.maximum(f,1e-3))**(2*o)))
def lp(x,fc,o=2): return fftf(x,lambda f:1/np.sqrt(1+(f/fc)**(2*o)))
def sweep(x,f0,f1):  # low-pass closing over the length: something flying away
    n=6; b=[lp(x,f0*(f1/f0)**(i/(n-1))) for i in range(n)]; t=np.linspace(0,n-1,len(x)); y=np.zeros(len(x))
    for i in range(n): y+=b[i]*np.clip(1-abs(t-i),0,1)
    return y
def L(k,t,d,g=1.,at=0.,rate=1.,snap=True,fi=.002,fo=.35,hpf=28,lpf=0,sw=None,dec=0):
    x=load(k,rate); i=int(t/rate*SR)
    if snap:  # move to the real onset near t, keep 3 ms before it
        a=max(0,i-int(.03*SR)); w=np.abs(x[a:i+int(.07*SR)]); i=a+int(np.argmax(w>.35*w.max())); i=max(0,i-int(.003*SR))
    y=x[i:i+int(d*SR)].copy(); y=hp(y,hpf)
    if lpf: y=lp(y,lpf)
    if sw: y=sweep(y,*sw)
    n=len(y); a=max(1,int(fi*SR)); y[:a]*=np.linspace(0,1,a); b=max(1,int(fo*n)); y[n-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2
    if dec: y*=np.exp(-np.arange(n)/SR/dec)
    return y/max(1e-9,np.abs(y).max())*g,at
def mixl(ls):
    n=max(len(y)+int(a*SR) for y,a in ls); o=np.zeros(n)
    for y,a in ls: k=int(a*SR); o[k:k+len(y)]+=y
    return o
def limit(x,c):
    w=int(.002*SR); a=np.abs(x); m=np.max(np.lib.stride_tricks.sliding_window_view(np.pad(a,(w,w)),2*w+1),1)
    g=np.minimum(1,c/np.maximum(m,1e-9)); k=np.exp(-1/(.05*SR)); r=np.empty(len(g)); s=1.
    for i,v in enumerate(g): s=v if v<s else 1-(1-s)*k if 1-(1-s)*k<v else v; r[i]=s
    h=np.hanning(w+2)[1:-1]; h/=h.sum(); return x*np.minimum(np.convolve(np.pad(r,(w//2,w-w//2-1),'edge'),h,'valid')[:len(x)],1)
CEIL=10**(-1.6/20)
def finish(x,target,maxgr=7):
    x=x*10**((target-loud.mmax(x))/20); pk=np.abs(x).max()
    if pk>CEIL*10**(maxgr/20): x*=CEIL*10**(maxgr/20)/pk
    y=limit(x,CEIL); y*=min(1,CEIL/np.abs(y).max()); return y
def B(g=.56,f0=115,f1=52,dec=.13,at=0.):
    # the weight under a big gun: a calculated low tone, bent a little so that its overtones are heard on small speakers too
    n=int(.7*SR); q=np.arange(n)/SR; y=np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-q/.06))/SR)*np.exp(-np.maximum(0,q-.03)/dec)
    y=np.tanh(1.9*y+.25)-np.tanh(.25); y=hp(y,45); y[:96]*=np.linspace(0,1,96); return y/np.abs(y).max()*g,at
MN='Mosin Nagant/';AK='AK-47/';AR='AR-15/';CG='Carl Gustav M45/'
F0=.02
def eng(k,t,d=5.2,**o): return [L(k,t,d,snap=False,fi=.7,fo=.7/d,**o)]
D={ # name: (target loudness, bitrate k, [variants of layers])
'rifle':(-18,64,[[L(AK+'C_29P',5.52,1.0)],[L(AK+'C_27P',.915,.95)],[L(AK+'C_28P',.61,1.1)],[L('SKS/U_14P',3.57,1.0)],[L(AR+'D_32P',.70,.9)],[L(AK+'C_29P',1.065,1.05,rate=1.05)],[L('187677',.025,.7)]]),
'rifle~':(-20,40,[[L(AR+'D_24P',.545,1.1)],[L(AR+'D_24P',3.91,1.1)],[L(AK+'C_31P',4.4,1.2)],[L(AK+'C_34P',13.555,1.3)]]),
'mg':(-15.5,64,[[L('67571',.08,.40,fo=.3),L(AK+'C_36P',8.815,1.3,.35,lpf=3500)],[L('67582',.005,.75,fo=.2)],[L(AK+'C_27P',.64,1.2,rate=.93)],[L('67572',.18,.25,fo=.3),L('67572',.18,.25,.95,at=.17,fo=.3,rate=1.02),L(AK+'C_34P',17.935,1.4,.35,lpf=3500)]]),   # the first and last are the M240, the belt-fed gun of the crews; the echo of a field is laid under its short clips
'hmg':(-15,64,[[L('160355',1.9,1.2)],[L('160355',3.29,1.5)],[L('239138',1.137,.62,.9,lpf=5000,fo=.4),L('239138',2.2,1.4,.35,lpf=1500)]]),   # .50
'sniper':(-16,64,[[L(MN+'M_21P',1.029,1.5,hpf=45)],[L(MN+'M_21P',5.015,1.5,hpf=45)],[L(MN+'M_26P',6.101,1.7,hpf=45)],[L('1917/B_16P',.603,1.7,hpf=60)]]),   # single shots of full-power rifles; the first is the cartridge of the Dragunov
'sniper~':(-19,40,[[L(MN+'M_26P',10.738,1.8,lpf=3500,hpf=45)],[L('1917/B_16P',5.968,1.8,lpf=3500,hpf=60)]]),
'mg~':(-18,40,[[L(AK+'C_34P',5.165,1.4,rate=.92)],[L(AK+'C_36P',8.815,1.3,rate=.95)],[L(AK+'C_34P',17.935,1.4,rate=.92)]]),
'autocannon':(-14.5,64,[[L('162262',2.275,.85)],[L('162262',.01,1.1)],[L('162258',.045,1.1),L('162258',.045,1.1,.85,at=.21,rate=.97)],[L('67580',2.72,.6,.9,fo=.15),L('162258',.045,1.1,.6,at=.303)],[L('67578',.0,.5,.9,fo=.15),L('162258',.045,1.1,.5,at=.113)]]),
'cannon':(-12.5,72,[[L('187767',.15,2.6),B()],[L('67524',.018,2.9,hpf=38),B(.3)],[L('67519',.01,1.05),L('184275',6.045,2.6,.7),B()],[L('67527',.022,2.9,rate=1.03,hpf=38),B(.3)],[L('67522',.01,.95,.9),L('184275',12.0,3.0,.8),B()]]),   # 120 mm guns of tanks, most of them
'cannon~':(-15,40,[[L('184275',1.155,2.6)],[L('184275',6.045,2.6)],[L('184275',9.02,2.6)],[L('184275',12.0,3.4)]]),
'artillery':(-12,72,[[L('239137',3.08,1.95),B(.5,95,48,.17)],[L('239137',5.105,1.75),B(.5,95,48,.17)],[L('162263',2.805,1.9),B(.5,95,48,.17)],[L('67508',.005,.57,.8),L('426161',.05,2.0,.8),B(.5,95,48,.17)],[L('67510',.008,.88,.9,fo=.8),L('161342',.073,.92,.8,fo=.8),L('184275',1.155,3.0,.7,rate=.8),B(.45,95,48,.17)]]),
'navgun':(-13.5,64,[[L('67510',.008,.75,rate=1.22,fo=.8),L('184275',9.02,1.9,.6,rate=1.15),B(.4,130,62,.08)],[L('67514',.001,.5,rate=1.18,fo=.8),L('184275',6.045,1.9,.6,rate=1.15),B(.4,130,62,.08)],[L('67519',.01,.95,rate=1.15,fo=.8),L('184275',12.0,1.9,.55,rate=1.15),B(.4,130,62,.08)]]),   # 76 mm: shorter and sharper than a tank
'mortar':(-16.5,64,[[L('426161',.05,1.5)],[L('426162',.03,1.3)]]),
'artillery~':(-15,40,[[L('184275',12.0,3.6,rate=.8)],[L('184275',1.155,3.0,rate=.78)]]),
'missile':(-13,64,[[L('162361',.005,1.18)],[L('162361',.005,1.1,rate=1.12),L('psi',2.2,1.5,.45,snap=False,fi=.03,sw=(11000,1500),dec=.55)],[L('426162',.03,1.3,.9),L('psi',3.4,1.6,.6,snap=False,fi=.04,sw=(12000,1400),dec=.5)]]),
'rocket':(-14,64,[[L('162361',.005,.6,.7),L('psi',1.8+.6*i,1.9,.8,at=.02,rate=r,snap=False,fi=.05,sw=(12000,1100),dec=.65)] for i,r in enumerate((1.,1.12,.92,1.05))]),
'interceptor':(-13.5,72,[[L('426161',.05,1.6,.75),L('psi',1.6,3.2,.9,rate=r,snap=False,fi=.03,sw=(13000,900),dec=1.1)] for r in (1.,.88)]+[[L('81455',.02,1.2,.8),L('162361',.005,1.1,.5,rate=.9),L('psi',4.2,3.1,.9,at=.03,snap=False,fi=.05,sw=(12000,1000),dec=1.)]]),
'intercept':(-14,64,[[L('434227',.02,1.2),L('426163',.04,1.8,.5,at=.01)],[L('434252',.025,2.4),L('426164',.005,1.5,.5)],[L('434253',.05,2.6),L('426167',.025,1.9,.5)],[L('434239',.076,3.4,hpf=40),L('426163',.04,1.8,.4,at=.01)]]),
'intercept~':(-17,40,[[L('426165',.02,1.02)],[L('426167',.025,1.9)],[L('426164',.005,1.5)]]),
'bomb':(-12.5,72,[[L('182797',.55,4.2),B(.5,95,46,.2)],[L('162265',.005,1.78),L('73005',.155,3.4,.5),B(.5,95,46,.2)],[L('189778',4.13,3.4),B(.5,95,46,.2)]]),
'explosion_s':(-14,64,[[L('67470',.005,1.1)],[L('67474',.005,1.4)],[L('189778',.075,1.85)],[L('189778',2.03,1.9)],[L('67464',.01,1.45)]]),
'explosion_m':(-12.5,72,[[L('256296',.425,3.0)],[L('256300',1.025,3.6)],[L('182429',.005,2.2)],[L('189778',4.13,2.8,rate=.9)]]),
'explosion_l':(-12,72,[[L('182797',.55,4.8,rate=.95),B(.5,90,46,.24)],[L('256295',.45,4.8),B(.5,90,46,.24)],[L('256300',1.025,4.6,rate=.86),L('73005',.155,3.4,.6),B(.5,90,46,.24)]]),
'explosion_s~':(-18,40,[[L('426163',.04,1.8)],[L('426164',.005,1.5)],[L('426165',.02,1.02)]]),
'explosion_m~':(-16,40,[[L('426167',.025,1.95)],[L('260952',.04,2.7)],[L('426163',.04,1.8,rate=.85)]]),
'explosion_l~':(-14.5,40,[[L('212594',.04,2.5)],[L('73005',.155,3.6,lpf=1800)],[L('260952',.04,2.7,rate=.85)]]),
'collapse':(-13,72,[[L('321143',.01,1.8),L('93959',1.11,1.,.7,at=.25),L('332058',.01,.9,.35,at=.1),L('93959',4.875,1.2,.6,at=.95),L('182431',.005,1.,.5),L('321143',.01,1.6,.4,at=1.1,rate=.8)],[L('321143',.01,2.2,rate=.82),L('93959',2.64,1.,.8,at=.45),L('93959',6.235,1.2,.6,at=1.0),L('93959',10.605,1.2,.45,at=1.6),L('182431',.005,1.,.5,rate=.85)],[L('182431',.005,1.,.8),L('321143',.01,1.8,.8,at=.12,rate=.92),L('93959',8.185,1.2,.7,at=.6),L('321143',.01,1.8,.45,at=.9,rate=.7),L('93959',12.795,1.2,.5,at=1.4)]]),
'jet':(-13,64,[[L('215447',1.9,5.5,snap=False,fi=.15,fo=.55)],[L('431473',.9,4.6,snap=False,fi=.5,fo=.5)],[L('189446',8.0,6.,snap=False,fi=.7,fo=.55)]]),
'jetburn':(-15,48,[[L('187708',4.,5.2,snap=False,fi=.9,fo=.6,hpf=38)]]),   # the afterburner of an F-15, for the time after a pass
'drone':(-17,56,[[L('157610',1.,1.9,rate=1.35,snap=False,fi=.15,fo=.4)],[L('431742',4.,1.9,rate=.8,snap=False,fi=.2,fo=.5,lpf=6000)],[L('157610',4.,1.9,rate=1.5,snap=False,fi=.15,fo=.4)]]),
'build':(-18,56,[[L('17908',2.67,1.0)],[L('386299',.01,.8,fo=.2)],[L('340632',.25,1.4)],[L('17908',1.395,.85,fo=.3)]]),
'place':(-19,56,[[L('93959',2.64,.7),L('340632',.25,.8,.3)],[L('93959',6.235,.7),L('386114',.02,.4,.12)]]),
'cash':(-20,64,[[L('393911',.05,.28,fo=.4)],[L('393910',.05,.3,fo=.4)]]),
'alert':(-21,64,[[L('331680',0.,1.45,snap=False,fo=.25,hpf=60)]]),
'click':(-29,56,[[L('414763',.128,.14)]]),
'select':(-21,40,[[L('95662',.04,.25,snap=False,fo=.5,hpf=300)],[L('95675',.018,.25,snap=False,fo=.5,hpf=300)]]),
'move':(-23,40,[[L('95662',2.36,.16,snap=False,fo=.4,hpf=300)],[L('95675',2.2,.16,snap=False,fo=.4,hpf=300)]]),
'attack':(-21,40,[[L('275012',2.33,.38,snap=False,fi=.004,fo=.1,hpf=300)]]),
'thunder':(-13,64,[[L('321654',.72,5.5)],[L('253953',.85,6.5)],[L('347816',.6,6.5)]]),
'metal':(-19,56,[[L('386113',.02,.6)],[L('103628',.09,.9)],[L('103630',.06,.9,rate=1.1)],[L('182821',1.565,1.0)],[L('414848',.03,.25,fo=.4)]]),
'tank':(-19,48,[eng('187676',.0,5.6)]),'truck':(-20,48,[eng('268526',5.),eng('345336',5.)]),
'ship':(-19,48,[[L('163117',a,2.5,at=1.75*i,rate=q,snap=False,fi=.7,fo=.7/2.5,hpf=40) for i,(a,q) in enumerate(((0,1.),(.03,.97),(.0,1.02)))]]),
'heli':(-17,48,[eng('184412',0.,5.8),eng('187678',0.,5.7)]),'dozer':(-19,48,[eng('231444',2.,5.6),eng('406194',8.,5.2)]),
'uav':(-20,48,[eng('157610',.3,4.6,rate=1.3)]),
'battle_far':(-20,40,[[L('67593',.0,5.5,lpf=900,snap=False,fi=.3,fo=.4)],[L('184275',1.155,2.6,lpf=500),L('184275',9.02,2.6,.7,at=1.9,lpf=500)],[L(AK+'C_36P',.63,2.2,lpf=900),L(AK+'C_34P',5.165,2.,.6,at=1.4,lpf=800)],[L('426167',.025,1.9,lpf=600),L('426165',.02,1.02,.7,at=1.3)],[L('212594',.04,2.5,lpf=500)]]),
'_bird':(-21,48,[[L('408031',.85,1.9,snap=False,fi=.05,fo=.1,hpf=900)],[L('408031',10.0,2.7,snap=False,fi=.05,fo=.1,hpf=900)],[L('408031',17.2,1.5,snap=False,fi=.05,fo=.1,hpf=900)],[L('49982',1.75,2.4,snap=False,fi=.1,fo=.2,hpf=1500)]]),
}
# further names for clips that are there already: [name, of, which]
SAME=[('salvo','rocket',(0,1,2,3)),('navgun~','cannon~',(0,1,2,3)),('hmg~','mg~',(0,1,2))]
AMB={ # loops: extra tail is cross-faded after decoding, so the loop point is exact
'amb_wind':(-19,48,[('51034',0,14.8,1.,60,0)]),'amb_desert':(-19,48,[('350578',.8,9.6,1.,60,0)]),
'amb_night':(-26,48,[('20127',.2,21.8,1.,120,0)]),'amb_sea':(-23,56,[('392078',.1,23.4,1.,40,0)]),'amb_rain':(-14.5,56,[('391690',0,8.6,1.,80,0)])}
def main():
    os.makedirs(OUT,exist_ok=True); tmp=S+'/h/cut'; os.makedirs(tmp,exist_ok=True); blob=b''; idx={}; tot=0
    def put(name,x,br,flags):
        nonlocal blob,tot
        r=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','48000','-ac','1','-i','-','-c:a','libopus','-b:a',str(br)+'k','-vbr','on','-application','audio','-map_metadata','-1','-fflags','+bitexact','-flags:a','+bitexact','-f','ogg','-'],input=x.astype('<f4').tobytes(),capture_output=True,check=True).stdout
        idx.setdefault(name,[]).append([len(blob),len(r)]); blob+=r; tot+=len(x)/SR
        x.astype('<f4').tofile(f'{tmp}/{name}_{len(idx[name])-1}.f32')
    for f in os.listdir(tmp): os.remove(tmp+'/'+f)
    for n,(t,br,vs) in D.items():
        gr=11 if n.rstrip('~') in ('rifle','mg','select','metal','intercept') else 8
        ys=[finish(mixl(v),t,gr) for v in vs]; lo=min(map(loud.mmax,ys))
        for y in ys: put(n,y*min(1,10**((lo+2.5-loud.mmax(y))/20)),br,0)   # variants of one sound stay within 2.5 dB
    for n,(t,br,ls) in AMB.items():
        k,a,d,g,h,l=ls[0]; x=hp(load(k)[int(a*SR):int((a+d)*SR)],h); x=x*10**((t-loud.integ(x))/20); x=limit(x,.7); put(n,x,br,1)
    for n,o,w in SAME: idx[n]=[idx[o][i] for i in w]
    open(OUT+'/sounds.bin','wb').write(blob)
    with open(JS,'w') as f:
        f.write('// Seven Fronts — index of the recorded sounds packed in assets/audio/sounds.bin (Ogg Opus, mono).\n// name: [[offset, length], …]; a name ending in ~ is the distant version. Sources and licences: public/CREDITS.txt [Sounds].\n')
        f.write("import data from '../assets/audio/sounds.bin';\n\nexport const BANK_DATA = data;\nexport const BANK = {\n"+''.join(f"  {json.dumps(k)}: {json.dumps(v)},\n" for k,v in idx.items())+'};\n')
    print('files',sum(map(len,idx.values())),'seconds',round(tot,1),'bytes',len(blob))
if __name__=='__main__': main()
