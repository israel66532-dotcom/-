import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
await build({
  entryPoints: { game: 'src/main.js', style: 'src/style.css' },
  bundle: true, outdir: 'dist', format: 'iife', target: 'chrome120', minify: true, define: { VERSION: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version), HAS_FILM: String(existsSync('assets/film/opening.webm')) },
  loader: { '.woff2': 'file', '.json': 'json', '.webp': 'dataurl', '.bin': 'binary', '.hdr': 'binary' }, assetNames: 'fonts/[name]', logLevel: 'info',
});
// the videos and the music lie beside the game: they stream from files, not from data addresses
for (const [from, to] of [['assets/speakers', 'speakers'], ['assets/film', 'film'], ['assets/music', 'music']]) for (const f of existsSync(from) ? readdirSync(from) : []) if (f.endsWith('.webm')) { mkdirSync('dist/' + to, { recursive: true }); cpSync(from + '/' + f, 'dist/' + to + '/' + f); }
