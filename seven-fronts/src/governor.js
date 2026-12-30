// Keeps the frame rate playable. First it leaves out costly shading that is hardly missed (lean), and only then it scales the 3D picture,
// never below .75 of the player's setting (.6 on low, .64 when even that is far too slow: one quality step, not more): a sharp far view matters more than fine shadows in corners.
export class Governor {
  constructor() { this.scale = 1; this.lean = 0; this.fps = 60; this.reset(); this.good = 0; this.wait = 0; this.slow = 0; this.fast = 0; this.over = 1; this.falls = 0; this.top = 1; }
  reset() { this.n = 0; this.t = 0; }
  // dt: raw seconds since the previous frame. Returns true when the scale changed.
  tick(dt) {
    if (dt > .5) { this.reset(); return false; }          // hidden window or a loading hitch, not a slow card
    this.n++; this.t += dt; this.wait = Math.max(0, this.wait - dt); if (this.t < 1.5) return false;
    this.fps = this.n / this.t; this.reset(); const s = this.scale, l = this.lean;
    this.slow = this.scale <= .75 && this.fps < 28 ? this.slow + 1 : 0;
    this.fast = this.scale === 1 && !this.lean && this.fps > 57 ? this.fast + 1 : 0;   // 40 in a row is a minute of smooth play
    const want = this.low ? 34 : 45, back = this.low ? 48 : 57;   // a weak chip: a steady 35 with a sharper picture beats 45 in mush
    if (this.fps < want) {
      this.good = 0;
      if (this.over > 1 && s > 1 / this.over + .01) { this.top = ++this.falls > 1 ? 1 / this.over : 1; this.scale = 1 / this.over; this.wait = 25; }      // finer than the screen: the first thing to go, and after the second try for good
      else if (!this.low && l < 2) { this.lean = l + 1; this.wait = 25; }
      else { this.scale = Math.max(Math.min(s, this.low ? .6 : this.fps < 24 ? .64 : .75), s * (this.fps < 30 ? .85 : .92)); if (this.scale < s) this.wait = 25; }
    }
    else if (this.fps > back && (s < this.top || l) && !this.wait) { if (++this.good >= 4) { this.good = 0; if (l && s >= 1 / this.over - .01) { this.lean = l - 1; this.wait = 20; } else { this.scale = Math.min(this.top, s * 1.08); this.wait = 6; } } }
    else this.good = 0;
    return this.scale !== s || this.lean !== l;
  }
}
