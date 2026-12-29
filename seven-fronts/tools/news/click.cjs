const {chromium}=require('playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1600,height:900}});p.on('pageerror',e=>console.log('ERR',e.stack));
await p.goto('file:///tmp/claude-0/s/259554362446/scratchpad/news/pg/index.html');
await p.evaluate(()=>{boot('isr',{});G.news.test.alerts([{id:1,area:'חיפה',x:122,z:68,eta:9},{id:2,area:'אילת',x:104,z:219,eta:12}]);G.news.test.say('home',{at:'בחיפה'},[5,6]);});await p.waitForTimeout(1500);
const at=(x,y)=>p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return e.tagName+'.'+e.className},[x,y]);
console.log('header',await at(1450,290),'| area title',await at(1500,347),'| place',await at(1500,380),'| beside',await at(1290,400));
await p.mouse.click(1500,380);await p.mouse.click(1100,695);console.log('looks',await p.evaluate(()=>JSON.stringify(G.looks)));
await p.keyboard.press('Tab');console.log('strap',await at(1100,695));
await p.evaluate(()=>{G.news.test.alerts([]);['tally','dome','fish'].forEach(k=>G.news.test.say(k,{n:23,night:true}));});await p.waitForTimeout(16000);
const o=await p.evaluate(()=>{const r=[...document.querySelectorAll('.nw-r button')].map(b=>{const q=b.getBoundingClientRect();return [b.textContent.slice(0,18),q.left|0,q.right|0]});return JSON.stringify(r)});console.log('ticker',o);await p.screenshot({path:'/tmp/claude-0/s/259554362446/scratchpad/news/pg/tick.png'});await b.close();})();
