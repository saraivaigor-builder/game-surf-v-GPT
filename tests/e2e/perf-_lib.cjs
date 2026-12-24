// Biblioteca comum das medições de desempenho (tests/e2e/perf-*.cjs).
//
// IMPORTANTE — o que estas medições são e o que não são:
//   - Rodam em Chromium headless com WebGL por SOFTWARE (SwiftShader), num contêiner Linux x86 compartilhado
//     com outros processos. Nenhum aparelho físico, nenhuma GPU, nenhum Safari/WebKit.
//   - Valem: tempos de CPU do fio principal (JavaScript), contagens, tamanhos, memória, lógica do governador.
//   - NÃO valem: quadros por segundo, tempo de GPU, tempo de compilação de shader em Metal, comportamento do iOS.
//
// RELÓGIO: a máquina é dividida com outras frentes (carga 15–30 em 4 núcleos). Relógio de parede
// (`performance.now()`) sai 4–6× inflado e não serve. Os tempos de CPU daqui vêm do RELÓGIO DE CPU DO FIO
// principal: `console.timeStamp()` gera um evento de rastreamento (CDP Tracing, categoria devtools.timeline)
// que carrega `tts` = tempo de CPU consumido pelo fio até ali, em µs. Tempo em que o fio ficou fora do
// processador não conta. As coletas de lixo (MinorGC/MajorGC) saem do mesmo rastro.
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
  let commit = null, sujo = null;
  try {
    const { execSync } = require('node:child_process');
    commit = execSync('git rev-parse --short HEAD', { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    // código de jogo diferente do commit? (só leitura: não altera o repositório)
    sujo = execSync('git status --porcelain -- src public tools/build.mjs', { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n').filter(Boolean).length;
  } catch { /* fora de um repositório */ }
  try {
    const b = fs.readFileSync(path.join(RAIZ, 'dist-perf', 'assets', 'game.js'));
    return { commit, arquivosForaDoCommit: sujo, bytes: b.length, sha1: require('node:crypto').createHash('sha1').update(b).digest('hex').slice(0, 10), mtime: fs.statSync(path.join(RAIZ, 'dist-perf', 'assets', 'game.js')).mtime.toISOString().replace(/\.\d+Z$/, 'Z') };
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
 * @param {{praia?:string, hora?:string, tamanho?:string, nivel?:'baixo'|'medio'|'alto'|'auto', fixo?:boolean, semente?:number, bot?:string, tocar?:boolean}} o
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
    if (o.nivel && o.nivel !== 'auto' && o.fixo !== false) {
      // nível fixo DE VERDADE para medir: no jogo, escolher um nível só põe um teto; o governador continua
      // podendo baixar resolução e nível (ver relatório, item 6). Aqui ele fica desligado.
      const gov = g.view.raw.governor;
      gov.adaptativo = false;
      if (gov.nivel !== o.nivel) gov.set(o.nivel, o.nivel);
      gov.escala = 1; g.view.raw._applyScale();
    }
    if (o.semente != null) { g._sessionSeed = o.semente >>> 0; g._waveCount = 0; }   // mesma sequência de ondas a cada chamada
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

/**
 * Roda `fn` com o rastreamento do Chromium ligado e devolve os eventos que interessam.
 * @param {import('playwright').CDPSession} cdp
 * @param {() => Promise<any>} fn
 * @param {{categorias?: string[], filtro?: (e: object) => boolean}} [o]
 */
async function comRastro(cdp, fn, o = {}) {
  const evs = [];
  const filtro = o.filtro || ((e) => e.name === 'TimeStamp' || e.name === 'MinorGC' || e.name === 'MajorGC');
  const h = (d) => { for (const e of d.value) if (filtro(e)) evs.push(e); };
  cdp.on('Tracing.dataCollected', h);
  const fim = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordUntilFull', includedCategories: o.categorias || ['devtools.timeline'], excludedCategories: ['*'] } });
  let r;
  try { r = await fn(); } finally { await cdp.send('Tracing.end'); await fim; cdp.off('Tracing.dataCollected', h); }
  return { r, evs };
}

/**
 * Eventos do rastro → marcas (`console.timeStamp`) e coletas de lixo do fio principal, em ordem.
 * Tempos em ms: `t` = relógio de CPU do fio; `w` = relógio de parede.
 */
function linhaDoTempo(evs) {
  const ts = evs.filter((e) => e.name === 'TimeStamp' && e.args && e.args.data && typeof e.tts === 'number');
  if (!ts.length) throw new Error('rastro sem marcas com relógio de fio (tts)');
  const porFio = {}; for (const e of ts) porFio[e.pid + ':' + e.tid] = (porFio[e.pid + ':' + e.tid] || 0) + 1;
  const fio = Object.entries(porFio).sort((a, b) => b[1] - a[1])[0][0];
  const doFio = (e) => e.pid + ':' + e.tid === fio;
  const marcas = ts.filter(doFio).map((e) => ({ m: e.args.data.message, t: e.tts / 1000, w: e.ts / 1000 })).sort((a, b) => a.t - b.t || a.w - b.w);
  const gcs = evs.filter((e) => (e.name === 'MinorGC' || e.name === 'MajorGC') && e.ph === 'X' && doFio(e)).map((e) => ({
    tipo: e.name, t: e.tts / 1000, td: (e.tdur || 0) / 1000, w: e.ts / 1000, d: (e.dur || 0) / 1000,
    antes: e.args && e.args.usedHeapSizeBefore, depois: e.args && e.args.usedHeapSizeAfter,
  })).sort((a, b) => a.t - b.t);
  return { marcas, gcs };
}

module.exports = { chromium, RAIZ, SAIDA, PORTA, URL, arg, flag, utc, carga, pct, resumo, f, salvar, idDoBuild, abrir, entrarNaOnda, calibrarThrottle, comRastro, linhaDoTempo };
