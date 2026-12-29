// node page.cjs  -> builds pg/, takes the named scenes
const R='/home/user/-/seven-fronts',D='/tmp/claude-0/s/259554362446/scratchpad/news',es=require(R+'/node_modules/esbuild'),fs=require('fs'),{chromium}=require('playwright');
(async()=>{
 await es.build({entryPoints:{page:D+'/tools/page.js',style:R+'/src/style.css'},bundle:true,outdir:D+'/pg',format:'iife',loader:{'.woff2':'file','.webp':'dataurl','.bin':'binary','.json':'json'},logLevel:'error'});
 fs.copyFileSync(D+'/../dev/sh/isr.png',D+'/pg/bg.png');
 fs.writeFileSync(D+'/pg/index.html','<!DOCTYPE html><html lang="he" dir="rtl"><meta charset=utf-8><link rel=stylesheet href=style.css><body style="background:#59603f"><div id="ui"></div><script src="page.js"></script>');
 const sc=require('./scenes.cjs'),want=process.argv.slice(2),b=await chromium.launch();
 for(const [n,s] of Object.entries(sc)){ if(want.length&&!want.includes(n))continue; const p=await b.newPage({viewport:{width:s.w||1600,height:s.h||900},deviceScaleFactor:s.dpr||1,reducedMotion:s.calm?'reduce':'no-preference'}); p.on('pageerror',e=>console.log(n,'ERR',e.stack)); p.on('console',m=>m.type()==='error'&&console.log(n,m.text()));
  await p.goto('file://'+D+'/pg/index.html'); await p.evaluate(()=>document.fonts.ready); const r=await p.evaluate(s.f,s.a); await p.waitForTimeout(s.wait||900); const v=s.after?await p.evaluate(s.after):r; await p.screenshot({path:D+'/pg/'+n+'.png'}); console.log(n,JSON.stringify(v??null)); await p.close(); }
 await b.close();
})();
