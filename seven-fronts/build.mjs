import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
await build({
  entryPoints: { game: 'src/main.js', style: 'src/style.css' },
  bundle: true, outdir: 'dist', format: 'iife', target: 'chrome120', minify: true, define: { HAS_FILM: String(existsSync('assets/film/opening.webm')) },
  loader: { '.woff2': 'file', '.json': 'json', '.webp': 'dataurl', '.bin': 'binary', '.hdr': 'binary' }, assetNames: 'fonts/[name]', logLevel: 'info',
});
// the videos lie beside the game: a video element needs a file, not a data address
for (const [from, to] of [['assets/speakers', 'speakers'], ['assets/film', 'film']]) for (const f of existsSync(from) ? readdirSync(from) : []) if (f.endsWith('.webm')) { mkdirSync('dist/' + to, { recursive: true }); cpSync(from + '/' + f, 'dist/' + to + '/' + f); }
