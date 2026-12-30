import fs from 'node:fs';
export function bvh(f){const L=fs.readFileSync(f,'utf8').replace(/\r/g,'').split('\n');const J=[];let st=[],i=0,end=false;
 for(;!/^\s*MOTION/.test(L[i]);i++){const w=L[i].trim().split(/\s+/);if(w[0]==='ROOT'||w[0]==='JOINT'){J.push({n:w[1],p:st.length?st[st.length-1]:-1,off:null,ch:[]});}else if(w[0]==='End')end=true;else if(w[0]==='{'){st.push(end?-2:J.length-1);}else if(w[0]==='}'){if(st.pop()===-2)end=false;}else if(w[0]==='OFFSET'){const o=w.slice(1).map(Number);if(end)J[J.length-1].end=o;else J[J.length-1].off=o;}else if(w[0]==='CHANNELS')J[J.length-1].ch=w.slice(2);}
 const n=+L[i+1].split(':')[1],dt=+L[i+2].split(':')[1],F=[];for(let k=0;k<n;k++)F.push(Float64Array.from(L[i+3+k].trim().split(/\s+/),Number));return{J,F,dt};}
const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const rot=(q,v)=>{const [x,y,z,w]=q,tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);return[v[0]+w*tx+y*tz-z*ty,v[1]+w*ty+z*tx-x*tz,v[2]+w*tz+x*ty-y*tx];};
export{qm,rot};
/** world rotation and position of every joint in one frame */
export function fk(b,k){const Q=[],P=[],f=b.F[k];let c=0;b.J.forEach((j,i)=>{let t=j.off.slice(),q=[0,0,0,1];for(const h of j.ch){const v=f[c++],ax='XYZ'.indexOf(h[0]);if(h.endsWith('position'))t[ax]=v;else{const s=Math.sin(v*Math.PI/360),e=[0,0,0,Math.cos(v*Math.PI/360)];e[ax]=s;q=qm(q,e);}}if(j.p<0){Q[i]=q;P[i]=t;}else{Q[i]=qm(Q[j.p],q);const r=rot(Q[j.p],t);P[i]=[0,1,2].map(a=>P[j.p][a]+r[a]);}});return{Q,P};}
