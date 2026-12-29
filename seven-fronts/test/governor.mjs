// A card that needs `cost` ms per frame at full resolution must settle at a playable rate without oscillating.
import { Governor } from '../src/governor.js';
let bad = 0;
for (const [cost, lo, hi, low] of [[8, 1, 1], [20, .8, 1], [28, .6, .95], [80, .6, .6], [28, 1, 1, true], [40, .6, .95, true], [80, .6, .6, true]]) {
  const g = new Governor(); g.low = low; let t = 0, late = 0;
  while (t < 240) { const ms = Math.max(1000 / 60, 3 + (cost - 3) * g.scale ** 2), ch = g.tick(ms / 1000); t += ms / 1000; if (ch && t > 60) late++; }
  const ok = g.scale >= lo - 1e-9 && g.scale <= hi + 1e-9 && late < 12; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', `${low ? 'weak chip, ' : ''}cost ${cost} ms -> scale ${g.scale.toFixed(2)}, ${g.fps.toFixed(0)} fps, late changes ${late}`);
}
process.exit(bad ? 1 : 0);
