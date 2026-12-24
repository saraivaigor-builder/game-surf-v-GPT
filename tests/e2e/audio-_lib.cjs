'use strict';
// Apoio dos testes de áudio. Tudo roda no Chromium headless do Playwright: a medição usa
// OfflineAudioContext (determinística, mais rápida que o tempo real) e o teste de ponta a ponta usa
// um AudioContext de verdade. NÃO é Safari, NÃO é iOS e NÃO é aparelho físico; ninguém ouviu nada aqui.
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const PORT = Number(process.env.AUDIO_PORT || 5184);
const BASE = process.env.AUDIO_BENCH || `http://localhost:${PORT}/dev/audio.html`;

const reachable = () => new Promise((resolve) => {
  const req = http.get(BASE, { timeout: 1500 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('error', () => resolve(false));
  req.on('timeout', () => { req.destroy(); resolve(false); });
});

const DIST = path.join(ROOT, 'dist-audio');

/**
 * Reconstrói dist-audio. Primeiro o build completo do projeto; se ele falhar (outra área do jogo quebrada no
 * meio do trabalho), empacota só a bancada de áudio com as mesmas opções — ela depende apenas de src/audio,
 * src/sim, src/core e src/data. Devolve 'completo' ou 'so-audio'.
 */
function construir() {
  const build = spawnSync(process.execPath, ['tools/build.mjs', '--dev', '--out', 'dist-audio'], { cwd: ROOT, encoding: 'utf8' });
  if (build.status === 0) return 'completo';
  const motivo = ((build.stdout || '') + (build.stderr || '')).split('\n').find((l) => /ERROR|Error/.test(l)) || 'erro desconhecido';
  try {
    require('esbuild').buildSync({
      bundle: true, format: 'esm', target: ['es2020', 'safari15'], minify: false, sourcemap: 'inline', legalComments: 'none',
      define: { __DEV__: 'true' }, logLevel: 'silent',
      entryPoints: [path.join(ROOT, 'dev/audio.entry.js')], outfile: path.join(DIST, 'dev/audio.entry.js'),
    });
    fs.copyFileSync(path.join(ROOT, 'dev/audio.html'), path.join(DIST, 'dev/audio.html'));
  } catch (e) { throw new Error('build falhou:\n' + build.stdout + build.stderr + '\ne a bancada de áudio sozinha também:\n' + (e.message || e)); }
  console.warn(`[áudio] o build completo do projeto falhou (${motivo.trim().slice(0, 160)}); empacotei só a bancada de áudio`);
  return 'so-audio';
}

/** Servidor estático mínimo de dist-audio (usado como processo filho: `node audio-_lib.cjs --servir`). */
function servir() {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
  http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(DIST, p);
    if (!file.startsWith(DIST)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(data);
    });
  }).listen(PORT);
}

let server = null;
/** Garante a bancada no ar: reconstrói dist-audio e sobe um servidor se ninguém estiver respondendo. */
async function ensureBench() {
  if (process.env.AUDIO_BENCH) return;                       // quem chamou já cuidou disso
  construir();
  if (await reachable()) return;
  server = spawn(process.execPath, [__filename, '--servir'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await reachable()); i++) await new Promise((r) => setTimeout(r, 250));
  if (!(await reachable())) { server.kill(); server = null; throw new Error('a bancada não respondeu em ' + BASE); }
}
function stopBench() { if (server) { server.kill(); server = null; } }

/**
 * Abre a bancada. `gesto: true` liga a política de autoplay que exige ativação do usuário (o mais
 * perto do iOS que o Chromium chega): o contexto só roda depois de um toque/clique de verdade.
 */
async function openBench(o = {}) {
  const args = o.gesto ? ['--autoplay-policy=document-user-activation-required'] : ['--autoplay-policy=no-user-gesture-required'];
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext(o.context || {});
  if (o.init) await ctx.addInitScript(o.init);
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  try {
    await page.goto(BASE, { timeout: 20000 });
    await page.waitForFunction(() => window.__pronto === true, null, { timeout: 20000 });
  } catch (e) { await browser.close(); throw e; }         // sem isto um navegador órfão segura o processo do teste
  return { browser, page, erros };
}

/** Roda um roteiro de medição dentro da página (OfflineAudioContext) e devolve as estatísticas. */
function medir(page, nome, opts) {
  return page.evaluate(async ([n, o]) => { const r = await window.__lab.medir(n, o || {}); delete r.log; return r; }, [nome, opts || null]);
}

module.exports = { ROOT, BASE, ensureBench, stopBench, openBench, medir, construir };

// uso direto:  node tests/e2e/audio-_lib.cjs --construir   |   --servir
if (require.main === module) {
  if (process.argv.includes('--servir')) servir();
  else if (process.argv.includes('--construir')) console.log('build: ' + construir());
}
