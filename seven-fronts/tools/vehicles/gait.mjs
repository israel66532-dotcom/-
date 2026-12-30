// Finds clean, straight cycles in a motion capture take (BVH) and averages them into one loop.
// -> { n, v (cm/s), T (s), fr:[{ hip:[x,y,z] offset from the steady path, Q:{joint: quat relative to the heading} , P:{joint: pos relative to hip}, contact:{L,R} }] }
import {bvh,fk,qm,rot} from './bvh.mjs';
const inv=q=>[-q[0],-q[1],-q[2],q[3]],yawQ=a=>[0,Math.sin(a/2),0,Math.cos(a/2)];
export function gait(file,{lo,hi,n=24,take=5,from=300,to=1e9,log=1,maxTurn=.35,mirror=1}){
  const b=bvh(file),id={};b.J.forEach((j,i)=>id[j.n]=i);const N=Math.min(b.F.length,to),A=[];for(let k=0;k<N;k++)A.push(k<from-40?null:fk(b,k));
  // left foot strikes: the ankle is furthest ahead of the hip along the walk
  const vel=k=>{const a=A[k-15]?.P[0],c=A[k+15]?.P[0];return a&&c?[(c[0]-a[0])/30,(c[2]-a[2])/30]:null;};
  const ahead=k=>{const v=vel(k);if(!v)return null;const s=Math.hypot(...v)||1e-6,p=A[k].P;return((p[id.LeftAnkle][0]-p[0][0])*v[0]+(p[id.LeftAnkle][2]-p[0][2])*v[1])/s;};
  const h=[];for(let k=0;k<N;k++)h[k]=A[k]&&k>from&&k<N-20?ahead(k):null;const S=[];for(let k=from+8;k<N-28;k++){let ok=h[k]!=null&&h[k]>15;for(let q=-12;ok&&q<=12;q++)if(h[k+q]==null||h[k+q]>h[k])ok=false;if(ok)S.push(k);}
  const C=[];for(let i=0;i+1<S.length;i++){const a=S[i],c=S[i+1],len=c-a;if(len<25||len>95)continue;const p=A[a].P[0],q=A[c].P[0],d=Math.hypot(q[0]-p[0],q[2]-p[2]),v=d/len*60;const va=vel(a),vb=vel(c),vm=vel((a+c)>>1);const an=(x,y)=>Math.abs(Math.atan2(x[0]*y[1]-x[1]*y[0],x[0]*y[0]+x[1]*y[1]));const turn=an(va,vm)+an(vm,vb),dv=Math.abs(Math.hypot(...va)-Math.hypot(...vb))*60/v;if(v<lo||v>hi||turn>maxTurn)continue;C.push({a,c,len,v,turn,dv,score:turn*2+dv*2+Math.abs(v-(lo+hi)/2)/(hi-lo)*.6});}
  C.sort((x,y)=>x.score-y.score);if(log)console.log(file.split('/').pop(),'strikes',S.length,'straight cycles',C.length,C.slice(0,take).map(c=>`${c.a}+${c.len} v${c.v.toFixed(0)} turn${c.turn.toFixed(2)} dv${c.dv.toFixed(2)}`).join(' | '));
  const U=C.slice(0,take);if(!U.length)throw Error('no cycle');const med=U.map(c=>c.len).sort((a,b)=>a-b)[U.length>>1],use=U.filter(c=>Math.abs(c.len-med)<=5);
  const slerp=(a,b,t)=>{let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],s=d<0?-1:1,o=a.map((x,i)=>x*(1-t)+b[i]*t*s),l=Math.hypot(...o);return o.map(x=>x/l);};
  const J=b.J.map(j=>j.n),out=[];let V=0,T=0;for(const c of use){V+=c.v/use.length;T+=c.len/60/use.length;}
  const smp=use.map(c=>{const p=A[c.a].P[0],q=A[c.c].P[0],yaw=Math.atan2(q[0]-p[0],q[2]-p[2]),iq=yawQ(-yaw),fr=[];
    for(let k=0;k<=n;k++){const t=c.a+c.len*k/n,i=Math.floor(t),f=t-i,X=A[i],Y=A[Math.min(N-1,i+1)],e={Q:{},P:{}};const base=[0,1,2].map(a=>p[a]+(q[a]-p[a])*k/n);
      const hp=X.P[0].map((x,a)=>x+(Y.P[0][a]-x)*f);e.hip=rot(iq,[hp[0]-base[0],hp[1],hp[2]-base[2]]);J.forEach((nm,j)=>{e.Q[nm]=qm(iq,slerp(X.Q[j],Y.Q[j],f));const w=X.P[j].map((x,a)=>x+(Y.P[j][a]-x)*f);e.P[nm]=rot(iq,[w[0]-hp[0],w[1]-hp[1],w[2]-hp[2]]);});fr.push(e);}
    // close the loop: the difference between the last and the first frame is spread over the cycle
    for(let k=0;k<n;k++){const u=k/n-.5;for(const nm of J){const d=qm(fr[n].Q[nm],inv(fr[0].Q[nm])),s=d[3]<0?-1:1;fr[k].Q2??={};const w=[d[0]*s,d[1]*s,d[2]*s].map(x=>-x*u);const l=Math.sqrt(Math.max(0,1-w[0]**2-w[1]**2-w[2]**2));fr[k].Q2[nm]=qm([...w,l],fr[k].Q[nm]);fr[k].P2??={};fr[k].P2[nm]=fr[k].P[nm].map((x,a)=>x-(fr[n].P[nm][a]-fr[0].P[nm][a])*u);}fr[k].hip2=fr[k].hip.map((x,a)=>x-(fr[n].hip[a]-fr[0].hip[a])*u);}
    return fr;});
  for(let k=0;k<n;k++){const e={Q:{},P:{},hip:[0,0,0]};for(const nm of J){const r=smp[0][k].Q2[nm],q=[0,0,0,0];for(const s of smp){const x=s[k].Q2[nm],g=x[0]*r[0]+x[1]*r[1]+x[2]*r[2]+x[3]*r[3]<0?-1:1;for(let a=0;a<4;a++)q[a]+=x[a]*g;}const l=Math.hypot(...q);e.Q[nm]=q.map(x=>x/l);e.P[nm]=[0,1,2].map(a=>smp.reduce((t,s)=>t+s[k].P2[nm][a],0)/smp.length);}e.hip=[0,1,2].map(a=>smp.reduce((t,s)=>t+s[k].hip2[a],0)/smp.length);out.push(e);}
  // both halves of a step are the same movement in the mirror: the loop is averaged with its own mirror image, half a cycle on
  if(mirror){const sw=n=>n.startsWith('Left')?'Right'+n.slice(4):n.startsWith('Right')?'Left'+n.slice(5):n,mq=q=>[q[0],-q[1],-q[2],q[3]],O=out.map(e=>e);const mix=O.map((e,k)=>{const m=O[(k+n/2)%n],r={Q:{},P:{},hip:[(e.hip[0]-m.hip[0])/2,(e.hip[1]+m.hip[1])/2,(e.hip[2]+m.hip[2])/2]};for(const nm of J){r.Q[nm]=slerp(e.Q[nm],mq(m.Q[sw(nm)]),.5);const p=m.P[sw(nm)],a=e.P[nm];r.P[nm]=[(a[0]-p[0])/2,(a[1]+p[1])/2,(a[2]+p[2])/2];}return r;});out.splice(0,n,...mix);}
  if(log)console.log(' used',use.length,'v',V.toFixed(1),'cm/s T',T.toFixed(3),'s stride',(V*T).toFixed(1),'cm');
  return{n,v:V,T,fr:out};
}
