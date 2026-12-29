// private build of the whole game into ./game (or argv[3]); optional argv[2] = variant json applied to the 'isr' mission in memory
// (the repository files are not touched): node build-game.cjs '{"fields":[[110,150],...]}' [outdir]     ('-' or nothing = plain)
// Builds into <outdir>.tmp first and swaps on success, so a failed build (another agent mid-edit) keeps the last good game.
// SNAP=1: other agents' files come from the last commit (git archive HEAD into ./snap), only the world agent's files from the
// working tree; use it when somebody else's file is half-edited and the plain build does not run.
const R0 = '/home/user/-/seven-fronts', es = require(R0 + '/node_modules/esbuild'), fs = require('fs'), path = require('path');
let R = R0;
if (process.env.SNAP) {
  const S = path.join(__dirname, 'snap'), cp = require('child_process');
  fs.rmSync(S, { recursive: true, force: true }); fs.mkdirSync(S, { recursive: true });
  cp.execSync(`git -C ${R0} archive HEAD src assets public | tar -x -C ${S}`, { stdio: 'inherit', maxBuffer: 1 << 30 });
  for (const f of ['world.js', 'world-terrain.js', 'world-props.js', 'world-noise.js', 'world-features.js', 'world-geo.js']) fs.copyFileSync(`${R0}/src/${f}`, `${S}/src/${f}`);
  fs.symlinkSync(R0 + '/node_modules', S + '/node_modules'); R = S;
}
const { applyVariant } = require('./variant-inject.cjs');
const ch = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null, O = path.resolve(process.argv[3] || path.join(__dirname, 'game')), TMP = O + '.tmp';
fs.rmSync(TMP, { recursive: true, force: true }); fs.cpSync(R + '/public', TMP, { recursive: true });
const plugin = { name: 'variant', setup(b) { if (!ch) return; b.onLoad({ filter: /src\/data\.js$/ }, (a) => ({ loader: 'js', contents: fs.readFileSync(a.path, 'utf8') + `\n;(${applyVariant.toString()})(MISSIONS.find((q) => q.id === 'isr'), ${ch});\n` })); } };
es.build({ entryPoints: { game: R + '/src/main.js', style: R + '/src/style.css' }, bundle: true, outdir: TMP, format: 'iife', plugins: [plugin],
  loader: { '.woff2': 'file', '.json': 'json', '.webp': 'dataurl', '.bin': 'binary', '.hdr': 'binary', '.jpg': 'dataurl', '.png': 'dataurl', '.glb': 'binary' }, logLevel: 'warning' })
  .then(() => { fs.rmSync(O, { recursive: true, force: true }); fs.renameSync(TMP, O); console.log('built', (fs.statSync(O + '/game.js').size / 1e6).toFixed(1) + 'MB', ch ? 'with variant' : 'plain', '->', O); })
  .catch((e) => { console.error(String(e.message).slice(0, 1500)); fs.rmSync(TMP, { recursive: true, force: true }); process.exit(1); });
