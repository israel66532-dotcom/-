// Keeps the frame rate playable by scaling the render resolution (HUD stays sharp: it is not part of the canvas).
export class Governor {
  constructor() { this.scale = 1; this.fps = 60; this.reset(); this.good = 0; this.wait = 0; this.slow = 0; this.fast = 0; }
  reset() { this.n = 0; this.t = 0; }
  // dt: raw seconds since the previous frame. Returns true when the scale changed.
  tick(dt) {
    if (dt > .5) { this.reset(); return false; }          // hidden window or a loading hitch, not a slow card
    this.n++; this.t += dt; this.wait = Math.max(0, this.wait - dt); if (this.t < 1.5) return false;
    this.fps = this.n / this.t; this.reset(); const s = this.scale;
    this.slow = this.scale <= .6 && this.fps < 28 ? this.slow + 1 : 0;
    this.fast = this.scale === 1 && this.fps > 57 ? this.fast + 1 : 0;   // 40 in a row is a minute of smooth play
    const want = this.low ? 34 : 45, back = this.low ? 48 : 57;   // a weak chip: a steady 35 with a sharper picture beats 45 in mush
    if (this.fps < want) { this.good = 0; this.scale = Math.max(.6, s * (this.fps < 30 ? .8 : .9)); if (this.scale < s) this.wait = 25; }
    else if (this.fps > back && s < 1 && !this.wait) { if (++this.good >= 4) { this.good = 0; this.scale = Math.min(1, s * 1.08); this.wait = 6; } }
    else this.good = 0;
    return this.scale !== s;
  }
}
