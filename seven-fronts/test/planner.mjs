// A player who plans (attacks in strength, falls back, defends, uses powers); the plain bot and the novice are in test/sim.mjs. Balance on seeds of one's own:
//   node test/planner.mjs [normal,hard] [h|s|v] [seeds 1-6] [maps]      h planner, s plain bot, v novice -> wins, minutes, homes left of the winners, rockets let through
import { Sim } from '../src/sim.js'; import { UNITS, BLDS, MISSIONS } from '../src/data.js'; import * as T from './sim.mjs'; const hyp = Math.hypot;
export const PLAN={ std:['power','supply','barracks','irondome','factory','power','supply','tower','power','airbase','irondome','tech','power','dronebase','sling','tower'],
  inf:['power','supply','barracks','irondome','barracks','supply','factory','tower','power'], tank:['power','supply','barracks','factory','irondome','supply','power','factory','power','tech','tower'],
  air:['power','supply','factory','power','airbase','power','supply','airbase','power','irondome','tech','power','barracks'], none:[], turtle:['power','supply','barracks','irondome','tower','tower','power','tower','factory','irondome','power','tower','tower','sling','supply'] };
// C: {plan, comp:{unit:weight}, at: army size to attack, retreat, powers, act: seconds between actions, econ}
export function player(s, C){ let next=0, pi=0, state='build', last=0; const [px,pz]=s.m.player, spent={}; s.spent=spent; const plan=PLAN[C.plan];
  const place=(k)=>{ s.build1 ||= null; const dummy=T.bot(s); return s.build1(k,pi,px,pz); };
  return ()=>{ if(s.t<next) return; next=s.t+(C.act||2);
    for(const k of ['supply','barracks','factory']) if(plan.indexOf(k)>=0&&plan.indexOf(k)<pi&&!s.ents.some(e=>e.k===k&&e.team===0&&!e.dead)&&!s.locked(k)&&s.money>=BLDS[k].cost) place(k);
    let saving=false;
    if(pi<plan.length){ const k=plan[pi]; if(s.m.ban.includes(k)) pi++; else if(!s.locked(k)){ if(s.money>=BLDS[k].cost){ if(place(k)) pi++; else if((C.f=(C.f||0)+1)>8){pi++;C.f=0;} } else saving=true; } }
    const cnt=k=>s.ents.filter(e=>e.team===0&&e.k===k&&!e.dead).length;
    const q=(b,k,max)=>{ for(const e of s.mine(b)) if(e.q.length<2&&cnt(k)+e.q.length<max&&!s.enqueue(e,k)){spent[k]=(spent[k]||0)+UNITS[k].cost;} };
    q('hq','d9',2); q('supply','truck',C.trucks||6);
    if(!saving||s.money>2500||C.greedy) for(const [k,n] of Object.entries(C.comp||{})) q(UNITS[k].from,k,n);
    if(C.up) for(const u of ['ammo','armor']) if(!s.up[u]) for(const e of s.mine('tech')) if(!e.q.length) s.enqueue(e,u);
    if(s.econ&&C.econ!==0){ for(const k of ['aid','repair','reserve']) { const c=s.econ.choices.find(c=>c.k===k); if(c.cd<=0&&!c.err) s.econCmd(k);} }
    const army=s.ents.filter(u=>u.team===0&&!u.isB&&(u.def.w||u.def.suicide)&&u.kind!=='jet'&&u.kind!=='ship'); const jets=s.ents.filter(u=>u.kind==='jet'&&u.team===0&&u.st==='park'&&!(u.arm>0));
    const tg=()=>{ const G=new Set(); for(const g of s.m.goals) for(const e of s.ents) if(e.team===1&&e.isB&&!e.dead&&(g.t==='kill'&&e.k===g.k||g.t==='front'&&e.front===g.f&&!e.k.startsWith('etower'))) G.add(e); let b=null,bd=1e9; const cx=army.length?army.reduce((a,u)=>a+u.x,0)/army.length:px, cz=army.length?army.reduce((a,u)=>a+u.z,0)/army.length:pz; for(const e of G){const d=hyp(e.x-cx,e.z-cz); if(d<bd){bd=d;b=e;}} return b; };
    if(C.def&&state==='build'&&!(s.dfT>s.t)){ const th=s.ents.find(e=>e.team===1&&!e.isB&&!e.dead&&e.kind!=='ship'&&s.ents.some(b=>b.team===0&&b.isB&&!b.def.civ&&!b.dead&&hyp(b.x-e.x,b.z-e.z)<34)); if(th){s.dfT=s.t+6; s.move(army.filter(u=>hyp(u.x-th.x,u.z-th.z)<120),th.x,th.z,'amove');} }
    if(C.never) return; const g=tg(); if(!g) return;
    if(jets.length&&jets.length>=(C.jets||2)){ const sam=C.sead&&s.ents.find(e=>e.team===1&&e.k==='esam'&&!e.dead); s.attack(jets,sam||g); }
    if(C.powers!==0) for(const p of ['strike','tlam','b2','para','cyber','sat']) if(s.powerState(p)===0&&(state==='go'||p==='strike'||p==='tlam'||p==='b2')) s.power(p,g.x,g.z); if(C.powers!==0&&s.powerState('abrams')===0) s.power('abrams',0,0);
    if(state==='build'&&army.length>=C.at){state='go';s.log?.push([s.t,'ATTACK '+army.length]);}
    if(state==='go'&&army.length<C.at*(C.ret??.35)){state='build';s.log?.push([s.t,'RETREAT']);s.move(army,px,pz-10,'move');}
    if(state==='go'&&s.t-last>12){last=s.t; if(C.cap){const inf=army.filter(u=>u.kind==='inf'); if(inf.length&&s.canCapture(inf,g)&&hyp(inf[0].x-g.x,inf[0].z-g.z)<40) {s.capture(inf,g); s.move(army.filter(u=>u.kind!=='inf'),g.x,g.z,'amove');} else s.move(army,g.x,g.z,'amove');} else s.move(army,g.x,g.z,'amove');}
  }; }
export const H = { plan: 'std', comp: { merkava: 6, spike: 4, rifle: 5, namer: 2, roem: 2, f15: 2 }, at: 14, act: 5, trucks: 4, powers: 1, def: 1 };
if (process.argv[1]?.endsWith('planner.mjs')) {
  const [a, z] = (process.argv[4] || '1-6').split('-').map(Number), want = process.argv[5] || 'gaza,leb,syr,irq,yem,home';
  for (const d of (process.argv[2] || 'normal').split(',')) for (const id of want.split(',')) for (const who of process.argv[3] || 'hs') { const m = MISSIONS.find(q => q.id === id), W = [], L = [], town = [], at = {}, leak = [];
    for (let seed = a; seed <= z; seed++) { const s = new Sim({ mission: m, diff: d, world: T.flatWorld(m), seed }), b = who === 'h' ? player(s, { ...H }) : T.bot(s, who === 'v' ? 'novice' : undefined); while (!s.ended && s.t < 2400) { s.step(1 / 20); b(); for (const k of [300, 600, 900]) if (s.t >= k && !(at[k] ||= {})[seed]) at[k][seed] = Math.round(s.money) + 1; } const w = s.ended?.win; (w ? W : L).push(+(s.t / 60).toFixed(1)); if (w) town.push(s.town); leak.push(s.stats.leaked / s.t * 60); }
    const mean = l => l.length ? l.reduce((p, q) => p + q, 0) / l.length : NaN; console.log(d, id, { h: 'planner', s: 'plain', v: 'novice' }[who], W.length + '/' + (z - a + 1), 'won at', W.sort((p, q) => p - q).join(' ') || '-', '| lost at', L.sort((p, q) => p - q).join(' ') || '-', '| homes', m.towns.length ? mean(town).toFixed(2) : '-', '| leaked a minute', mean(leak).toFixed(0), '| unused', [300, 600, 900].map(k => at[k] ? Math.round(mean(Object.values(at[k]))) : '-').join('/')); }
}
