// A card that needs `cost` ms per frame at full resolution must settle at a playable rate without oscillating.
import { Governor } from '../src/governor.js';
let bad = 0;
for (const [cost, lo, hi, low, over = 1] of [[8, 1, 1], [20, 1, 1], [28, .75, 1], [36, .7, .95], [80, .6, .75], [28, 1, 1, true], [40, .6, .95, true], [80, .6, .6, true], [10, 1, 1, false, 1.25], [18, .8, 1, false, 1.25], [30, .64, .8, false, 1.25]]) {
  const g = new Governor(); g.low = low; g.over = over; let t = 0, late = 0;
  while (t < 240) { const ms = Math.max(1000 / 60, 3 + (cost - 3) * g.scale ** 2 * [1, .82, .72][g.lean]), ch = g.tick(ms / 1000); t += ms / 1000; if (ch && t > 60) late++; }
  const ok = g.scale >= lo - 1e-9 && g.scale <= hi + 1e-9 && late < 12; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', `${low ? 'weak chip, ' : ''}cost ${cost} ms -> scale ${g.scale.toFixed(2)}, left out ${g.lean}, ${g.fps.toFixed(0)} fps, late changes ${late}`);
}
process.exit(bad ? 1 : 0);
