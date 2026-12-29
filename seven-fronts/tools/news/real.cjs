// node real.cjs <build> <mission> <out.png> <w> <h> <cfg json> <steps-until js> [after js]
const {chromium}=require('playwright');const [,,dir,id,out,w,h,cfg,until,after]=process.argv;
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+w,height:+h}});p.setDefaultTimeout(240000);
p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,400)));p.on('console',m=>m.type()==='error'&&console.log('CON',m.text().slice(0,300)));
await p.addInitScript(c=>{window.__dev=1;if(c.includes('__big'))globalThis.__isrBig=1;localStorage.setItem('sf-cfg',JSON.stringify({q:'low',edge:false,...JSON.parse(c)}));},cfg||'{}');
await p.goto('file://'+dir+'/index.html');await p.waitForFunction('window.__ready');await p.evaluate(id=>__start(id,'normal'),id);await p.waitForFunction('window.__g');
const r=await p.evaluate(u=>{window.__hold=1;const f=eval('(g,s,N)=>('+u+')');const g=__g,s=g.sim,N=g.news.it;let i=0;for(;i<30000&&!f(g,s,N);i++){s.step(.04);if(i%3===0)N.update(.12);}g.goal.d=70;window.__hold=0;return {t:s.t,i,alerts:s.alerts?.length,panel:N?.test.panel.on}},until||'1');console.log(JSON.stringify(r));
await p.waitForTimeout(9000);if(after)console.log(JSON.stringify(await p.evaluate(after)));await p.evaluate('window.__hold=1');await p.waitForTimeout(700);await p.screenshot({path:out,timeout:240000});await b.close();})();
