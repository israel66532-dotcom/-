def sub(f,rs):
    s=open(f,encoding='utf8').read()
    for a,b in rs:
        assert s.count(a)==1,(f,s.count(a),a[:70]); s=s.replace(a,b)
    open(f,'w',encoding='utf8').write(s)
sub('src/main.js',[
("this.f = new THREE.Vector3(m.player[0]","this.S = m.size || 240; this.big = this.S / 240;   // map size in world units, and how many times larger than a classic theatre\n    this.f = new THREE.Vector3(m.player[0]"),
("on: (n, ...a) => this.event(n, ...a), seed: Date.now() % 9973 });","on: (n, ...a) => this.event(n, ...a), seed: Date.now() % 9973 }); this.S = this.sim.size || this.S; this.big = this.S / 240;"),
("  look(x, z) { this.goal.x = x; this.goal.z = z; }","""  look(x, z) { this.goal.x = x; this.goal.z = z; }
  /** Jump to a base. Without an index: headquarters first, the next base on every quick repeat. */
  base(i) {
    const s = this.sim, B = s.m.geo?.bases, h = s.hq, now = performance.now(), home = B ? B.findIndex(b => b[0] === 'המפקדה') : 0, n = B?.length || 1;
    if (i === undefined) i = now - this.baseAt < 2500 ? (this.baseI + 1) % n : Math.max(0, home); this.baseI = i; this.baseAt = now;
    if (i === home || !B) { if (!h.dead) this.sel = [h]; this.look(h.x, h.z); } else { this.sel = []; this.look(B[i][1], B[i][2]); } audio.sfx('click');
  }
  get maxD() { return 104 * (1 + .75 * (this.big - 1)); }"""),
("this.goal.d = Math.min(104,","this.goal.d = Math.min(this.maxD,"),
("if (k === 'Home') { const h = this.sim.hq; if (!h.dead) { this.sel = [h]; this.look(h.x, h.z); } return; }","if (k === 'Home' || k === 'KeyV') return this.base();"),
("this.world.heightAt(Math.min(240, Math.max(0, X)), Math.min(240, Math.max(0, Z)))","this.world.heightAt(Math.min(this.S, Math.max(0, X)), Math.min(this.S, Math.max(0, Z)))"),
("return [Math.min(239, Math.max(1, X)), Math.min(239, Math.max(1, Z))]","return [Math.min(this.S - 1, Math.max(1, X)), Math.min(this.S - 1, Math.max(1, Z))]"),
("const v = g.d * 1.05 * cfg.scroll * dt","const v = g.d * 1.05 * Math.pow(this.big, .4) * cfg.scroll * dt"),
("g.x = Math.min(236, Math.max(4, g.x)); g.z = Math.min(238, Math.max(4, g.z));","g.x = Math.min(this.S - 4, Math.max(4, g.x)); g.z = Math.min(this.S - 2, Math.max(4, g.z));"),
("this.world.heightAt(Math.min(240, Math.max(0, this.cam.position.x)), Math.min(240, Math.max(0, this.cam.position.z)))","this.world.heightAt(Math.min(this.S, Math.max(0, this.cam.position.x)), Math.min(this.S, Math.max(0, this.cam.position.z)))"),
("['תפריט בנייה / מפקדה', '<kbd>B</kbd> / <kbd>Home</kbd>']","['תפריט בנייה', '<kbd>B</kbd>'], ['מעבר בין הבסיסים', '<kbd>V</kbd> או <kbd>Home</kbd>, שוב ושוב']"),
("""    for (const [n, x, z] of this.sim.m.labels || []) { const p = this.proj(x, this.world.heightAt(x, z) + 9, z); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue; c.font = '700 17px Rubik'; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#000a'; c.fillStyle = '#fff'; c.strokeText(n, p[0], p[1]); c.fillText(n, p[0], p[1]); }
""","    this.cityNames(c);\n"),
("  dispose() { this.un.forEach","""  /** City names, over the centre of each city. They step aside for the red alert panel and never sit on each other. */
  cityNames(c) {
    const L = this.sim.m.labels; if (!L) return; const px = Math.round(18 + 4 * Math.min(1, Math.max(0, (this.c.d - 60) / 80))), A = this.news?.box?.() || null, put = []; c.font = `700 ${px}px Rubik`; c.textAlign = 'center'; c.lineJoin = 'round';
    for (const [n, x, z] of L) {
      const p = this.proj(x, this.world.heightAt(x, z) + 9, z); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue; const w = ((this.nameW ||= {})[n + px] ||= c.measureText(n).width) / 2 + 6; let X = p[0]; const y = p[1];
      if (A && y > A[1] - px && y < A[3] + px && X + w > A[0]) { if (X > A[0]) continue; X = A[0] - w; } if (put.some(q => Math.abs(q[0] - X) < q[2] + w && Math.abs(q[1] - y) < px * 1.15)) continue; put.push([X, y, w]);
      c.lineWidth = 5; c.strokeStyle = '#0b0d09d0'; c.strokeText(n, X, y); c.fillStyle = '#fff'; c.fillText(n, X, y);
    }
  }
  dispose() { this.un.forEach"""),
])
sub('src/ui.js',[
('<canvas width="240" height="240"></canvas></div>','<canvas></canvas></div>'),
("this.q = s => $(s, root); this.mini = this.q('.map canvas'); const G = game;","this.q = s => $(s, root); this.mini = this.q('.map canvas'); const G = game, S = this.S = game.S || 240, fogN = game.sim.nav?.N || S / 2; this.mini.width = this.mini.height = S;"),
("/ r.width * 240, (e.clientY - r.top) / r.height * 240]","/ r.width * S, (e.clientY - r.top) / r.height * S]"),
("this.fogC.width = this.fogC.height = 120; this.fogD = new ImageData(120, 120); this.mapT = 0;","this.fogC.width = this.fogC.height = fogN; this.fogD = new ImageData(fogN, fogN); this.mapT = 0;\n    const B = game.sim.m.geo?.bases; if (B?.length > 1) { const j = el(`<div class=\"jump\" aria-label=\"מעבר בין הבסיסים\">${B.map((b, i) => `<button type=\"button\" data-i=\"${i}\" title=\"${esc(b[0])} (V)\">${esc(b[0].replace(/^בסיס ה|^ה/, ''))}</button>`).join('')}</div>`); j.onclick = e => { const b = e.target.closest('button'); if (b) G.base(+b.dataset.i); }; root.append(j); }"),
("c = this.mini.getContext('2d'), D = this.fogD.data","c = this.mini.getContext('2d'), S = this.S, z = S / 240, D = this.fogD.data"),
("c.drawImage(this.g.world.minimap, 0, 0, 240, 240); c.imageSmoothingEnabled = true; c.drawImage(this.fogC, 0, 0, 240, 240);","c.imageSmoothingEnabled = true; c.drawImage(this.g.world.minimap, 0, 0, S, S); c.drawImage(this.fogC, 0, 0, S, S);"),
("const r = e.isB ? e.r * .8 : 1.9;","const r = e.isB ? Math.max(e.r * .8, e.def.civ ? 0 : 1.9 * z) : 1.9 * z;"),
("c.fillRect(p.x - 1.6, p.z - 1.6, 3.2, 3.2);","c.fillRect(p.x - 1.6 * z, p.z - 1.6 * z, 3.2 * z, 3.2 * z);"),
("c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.z, 3 + (k * 3 % 1) * 14, 0, 7)","c.lineWidth = 2 * z; c.beginPath(); c.arc(a.x, a.z, (3 + (k * 3 % 1) * 14) * z, 0, 7)"),
("c.strokeStyle = '#fff'; c.lineWidth = 1.5;","c.strokeStyle = '#fff'; c.lineWidth = 1.5 * z;"),
])
sub('src/style.css',[
(".flip .bar{flex-direction:row-reverse}",".jump{position:absolute;right:0;bottom:208px;width:208px;height:28px;display:flex;gap:1px;background:var(--ln);border-top:1px solid var(--ln);border-left:1px solid var(--ln)}.jump button{flex:1;background:var(--pan);color:var(--sand);font-size:14px;font-weight:500}.jump button:hover{background:var(--pan2)}.flip .jump{right:auto;left:0}\n.flip .bar{flex-direction:row-reverse}"),
])
