// When a speaker has something to say: reads the battle and names the moments. The window, the queue and the quiet between the clips
// are in speakers.js; a moment that comes at a bad time is simply dropped there.
import { createStreet } from './street.js';

export function createCues(game, spk) {
  const s = game.sim, m = s.m, id = m.id, st = s.stats; let acc = 0, was = null, fronts = 0, inside = false, first = true, inter = 0, leak = 0, peak = 0, poor = false, threat = 260 + Math.random() * 120, base = -999, home = -999, begun = false, arab = 330 + Math.random() * 180, crowd = false;
  // speeches that are not bound to a moment: [event, earliest second, theatres]; tried again until there is room for them
  const speech = [['address_war', 75 + Math.random() * 30, 'gaza leb syr home isr'], ['warn_iran', 300 + Math.random() * 60, 'irn isr'], ['address_reserve', 560 + Math.random() * 120, 'gaza leb syr isr']].filter(q => q[2].includes(id)); let push = 0;
  const say = (ev, ctx) => spk.say(ev, { m: id, ...ctx }), city = new Set();
  // bulletins of the news channel never start under a red alert: they wait here for a quiet moment, or are dropped when they are old news
  const desk = [], later = (ev, secs, ctx, or) => { if (!desk.some(q => q.ev === ev)) desk.push({ ev, ctx, or, till: s.t + secs }); };
  function watch() {
    if (!begun && s.t > 4) { begun = true; say('start'); }
    if (!city.has('war') && s.t > 42 && !m.op) { city.add('war'); later('news_war', 90); }
    if (desk.length && !(s.alerts || []).length && !spk.playing && !spk.q) { const q = desk[0]; if (s.t > q.till) desk.shift(); else if (spk.free(q.ev === 'news_front' ? 3 : 4)) { desk.shift(); say(q.ev, q.ctx) || q.or && say(q.or); } }
    const G = s.gs || [], g = m.goals || [];
    if (was) G.forEach((q, i) => { if (q.ok && was[i] === false && g[i]?.t === 'front') { say(fronts++ ? 'front' : 'front_first', { f: g[i].f }); later('news_front', 260); } }); was = G.map(q => !!(q.ok || q.keep));
    // a barrage: many things in the air at once, over when the last warning is gone
    const L = s.alerts || [], n = st.inter - inter, k = st.leaked - leak;
    if (L.length && !inside) { inside = true; inter = st.inter; leak = st.leaked; }
    else if (!L.length && inside) { inside = false; if (n + k > 7) say(n + k > 18 && !city.has('heavy') && city.add('heavy') ? 'barrage_heavy' : k ? 'barrage_over' : 'barrage_clean'); }
    if (first && L.length > 1 && !s.econ) { first = false; say('barrage_first'); }
    if (s.t > threat && !L.length) { threat = s.t + 480 + Math.random() * 240; say('enemy_threat'); }
    const room = !spk.playing && !spk.q && spk.t - spk.last > spk.gap;
    if (s.t > arab && room && !L.length) { arab = s.t + (say('news_ar') ? 420 + Math.random() * 300 : 40); }
    if (speech.length && room && !L.length) { const i = speech.findIndex(q => s.t > q[1]); if (i >= 0) { if (say(speech[i][0])) speech.splice(i, 1); else speech[i][1] = s.t + 15; } }
    // a large force of ours close to enemy buildings: the prime minister speaks to the other side
    if (!city.has('push') && !s.op && s.t > 120 && (push = (push + 1) % 8) === 0) { const F = s.ents.filter(e => e.isB && e.team === 1 && !e.dead); let k = 0; for (const u of s.ents) if (!u.isB && !u.dead && u.team === 0 && u.def.w && u.kind !== 'heli' && u.kind !== 'uav' && F.some(b => Math.abs(b.x - u.x) + Math.abs(b.z - u.z) < 62)) k++; if (k >= 9 && say('big_attack')) city.add('push'); }
    const D = (s.econ?.demo?.city ?? -1) === 2; if (D && !crowd) say('demo'); crowd = D;
    if (s.townMax && s.town < .62 && !city.has('low')) { city.add('low'); say('city_low'); }
    const E = s.econ; if (E && s.t > 200 && E.hour > 8 && E.hour < 17) { peak = Math.max(peak, E.perMin); if (!poor && E.perMin < peak * .5) { poor = true; later('news_econ', 120, null, 'economy_hurt'); } else if (poor && E.perMin > peak * .85) { poor = false; say('economy_ok'); } }
    if (s.truce && s.truce.t - s.t < 150 && !city.has('truce')) { city.add('truce'); say('ceasefire'); }
  }
  const street = createStreet(game, spk);
  const on = {
    die: e => { if (e?.isB && e.def.civ && !e.def.econ && !e.def.neutral && s.t - home > 200) { home = s.t; later('news_town', 80, null, 'home_hit'); } },
    hit: e => { if (e?.isB && e.team === 0 && !e.def.civ && !e.def.econ && s.t - base > 300 && Math.hypot(e.x - s.hq.x, e.z - s.hq.z) < 60) { base = s.t; say('base_attack'); } },
    opcue: k => { const e = { launcher: 'op_launcher', jet_lost: 'op_jet_lost', pilot_saved: 'op_pilot_saved', b2_ready: 'op_b2_ready', site_down: 'op_site_down', home_low: 'op_home_low' }[k]; if (e) say(e); },
    prealert: () => { if (first) { first = false; say('barrage_first'); } },
    econhit: o => later('news_sea', 70, { k: o?.k }),
    rank: () => say('rank'), end: () => say(s.ended?.win ? 'victory' : 'defeat'), power: k => { if (k === 'abrams') say('aid_arrived'); },
    news: o => { if (o?.key === 'aid' || o?.key === 'aidm') say('aid_approved'); }, msg: t => { if (/הסיוע האמריקאי מתעכב/.test(t)) say('aid_delayed'); },
  };
  return { event: (n, ...a) => on[n]?.(...a), update: dt => { spk.pause(dt <= 0); street.update(dt); if (dt > 0 && (acc += dt) > .5) { acc = 0; watch(); } }, dispose: () => { street.dispose(); spk.dispose(); } };
}
