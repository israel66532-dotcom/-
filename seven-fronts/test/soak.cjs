// several battles in a row on the released build: memory of the page and of the graphics lists, errors
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--js-flags=--expose-gc']});
const p=await b.newPage({viewport:{width:960,height:540}});p.setDefaultTimeout(300000);p.on('pageerror',e=>console.log('ERR',e.message.slice(0,200)));p.on('console',m=>{if(m.type()==='error')console.log('CERR',m.text().slice(0,200))});
await p.addInitScript(()=>{window.__dev=1;localStorage.setItem('sf-cfg',JSON.stringify({q:'low',edge:false,auto:false,v:98}))});
await p.goto('file://'+process.argv[2]+'/index.html');await p.waitForFunction('window.__ready');console.log('keys',await p.evaluate(()=>Object.keys(window).filter(k=>k.startsWith('__')).join()));
const c=await p.context().newCDPSession(p);await c.send('Performance.enable');const {execSync}=require('child_process');
const mem=async()=>{await c.send('HeapProfiler.collectGarbage');const r=Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));const rss=execSync("ps -eo rss,args | grep -- '--type=\\(renderer\\|gpu\\)' | grep -v grep | awk '{s+=$1} END {print int(s/1024)}'").toString().trim();return 'heap '+Math.round(r.JSHeapUsedSize/1e6)+' nodes '+r.Nodes+' listeners '+r.JSEventListeners+' process MB '+rss};
console.log('menu',await mem());
for(const m of ['gaza','isr','irn','isr','gaza','isr']){await p.evaluate(m=>window.__start(m),m);await p.waitForTimeout(25000);console.log(m,await mem());
 for(let k=0;k<4&&!await p.evaluate(()=>!!document.querySelector('[data-x=out]'));k++){await p.keyboard.press('Escape');await p.waitForTimeout(2500)}
 await p.evaluate(()=>document.querySelector('[data-x=out]')?.click());await p.waitForTimeout(9000);console.log("  menu",await mem(),await p.evaluate(()=>!!document.querySelector('.home,.camp')+' '+document.querySelector('#ui').innerText.slice(0,40).replace(/\n/g,' ')))}
await b.close()})().catch(e=>{console.log('FAIL',e.message.slice(0,300))});
