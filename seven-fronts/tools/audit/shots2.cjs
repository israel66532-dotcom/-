// node shots.cjs <mission> <quality> name:x,z,d,yaw ... | name:@prop,d  (finds instances of a prop/bld key)
const path=require('path');const {chromium}=require('/opt/node-tools/node_modules/playwright');const O=path.join(__dirname,'../out');
const [mid,q,...views]=process.argv.slice(2);
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1280,height:720}});p.setDefaultTimeout(400000);
p.on('pageerror',e=>console.log('ERR',e.message.slice(0,200)));
await p.addInitScript(q=>{window.__dev=1;localStorage.setItem('sf-cfg',JSON.stringify({q,edge:false,auto:false}))},q);
await p.goto('file://'+path.join(__dirname,'../game/index.html'));await p.waitForFunction('window.__ready');await p.evaluate(id=>__start(id,'easy'),mid);await p.waitForFunction('window.__g');await p.evaluate(a=>{window.__add=JSON.parse(a)},process.env.ADD||'null');await p.waitForTimeout(1500);
const l=await p.evaluate(()=>{window.__hold=1;const g=__g,s=g.sim;if(window.__add)for(const [k,x,z] of window.__add)s.addB(k,x,z,0,1,true);for(let i=0;i<50;i++)s.step(.04);g.paused=true;s.vis.fill(2);s.seen.fill(1);g.world.setFog(s.vis);for(let i=0;i<8;i++)g.world.update(.5,g.cam,g.f,g.t);document.querySelector('#ui').style.visibility='hidden';
 const r={};for(const e of s.ents)(r[e.k]=r[e.k]||[]).push([e.x|0,e.z|0]);return r});require('fs').writeFileSync(`${O}/${mid}-ents.json`,JSON.stringify(l));
for(const v of views){const [n,r]=v.split(':');let [x,z,d,yaw=0]=r.split(',').map(Number);if(r[0]==='@'){const [k,i,dd]=r.slice(1).split(',');const e=(l[k]||[])[+i||0];if(!e){console.log('no',k);continue}[x,z]=e;d=+dd||40;yaw=.3}
 await p.evaluate(({x,z,d,yaw})=>{const g=__g;g.goal={x,z,d,yaw};g.c={x,z,d,yaw};g.hh=undefined;for(let i=0;i<2;i++)g.frame(.016)},{x,z,d,yaw});await p.waitForTimeout(100);await p.screenshot({path:`${O}/${mid}-${n}.jpg`,type:'jpeg',quality:85,timeout:240000});console.log('shot',n)}
await b.close()})().catch(e=>{console.log(e.message);process.exit(1)});
