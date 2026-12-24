// Biblioteca comum das medições de desempenho (tests/e2e/perf-*.cjs).
//
// IMPORTANTE — o que estas medições são e o que não são:
//   - Rodam em Chromium headless com WebGL por SOFTWARE (SwiftShader), num contêiner Linux x86 compartilhado
//     com outros processos. Nenhum aparelho físico, nenhuma GPU, nenhum Safari/WebKit.
//   - Valem: tempos de CPU do fio principal (JavaScript), contagens, tamanhos, memória, lógica do governador.
//   - NÃO valem: quadros por segundo, tempo de GPU, tempo de compilação de shader em Metal, comportamento do iOS.
//
// Pré-requisito: build de produção servido na porta 5193:
//   node tools/build.mjs --out dist-perf && node tools/build.mjs --out dist-perf --serve --port 5193
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const RAIZ = path.resolve(__dirname, '..', '..');
const SAIDA = path.join(RAIZ, 'tools', 'perf', 'out');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n) => process.argv.includes(`--${n}`);
const PORTA = +arg('porta', 5193);
const URL = `http://localhost:${PORTA}/`;

const utc = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const carga = () => os.loadavg().map((x) => +x.toFixed(2));

/** Percentil por interpolação linear (p em 0..1) de um array de números. */
function pct(arr, p) {
  if (!arr.length) return NaN;
  const a = Float64Array.from(arr).sort();
  const i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return a[lo] + (a[hi] - a[lo]) * (i - lo);
}
const resumo = (arr) => ({ n: arr.length, med: pct(arr, 0.5), p95: pct(arr, 0.95), p99: pct(arr, 0.99), max: arr.length ? Math.max(...arr) : NaN, media: arr.reduce((s, x) => s + x, 0) / (arr.length || 1) });
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '–');

function salvar(nome, dados) {
  fs.mkdirSync(SAIDA, { recursive: true });
  const file = path.join(SAIDA, nome);
  fs.writeFileSync(file, JSON.stringify(dados, null, 1));
  return file;
}

/** Hash curto do pacote medido, para o relatório dizer exatamente que build foi medido. */
function idDoBuild() {
  try {
    const b = fs.readFileSync(path.join(RAIZ, 'dist-perf', 'assets', 'game.js'));
    return { bytes: b.length, sha1: require('node:crypto').createHash('sha1').update(b).digest('hex').slice(0, 10), mtime: fs.statSync(path.join(RAIZ, 'dist-perf', 'assets', 'game.js')).mtime.toISOString().replace(/\.\d+Z$/, 'Z') };
  } catch { return null; }
}

/**
 * Abre a página do jogo.
 * @param {object} [o]
 * @param {{width:number,height:number}} [o.viewport]
 * @param {number} [o.dpr] deviceScaleFactor (1 nas medições de CPU; 3 só para conferir resolução interna)
 * @param {boolean} [o.isolado] acrescenta COOP/COEP ao documento: `performance.now()` passa de 100 µs para 5 µs
 *        e `performance.memory` deixa de ser arredondado. Não muda o código do jogo.
 * @param {string} [o.pacote] caminho de um game.js alternativo (por exemplo o pacote legível de tools/perf) servido
 *        no lugar do de dist-perf. Só para atribuir alocação a nomes de função.
 * @param {string[]} [o.init] scripts injetados antes do jogo (contadores de WebGL, de temporizadores etc.)
 */
async function abrir(o = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: o.viewport || { width: 844, height: 390 }, deviceScaleFactor: o.dpr || 1, hasTouch: true, isMobile: true,
  });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  if (o.isolado !== false) {
    await page.route((u) => u.pathname === '/' || u.pathname.endsWith('/index.html'), async (route) => {
      const r = await route.fetch();
      await route.fulfill({ response: r, headers: { ...r.headers(), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } });
    });
  }
  if (o.pacote) {
    const corpo = fs.readFileSync(o.pacote);
    await page.route('**/assets/game.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: corpo }));
  }
  for (const s of o.init || []) await page.addInitScript(s);
  const cdp = await ctx.newCDPSession(page);
  if (o.antesDeIr) await o.antesDeIr({ page, cdp, ctx });
  await page.goto(o.url || URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  if (o.esperar !== false) {
    await page.waitForFunction(() => window.__game && window.__game.state === 'abertura', null, { timeout: 120000 });
    if (o.modelo !== false) await page.waitForFunction(() => !!window.__game.surferRig, null, { timeout: 120000 });
  }
  const toque = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p[0]), y: Math.round(p[1]), id: p[2] ?? i + 1 })) });
  return { browser, ctx, page, cdp, erros, toque };
}

/**
 * Entra numa onda com um robô da simulação no lugar do toque. Para o laço do jogo (rAF): quem avança é o teste.
 * @param {import('playwright').Page} page
 * @param {{praia?:string, hora?:string, tamanho?:string, nivel?:'baixo'|'medio'|'alto'|'auto', bot?:string, tocar?:boolean}} o
 */
async function entrarNaOnda(page, o = {}) {
  if (o.tocar !== false) {
    // toque de verdade no botão da abertura: destrava o áudio (AudioContext) como num aparelho
    const st = await page.evaluate(() => window.__game.state);
    if (st === 'abertura') { await page.tap('[data-k="abrir"]').catch(() => {}); await page.waitForTimeout(150); }
  }
  return page.evaluate((o) => {
    const g = window.__game;
    if (g.state === 'abertura') g.action('abrir');
    g.profile.seen.coach = true;                       // sem a dica da primeira onda por cima
    if (g.state === 'surf' || g.state === 'resultado' || g.state === 'replay' || g.state === 'pausa') g.action('trocar-praia');
    if (o.praia) g.action('praia', { id: o.praia });
    if (o.tamanho) g.action('condicao', { key: 'size', value: o.tamanho });
    if (o.hora) g.action('condicao', { key: 'hour', value: o.hora });
    if (o.nivel) g.view.raw.setOptions({ quality: o.nivel });
    g.action('surfar');
    const fn = g.bots(o.bot || 'variado');
    g.autopilot = (st, ride) => fn(st, ride);
    g.loop.stop();
    return { state: g.state, praia: g.run.meta.beachId, lado: g.run.meta.side, cond: g.run.meta.cond, H0: g.run.ride.wave.H0, dur: g.run.ride.wave.duration, nivel: g.view.raw.governor.nivel };
  }, o);
}

/** Confere que o regulador de CPU do DevTools está mesmo agindo: mesmo laço, tempo de parede em cada taxa. */
async function calibrarThrottle(page, cdp, taxas = [1, 4, 6]) {
  const out = {};
  for (const r of taxas) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: r });
    await page.waitForTimeout(100);
    out[r] = await page.evaluate(() => {
      const a = [];
      for (let k = 0; k < 7; k++) { const t = performance.now(); let s = 0; for (let i = 0; i < 6e6; i++) s += Math.sqrt(i); a.push(performance.now() - t); if (s < 0) throw 0; }
      a.sort((x, y) => x - y); return a[3];
    });
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return out;
}

module.exports = { chromium, RAIZ, SAIDA, PORTA, URL, arg, flag, utc, carga, pct, resumo, f, salvar, idDoBuild, abrir, entrarNaOnda, calibrarThrottle };
