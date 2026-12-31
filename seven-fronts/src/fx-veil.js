// Seven Fronts — combat FX: how much smoke the picture may hold. Smoke tells where something burns, it never hides who stands there.
// Two things: a veil over every place of the field that lasting smoke and dust fill up together (what is fresh may be thick, what stays
// shares one thin layer), and the columns over burning things: narrow foot, dense for some metres and some seconds, then a thread in the wind.
const CELL = 3, N = 64, CAP = 0.55;       // CAP: optical depth of all lasting smoke over one place, 1 - exp(-.55) = .42 of the ground hidden
const COLS = 48, F = 9;                    // x, y, z, last call, dense since, next puff, -, size, darkness

export function makeVeil(c, spawn) {
  const { rnd, eye, load } = c, tau = new Float32Array(N * N), at = new Float32Array(N * N), E = [0, 0, 0];
  const cols = new Float64Array(COLS * F).fill(-1e6);
  let T = 0, crowd = 0;
  const cell = (x, z) => (Math.floor(x / CELL) & (N - 1)) * N + (Math.floor(z / CELL) & (N - 1));
  const held = (i) => tau[i] * Math.exp((at[i] - T) * 0.4);

  // A sprite of lasting smoke: how much of its opacity a it may keep once it is no longer fresh. It is booked where the player sees it, on the ground behind it
  function share(x, y, z, g, r, a) {
    eye(E); const h = Math.max(0, y - g), q = E[1] - g > h + 4 ? h / (E[1] - g - h) : 0; x += (x - E[0]) * q; z += (z - E[2]) * q;
    const n = Math.min(3, Math.round(r * 0.6 / CELL)); let s = 0, m = 0;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= n * n + 0.5) { s += held(cell(x + i * CELL, z + j * CELL)); m++; }
    const keep = Math.min(a, 0.3, Math.max(0.06, (CAP - s / m) * 0.75)), add = keep * 0.6;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= n * n + 0.5) { const o = cell(x + i * CELL, z + j * CELL); tau[o] = held(o) + add; at[o] = T; }
    return keep;
  }

  // One call for a burning thing, as often as the caller likes: the calls of one fire are found by their place, and while they come it has a column,
  // which rises at its own even pace (whatever the frame rate). hot: it burns with thick smoke (else it only smoulders, or it is a damaged vehicle that still fights and must be seen: a thin thread from the start)
  function column(x, y, z, size, hot, dark) {
    let b = -1, bd = 2.4 + 0.5 * size, old = 0; bd *= bd;
    for (let i = 0; i < COLS; i++) { const o = i * F; if (cols[o + 3] < cols[old + 3]) old = o; if (T - cols[o + 3] > 4) continue; const d = (cols[o] - x) ** 2 + (cols[o + 1] - y) ** 2 * 0.3 + (cols[o + 2] - z) ** 2; if (d < bd) { bd = d; b = o; } }
    if (b < 0) { b = old; cols[b] = x; cols[b + 1] = y; cols[b + 2] = z; cols[b + 4] = -1; cols[b + 5] = T; cols[b + 7] = size; }
    for (let i = 0; i < 3; i++) cols[b + i] += ((i ? i > 1 ? z : y : x) - cols[b + i]) * 0.4;
    cols[b + 3] = T; cols[b + 7] += (size - cols[b + 7]) * 0.3; cols[b + 8] = dark; if (hot && cols[b + 4] < 0) cols[b + 4] = T;
  }
  function puff(o, q, k, late) {
    const x = cols[o], y = cols[o + 1], z = cols[o + 2], low = cols[o + 4] < 0, S = Math.min(3.4, cols[o + 7]) * (low ? 0.6 : 1), w = c.wind, t = (0.085 - 0.05 * cols[o + 8]) * (0.85 + 0.4 * rnd());
    const foot = (1.05 + 0.4 * S) * (0.72 + 0.28 * q), top = (1.8 + 0.7 * S) * (0.7 + 0.3 * q) * (0.75 + 0.25 * k), H = (4.4 + 1.9 * S) * (0.85 + 0.15 * q) * (0.7 + 0.3 * k), rise = 2.3 + 0.5 * S;
    spawn(x + (rnd() - 0.5) * 0.3 * S, y + 0.25 * S, z + (rnd() - 0.5) * 0.3 * S, w.x * 0.9 + (rnd() - 0.5) * 0.35, rise, w.z * 0.9 + (rnd() - 0.5) * 0.35, -late, (4.6 + 1.4 * rnd() + 0.4 * S) * (0.7 + 0.3 * k), foot, top * (0.85 + 0.35 * rnd()), rise,
      t * 1.05, t, t * 0.96, (low ? 0.6 : 0.88 + 0.1 * q) * (0.55 + 0.45 * k), 0.34 + 0.24 * k, H);
  }

  // every frame: the columns rise. The more of them stand in the picture the thinner and lower is each: together they stay a small part of it
  function tick(dt) {
    T += dt; let n = 0; const k = Math.min(1, Math.pow(3.2 / Math.max(1, crowd), 0.75));
    for (let o = 0; o < COLS * F; o += F) {
      if (T - cols[o + 3] > 1.1) continue;
      const age = cols[o + 4] < 0 ? 99 : T - cols[o + 4], q = age < 6 ? 1 : age > 9.5 ? 0 : (9.5 - age) / 3.5; n += cols[o + 4] < 0 ? 0.2 : 0.35 + 0.65 * q;
      cols[o + 5] = Math.max(cols[o + 5], T - 0.3); while (cols[o + 5] <= T) { puff(o, q, k, T - cols[o + 5]); cols[o + 5] += (0.2 - 0.07 * q) / Math.max(0.6, load()); }
    }
    crowd += (n - crowd) * Math.min(1, dt * 3);
  }
  return { share, column, tick, crowd: () => crowd };
}
