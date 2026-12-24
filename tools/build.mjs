// Build do MARÉ ALTA.
//   node tools/build.mjs                         → dist/ (minificado, pronto para publicar)
//   node tools/build.mjs --dev --serve --port 5173 --out dist-dev
// Empacota src/main.js em <out>/assets/game.js, copia public/ e empacota as bancadas de teste
// dev/*.entry.js em <out>/dev/*.js (copiando dev/*.html). Cada agente usa --out e --port próprios.
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const dev = flag('--dev') || flag('--watch');
const dist = path.resolve(root, opt('--out', 'dist'));
const devDir = path.join(root, 'dev');

function copyStatic() {
  fs.mkdirSync(dist, { recursive: true });
  if (fs.existsSync(path.join(root, 'public'))) fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
  if (dev && fs.existsSync(devDir)) {
    fs.mkdirSync(path.join(dist, 'dev'), { recursive: true });
    for (const f of fs.readdirSync(devDir)) if (!f.endsWith('.js')) fs.cpSync(path.join(devDir, f), path.join(dist, 'dev', f), { recursive: true });
  }
}

const common = {
  bundle: true, format: 'esm', target: ['es2020', 'safari15'],
  minify: !dev, sourcemap: dev ? 'inline' : false, legalComments: 'none',
  loader: { '.glsl': 'text', '.vert': 'text', '.frag': 'text' },
  define: { __DEV__: JSON.stringify(dev) }, logLevel: 'warning',
};
const builds = [];
if (fs.existsSync(path.join(root, 'src/main.js'))) builds.push({ ...common, entryPoints: [path.join(root, 'src/main.js')], outfile: path.join(dist, 'assets/game.js') });
if (dev && fs.existsSync(devDir)) {
  const entries = fs.readdirSync(devDir).filter((f) => f.endsWith('.entry.js')).map((f) => path.join(devDir, f));
  if (entries.length) builds.push({ ...common, entryPoints: entries, outdir: path.join(dist, 'dev'), entryNames: '[name]' });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.zip': 'application/zip', '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary' };

function serve(port) {
  http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(dist, p);
    if (!file.startsWith(dist)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(data);
    });
  }).listen(port, () => console.log(`MARÉ ALTA em http://localhost:${port}/`));
}

copyStatic();
if (flag('--watch')) {
  for (const b of builds) { const ctx = await esbuild.context(b); await ctx.watch(); }
  for (const d of ['public', 'dev']) if (fs.existsSync(path.join(root, d))) fs.watch(path.join(root, d), { recursive: true }, () => { try { copyStatic(); } catch {} });
} else {
  for (const b of builds) await esbuild.build(b);
  console.log(`build ok → ${path.relative(root, dist)}/`);
}
if (flag('--serve')) serve(Number(opt('--port', 5173)));
