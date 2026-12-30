// When a speaker has something to say: reads the battle and names the moments. The window, the queue and the quiet between the clips
// are in speakers.js; a moment that comes at a bad time is simply dropped there.
export function createCues(game, spk) {
  const s = game.sim, m = s.m, id = m.id, st = s.stats; let acc = 0, was = null, fronts = 0, inside = false, first = true, inter = 0, leak = 0, peak = 0, poor = false, threat = 260 + Math.random() * 120, base = -999, home = -999, begun = false;
  const say = (ev, ctx) => spk.say(ev, { m: id, ...ctx }), city = new Set();
  function watch() {
    if (!begun && s.t > 4) { begun = true; say('start'); }
    const G = s.gs || [], g = m.goals || [];
    if (was) G.forEach((q, i) => { if (q.ok && was[i] === false && g[i]?.t === 'front') say(fronts++ ? 'front' : 'front_first', { f: g[i].f }); }); was = G.map(q => !!(q.ok || q.keep));
    // a barrage: many things in the air at once, over when the last warning is gone
    const L = s.alerts || [], n = st.inter - inter, k = st.leaked - leak;
    if (L.length && !inside) { inside = true; inter = st.inter; leak = st.leaked; }
    else if (!L.length && inside) { inside = false; if (n + k > 7) say(k ? 'barrage_over' : 'barrage_clean'); }
    if (first && L.length > 1 && !s.econ) { first = false; say('barrage_first'); }
    if (s.t > threat && !L.length) { threat = s.t + 480 + Math.random() * 240; say('enemy_threat'); }
    if (s.townMax && s.town < .62 && !city.has('low')) { city.add('low'); say('city_low'); }
    const E = s.econ; if (E && s.t > 200 && E.hour > 8 && E.hour < 17) { peak = Math.max(peak, E.perMin); if (!poor && E.perMin < peak * .5) { poor = true; say('economy_hurt'); } else if (poor && E.perMin > peak * .85) { poor = false; say('economy_ok'); } }
    if (s.truce && s.truce.t - s.t < 150 && !city.has('truce')) { city.add('truce'); say('ceasefire'); }
  }
  const on = {
    die: e => { if (e?.isB && e.def.civ && !e.def.econ && !e.def.neutral && s.t - home > 200) { home = s.t; say('home_hit'); } },
    hit: e => { if (e?.isB && e.team === 0 && !e.def.civ && !e.def.econ && s.t - base > 300 && Math.hypot(e.x - s.hq.x, e.z - s.hq.z) < 60) { base = s.t; say('base_attack'); } },
    opcue: k => { const e = { launcher: 'op_launcher', jet_lost: 'op_jet_lost', pilot_saved: 'op_pilot_saved', b2_ready: 'op_b2_ready', site_down: 'op_site_down', home_low: 'op_home_low' }[k]; if (e) say(e); },
    prealert: () => { if (first) { first = false; say('barrage_first'); } },
    rank: () => say('rank'), end: () => say(s.ended?.win ? 'victory' : 'defeat'), power: k => { if (k === 'abrams') say('aid_arrived'); },
    news: o => { if (o?.key === 'aid' || o?.key === 'aidm') say('aid_approved'); }, msg: t => { if (/הסיוע האמריקאי מתעכב/.test(t)) say('aid_delayed'); },
  };
  return { event: (n, ...a) => on[n]?.(...a), update: dt => { spk.pause(dt <= 0); if (dt > 0 && (acc += dt) > .5) { acc = 0; watch(); } }, dispose: () => spk.dispose() };
}
