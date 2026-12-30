// Splits dist/game.js into code plus data files, so each file stays under the page host's limit.
import {readFileSync,writeFileSync,cpSync,rmSync,readdirSync,statSync} from 'node:fs';
const [,,src,out]=process.argv;rmSync(out,{recursive:true,force:true});cpSync(src,out,{recursive:true});rmSync(out+'/game.js');
const b=readFileSync(src+'/game.js'),ok=new Uint8Array(256);for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=')ok[c.charCodeAt(0)]=1;
const lits=[],code=[];let last=0;
for(let i=0;i<b.length;){if(!ok[b[i]]){i++;continue}let j=i;while(j<b.length&&ok[b[j]])j++;
 if(j-i>4000){const q=b[j];if(q===34||q===39||q===96){let s=i-1;if(b[s]!==q){const k=b.lastIndexOf(q,s);if(i-k<60&&b.subarray(k+1,k+6).toString()==='data:')s=k;else s=-1}
  if(s>=0){code.push(b.subarray(last,s),Buffer.from(` __A[${lits.length}] `));lits.push(b.subarray(s+1,j));last=j+1}}}
 i=j+1}
code.push(b.subarray(last));const g=Buffer.concat(code);writeFileSync(out+'/game.js',g);
const LIM=20e6;let f=[],size=0,n=0;const files=[];const flush=()=>{if(!f.length)return;const name=`data${n++}.js`;writeFileSync(`${out}/${name}`,Buffer.concat([Buffer.from('window.__A=window.__A||[];'),...f]));files.push(name);f=[];size=0};
lits.forEach((l,i)=>{if(size+l.length>LIM)flush();f.push(Buffer.from(`__A[${i}]="`),l,Buffer.from('";'));size+=l.length});flush();
let h=readFileSync(out+'/index.html','utf8');const all=[...files,'game.js'];
h=h.replace('<script src="game.js"></script>',`<script>
{ const files=${JSON.stringify(all)}, p=document.querySelector('#boot p'); let i=0;
  const next=()=>{ if(i===files.length) return; p.textContent='טוען חלק '+(i+1)+' מתוך '+files.length+'…'; const s=document.createElement('script'); s.src=files[i]; s.onload=()=>{i++;next()}; s.onerror=()=>{p.textContent='הטעינה נכשלה. רענן את הדף ונסה שוב.'}; document.body.append(s) }; next(); }
</script>`);writeFileSync(out+'/index.html',h);console.log(lits.length,'code',g.length,files.map(x=>x+':'+statSync(out+'/'+x).size).join(' '));
