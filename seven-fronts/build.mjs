import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
await build({
  entryPoints: { game: 'src/main.js', style: 'src/style.css' },
  bundle: true, outdir: 'dist', format: 'iife', target: 'chrome120', minify: true,
  loader: { '.woff2': 'file', '.json': 'json', '.webp': 'dataurl', '.bin': 'binary', '.hdr': 'binary' }, assetNames: 'fonts/[name]', logLevel: 'info',
});
