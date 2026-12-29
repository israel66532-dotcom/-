// applyVariant(m, ch): edits the 'isr' mission object in place (used in node checks and injected into a private game build)
// ch: { fields:[[x,z]..], cities:{i:[x,z]}, yoshTowns:{i:[x,z]}, villages:{i:[x,z]}, cells:{i:[x,z]}, piles:{i:[x,z]}, start:{i:[x,z]},
//       drop:{vill:[i..],cells:[i..],piles:[i..],start:[i..]}, add:{vill:[[x,z]..],cells:[[x,z]..],piles:[[x,z]..],start:[[k,x,z]..]} }
function applyVariant(m, ch) {
  if (ch.scale) {                       // the whole mission on a larger map
    const k = ch.scale, q = (v) => Math.round(v * k * 10) / 10, G0 = m.geo, pt = (p) => typeof p[0] === 'string' ? [p[0], q(p[1]), q(p[2])] : [q(p[0]), q(p[1])].concat(p.slice(2)), L = (a) => a.map(pt);
    const g = { coast: L(G0.coast), redSea: L(G0.redSea), kinneret: L(G0.kinneret), deadSea: L(G0.deadSea), jordan: L(G0.jordan), borders: {}, hills: L(G0.hills), cities: L(G0.cities), bases: L(G0.bases), yosh: { towns: L(G0.yosh.towns), villages: L(G0.yosh.villages), cells: L(G0.yosh.cells) }, airfields: L(G0.airfields), fronts: L(G0.fronts), offmap: {} };
    for (const n in G0.borders) g.borders[n] = L(G0.borders[n]); for (const n in G0.offmap) g.offmap[n] = pt(G0.offmap[n]);
    Object.assign(m, { size: 240 * k, geo: g, player: pt(m.player), towns: L(m.towns), vill: L(m.vill), piles: L(m.piles), fields: L(m.fields), start: L(m.start), labels: L(m.labels), foes: m.foes.map((f) => Object.assign({}, f, { x: q(f.x), z: q(f.z) })), outposts: (m.outposts || []).map((o) => Object.assign({}, o, { x: q(o.x), z: q(o.z) })) });
    for (const n of ['edge', 'ships']) if (m[n]) m[n] = L(m[n]); if (m.boats) m.boats = pt(m.boats);
    delete ch.scale;
  }
  const G = m.geo, nC = G.cities.length;
  for (const i in ch.cities || {}) { const p = ch.cities[i]; G.cities[i][1] = p[0]; G.cities[i][2] = p[1]; m.towns[i][0] = p[0]; m.towns[i][1] = p[1]; if (m.labels && m.labels[i]) { m.labels[i][1] = p[0]; m.labels[i][2] = p[1]; } }
  for (const i in ch.yoshTowns || {}) { const p = ch.yoshTowns[i]; G.yosh.towns[i][1] = p[0]; G.yosh.towns[i][2] = p[1]; m.towns[nC + +i][0] = p[0]; m.towns[nC + +i][1] = p[1]; if (m.labels && m.labels[nC + +i]) { m.labels[nC + +i][1] = p[0]; m.labels[nC + +i][2] = p[1]; } }
  for (const i in ch.villages || {}) { const p = ch.villages[i]; m.vill[i][0] = p[0]; m.vill[i][1] = p[1]; }
  const cellFoes = m.foes.filter((f) => f.f === 'cells');
  for (const i in ch.cells || {}) { const p = ch.cells[i]; cellFoes[i].x = p[0]; cellFoes[i].z = p[1]; }
  for (const i in ch.piles || {}) m.piles[i] = ch.piles[i].slice();
  for (const i in ch.start || {}) { m.start[i][1] = ch.start[i][0]; m.start[i][2] = ch.start[i][1]; }
  const D = ch.drop || {}, A = ch.add || {};
  if (D.vill) m.vill = m.vill.filter((v, i) => !D.vill.includes(i));
  if (D.piles) m.piles = m.piles.filter((v, i) => !D.piles.includes(i));
  if (D.start) m.start = (m.start || []).filter((v, i) => !D.start.includes(i));
  if (D.cells) m.foes = m.foes.filter((f) => f.f !== 'cells' || !D.cells.includes(cellFoes.indexOf(f)));
  for (const v of A.vill || []) m.vill.push([v[0], v[1], v[2] || 3]);
  for (const c of A.cells || []) m.foes.push({ k: 'tunnel', x: c[0], z: c[1], f: 'cells' });
  for (const p of A.piles || []) m.piles.push(p.slice());
  for (const s of A.start || []) (m.start || (m.start = [])).push(s.slice());
  if (ch.fields) m.fields = ch.fields.map((f) => f.slice());
  return m;
}
module.exports = { applyVariant };
