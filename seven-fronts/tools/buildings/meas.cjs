// node meas.cjs <dist> <quality> : draw calls and triangles of one frame (all passes) and live texture memory
const path=require('node:path');const {chromium}=require('/opt/node-tools/node_modules/playwright');const [dir,q]=process.argv.slice(2);
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1600,height:900}});
await p.addInitScript(q=>{window.__dev=1;localStorage.setItem('sf-cfg',JSON.stringify({q,edge:false,auto:false}));
 const G=WebGL2RenderingContext.prototype,B=new Map(),T=new Map();let act=0,rb=null;const C=window.__c={calls:0,tris:0};
 const CS={0x83F0:.5,0x83F1:.5,0x83F2:1,0x83F3:1,0x8C4C:.5,0x8C4D:.5,0x8C4F:1,0x8E8C:1,0x8E8D:1};
 const sz=f=>CS[f]||({0x8229:1,0x822B:2,0x881A:8,0x8814:16,0x81A5:2,0x822D:2,0x822E:4,0x8D62:2}[f]||4),tg=t=>t>=0x8515&&t<=0x851A?0x8513:t;
 const w=(n,f)=>{const o=G[n];G[n]=function(...a){const r=o.apply(this,a);try{f(a)}catch(e){}return r}},cur=t=>B.get(act+'|'+tg(t)),add=(t,k,v)=>{const x=cur(t);let m=T.get(x);if(!m)T.set(x,m={});m[k]=v};
 w('activeTexture',a=>act=a[0]);w('bindTexture',a=>B.set(act+'|'+a[0],a[1]));w('deleteTexture',a=>T.delete(a[0]));
 w('texStorage2D',a=>{let s=0;for(let i=0;i<a[1];i++)s+=Math.max(1,a[3]>>i)*Math.max(1,a[4]>>i);add(a[0],'s',s*sz(a[2])*(a[0]===0x8513?6:1))});
 w('texStorage3D',a=>{let s=0;for(let i=0;i<a[1];i++)s+=Math.max(1,a[3]>>i)*Math.max(1,a[4]>>i)*(a[0]===0x806F?Math.max(1,a[5]>>i):a[5]);add(a[0],'s',s*sz(a[2]))});
 w('texImage2D',a=>{let W=a[3],H=a[4];if(a.length<7){W=a[5].width;H=a[5].height}add(a[0],a[0]+'.'+a[1],W*H*sz(a[2]))});
 w('texImage3D',a=>add(a[0],'l'+a[1],a[3]*a[4]*a[5]*sz(a[2])));w('compressedTexImage2D',a=>add(a[0],a[0]+'.'+a[1],(a[6]||{}).byteLength||0));
 w('generateMipmap',a=>{const m=T.get(cur(a[0]));if(m&&!m.s)m.g=Object.values(m).reduce((x,y)=>x+y,0)/3});
 w('bindRenderbuffer',a=>rb=a[1]);w('renderbufferStorage',a=>T.set(rb,{s:a[2]*a[3]*sz(a[1])}));w('renderbufferStorageMultisample',a=>T.set(rb,{s:a[1]*a[3]*a[4]*sz(a[2])}));w('deleteRenderbuffer',a=>T.delete(a[0]));
 const tri=(m,n)=>m===4?n/3:m===5||m===6?n-2:0;w('drawElements',a=>{C.calls++;C.tris+=tri(a[0],a[1])});w('drawArrays',a=>{C.calls++;C.tris+=tri(a[0],a[2])});w('drawElementsInstanced',a=>{C.calls++;C.tris+=tri(a[0],a[1])*a[4]});w('drawArraysInstanced',a=>{C.calls++;C.tris+=tri(a[0],a[2])*a[3]});
 window.__mem=()=>{const L=[...T.values()].map(m=>Object.values(m).reduce((x,y)=>x+y,0)).sort((x,y)=>y-x);return{MB:Math.round(L.reduce((x,y)=>x+y,0)/1048576),n:L.length,top:L.slice(0,14).map(v=>+(v/1048576).toFixed(1))}}},q);
await p.goto('file://'+path.resolve(dir)+'/index.html');await p.waitForFunction('window.__ready',null,{timeout:200000});console.log('menu',JSON.stringify(await p.evaluate(()=>__mem())));
await p.evaluate(()=>__start('isr','normal'));await p.waitForFunction('window.__g',null,{timeout:400000});await p.waitForTimeout(15000);
const A=await p.evaluate(()=>{const g=__g;g.speed=0;const m=f=>{const L=g.sim.ents.filter(e=>e.isB&&f(e));return[L.reduce((s,e)=>s+e.x,0)/L.length,L.reduce((s,e)=>s+e.z,0)/L.length]};for(const e of g.sim.ents)if(e.isB)e.spot=1e9;const t=g.sim.ents.filter(e=>/^ctower./.test(e.k));let best=null,bn=-1;for(const e of t){const n=t.filter(o=>Math.hypot(o.x-e.x,o.z-e.z)<45).length;if(n>bn){bn=n;best=e}}const hq=g.sim.ents.find(e=>e.k==='hq'&&e.team===0);return{telaviv:[best.x,best.z],hq:[hq.x,hq.z],gaza:m(e=>e.pal==='gaza')}});
for(const [n,[x,z]] of Object.entries(A))for(const d of [32,60])for(const yaw of [0,120]){await p.evaluate(([x,z,d,yaw])=>{const g=__g;Object.assign(g.goal,{x,z,d,yaw});Object.assign(g.c,g.goal)},[x,z,d,yaw*Math.PI/180]);await p.waitForTimeout(4000);
 const r=await p.evaluate(async()=>{window.__hold=1;const g=__g;const f=()=>{__c.calls=__c.tris=0;g.frame(.016);return[__c.calls,Math.round(__c.tris)]};f();const r=[f(),f(),f()].sort((a,b)=>a[1]-b[1])[1];window.__hold=0;return r});
 await p.screenshot({path:`${__dirname}/out/me_${n}_${d}_${yaw}.png`,timeout:240000});console.log(n,'d'+d,'yaw'+yaw,'calls',r[0],'tris',r[1])}
console.log('mem',JSON.stringify(await p.evaluate(()=>__mem())));await b.close()})().catch(e=>{console.log('ERR',e.message.slice(0,400));process.exit(1)});
