// Carga: tamanho do pacote, tempo até a abertura interativa e até o primeiro quadro 3D, o que bloqueia.
//   node tests/e2e/perf-carga.cjs [--so tamanhos|rede|cpu|transicoes|precarga] [--remendo tools/perf/remendos/x.mjs] [--saida carga.json]
//   --remendo (só com --so transicoes): mede as transições num pacote minificado com uma correção de RASCUNHO
//   aplicada em memória (src/ não é tocado), para provar o ganho de uma mudança proposta no relatório.
//
// Mede o conteúdo de dist-perf/ (gere antes: node tools/build.mjs --out dist-perf).
// Sobe um servidor próprio numa porta livre, só durante o teste, porque o servidor de tools/build.mjs não
// comprime nada e a hospedagem de verdade comprime: aqui dá para servir "sem compressão", "gzip" e "brotli".
//
//  1. TAMANHOS: cada arquivo cru, gzip -9 e brotli 11.
//  2. REDE: carga a frio com Network.emulateNetworkConditions no perfil "4G lento" do DevTools
//     (≈ 1,44 Mbit/s de descida, 0,675 Mbit/s de subida, 562 ms de latência por requisição), com e sem
//     compressão. Tempos de PAREDE, dominados pela rede emulada: marca visível, abertura interativa
//     (`__game.state === 'abertura'`), primeira chamada de desenho 3D, modelos do surfista prontos.
//     A parte de CPU desses tempos é desta máquina (e o desenho é por software): em rede lenta ela é
//     pequena perto do download; a tabela mostra as duas coisas separadas.
//  3. CPU DA PARTIDA: tempo de CPU do fio principal (relógio de fio, ver perf-_lib.cjs) do início da navegação
//     até cada marca, sem limite de rede; quem gasta (perfil de CPU por amostragem com o pacote legível);
//     quantos programas de shader são compilados e QUANDO (na partida, ao entrar na primeira onda, no meio dela).
//     O TEMPO de compilação de shader não é medido: aqui é ANGLE/SwiftShader, no iPhone é Metal.
//  4. TRANSIÇÕES: custo de CPU (fio principal) de tocar em "Surfar", de terminar a onda, de "outra onda", de
//     trocar de praia, de trocar de nível de qualidade e do primeiro toque (que monta o áudio).
const http = require('node:http');
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const L = require('./perf-_lib.cjs');

const DIST = path.join(L.RAIZ, 'dist-perf');
const SO = L.arg('so', null);
const REMENDO = L.arg('remendo', null);
const PACOTE_REMENDO = REMENDO ? path.join(L.SAIDA, 'min-remendo-carga', 'game.js') : null;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };
const COMPRIME = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest', '.bin', '.txt']);
// perfil "Slow 4G" do Chrome DevTools, já com os fatores de ajuste que o DevTools aplica
const QUATRO_G_LENTO = { offline: false, downloadThroughput: 1.6 * 1024 * 1024 / 8 * 0.9, uploadThroughput: 750 * 1024 / 8 * 0.9, latency: 150 * 3.75 };

function listar(dir, base = '') {
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f), rel = base ? base + '/' + f : f;
    if (fs.statSync(p).isDirectory()) out.push(...listar(p, rel)); else out.push(rel);
  }
  return out;
}

function tamanhos() {
  const linhas = [];
  for (const rel of listar(DIST)) {
    const buf = fs.readFileSync(path.join(DIST, rel));
    linhas.push({ arquivo: rel, cru: buf.length, gzip: zlib.gzipSync(buf, { level: 9 }).length, brotli: zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }).length });
  }
  return linhas.sort((a, b) => b.cru - a.cru);
}

/** Servidor estático de dist-perf com compressão escolhida por requisição (?z= no caminho não; cabeçalho x-modo do teste). */
function servidor(modo, extra = {}, html = null) {
  const cache = new Map();
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const file = extra[p] || path.join(DIST, p);
    if (!extra[p] && !file.startsWith(DIST)) { res.writeHead(403); return res.end(); }
    let buf; try { buf = fs.readFileSync(file); } catch { res.writeHead(404); return res.end('404'); }
    const variante = html && p === '/index.html';
    if (variante) buf = Buffer.from(html(buf.toString('utf8')), 'utf8');       // rascunho servido de memória: public/ e dist-perf não mudam
    const ext = path.extname(file), h = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-store', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' };
    if (modo !== 'cru' && COMPRIME.has(ext) && /\bbr\b|gzip/.test(req.headers['accept-encoding'] || '')) {
      const k = modo + file + (variante ? '#variante' : '');
      if (!cache.has(k)) cache.set(k, modo === 'brotli' ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }) : zlib.gzipSync(buf, { level: 9 }));
      buf = cache.get(k); h['content-encoding'] = modo === 'brotli' ? 'br' : 'gzip';
    }
    h['content-length'] = buf.length;
    res.writeHead(200, h); res.end(buf);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ srv, url: `http://localhost:${srv.address().port}/`, aquecer: () => { for (const rel of listar(DIST)) if (COMPRIME.has(path.extname(rel)) && modo !== 'cru') { const f = path.join(DIST, rel), b = fs.readFileSync(f); cache.set(modo + f, modo === 'brotli' ? zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }) : zlib.gzipSync(b, { level: 9 })); } } })));
}

/** Injetado antes de tudo: marcas de tempo e contagem de compilação de shader. */
const MARCAS = `(() => {
  const T = window.__t = { m: {}, progs: [], shaders: 0, desenhos: 0, fase: 'partida' };
  const marca = (k) => { if (!(k in T.m)) { T.m[k] = performance.now(); console.timeStamp('T:' + k); } };
  T.marca = marca;
  const P = WebGL2RenderingContext.prototype;
  const de = P.drawElements, da = P.drawArrays, dei = P.drawElementsInstanced, lp = P.linkProgram, cs = P.compileShader;
  P.drawElements = function () { marca('desenho'); T.desenhos++; if (!T.vazio) return de.apply(this, arguments); };
  P.drawArrays = function () { marca('desenho'); T.desenhos++; if (!T.vazio) return da.apply(this, arguments); };
  P.drawElementsInstanced = function () { marca('desenho'); T.desenhos++; if (!T.vazio) return dei.apply(this, arguments); };
  P.linkProgram = function () { T.progs.push({ t: performance.now(), fase: T.fase, quadro: T.quadro || 0 }); console.timeStamp('P'); return lp.apply(this, arguments); };
  P.compileShader = function () { T.shaders++; return cs.apply(this, arguments); };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') { T.m.fcp = e.startTime; } }).observe({ type: 'paint', buffered: true });
  const iv = setInterval(() => {
    if (document.querySelector('#boot svg')) marca('marcaNoDom');
    const g = window.__game; if (!g) return;
    marca('jogo'); if (g.state === 'abertura') marca('abertura'); if (g.surferRig) { marca('modelo'); clearInterval(iv); }
  }, 4);
})();`;

async function umaCarga(modo, rede, { rastro = false, legivel = null, perfil = false, html = null } = {}) {
  const extra = legivel ? { '/assets/game.js': legivel } : {};
  const s = await servidor(modo, extra, html); s.aquecer();
  const reqs = [];
  let evs = null, cpuProf = null;
  const { browser, page, cdp, erros } = await L.abrir({
    url: s.url, isolado: false, esperar: false, init: [MARCAS],
    antesDeIr: async ({ page, cdp }) => {
      await cdp.send('Network.enable');
      if (rede) await cdp.send('Network.emulateNetworkConditions', rede);
      const t0 = Date.now();
      page.on('requestfinished', async (r) => { const tm = r.timing(); reqs.push({ url: r.url().replace(s.url, ''), tipo: r.resourceType(), fim: Date.now() - t0, resp: tm.responseEnd, ini: tm.startTime ? tm.startTime : 0 }); });
      if (perfil) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
      if (rastro) {
        evs = [];
        cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) if (e.name === 'TimeStamp' || e.name === 'navigationStart' || e.name === 'EvaluateScript' || e.name === 'v8.compile' || e.name === 'v8.compileModule' || e.name === 'V8.CompileModule' || e.name === 'CompileScript' || e.name === 'cache-miss' || e.name === 'ParseHTML' || e.name === 'MinorGC' || e.name === 'MajorGC' || e.name === 'v8.evaluateModule' || e.name === 'RunTask') evs.push(e); });
        await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordUntilFull', includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'v8'], excludedCategories: ['*'] } });
      }
    },
  });
  const r = { modo, rede: rede ? '4G lento' : 'sem limite', utc: L.utc(), erros };
  try {
    await page.waitForFunction(() => window.__t && window.__t.m.modelo && window.__t.m.desenho, null, { timeout: 180000, polling: 50 });
    await page.waitForTimeout(300);
    const t = await page.evaluate(() => {
      const T = window.__t, nav = performance.getEntriesByType('navigation')[0];
      const rec = performance.getEntriesByType('resource').map((e) => ({ nome: e.name.replace(location.href, ''), ini: Math.round(e.startTime), fim: Math.round(e.responseEnd), transferido: e.transferSize, corpo: e.encodedBodySize, cru: e.decodedBodySize, iniciador: e.initiatorType, bloqueia: e.renderBlockingStatus }));
      return { m: T.m, progs: T.progs.length, progsT: T.progs.map((p) => Math.round(p.t)), shaders: T.shaders, nav: { resp: nav.responseEnd, dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd }, rec, estado: window.__game.state, nivel: window.__game.view.raw.governor.nivel };
    });
    Object.assign(r, t);
    if (rastro) {
      const fim = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok));
      await cdp.send('Tracing.end'); await fim;
      r.evs = evs;
    }
    if (perfil) cpuProf = (await cdp.send('Profiler.stop')).profile;
    r.cpuProf = cpuProf;
  } finally { await browser.close(); s.srv.close(); }
  r.reqs = reqs;
  return r;
}

/** Tempo de CPU do fio principal desde o início da navegação até cada marca (relógio de fio: `tts` das marcas). */
function cpuDaPartida(evs) {
  const ts = evs.filter((e) => e.name === 'TimeStamp' && e.args && e.args.data && /^T:/.test(e.args.data.message) && typeof e.tts === 'number');
  if (!ts.length) return null;
  const fio = ts[0].pid + ':' + ts[0].tid, doFio = (e) => e.pid + ':' + e.tid === fio;
  const primeira = Math.min(...ts.map((e) => e.ts));
  // zero: o navigationStart deste documento, no mesmo fio (o processo da página é novo: quase nada rodou antes)
  const navs = evs.filter((e) => e.name === 'navigationStart' && doFio(e) && typeof e.tts === 'number' && e.ts <= primeira).sort((x, y) => x.ts - y.ts);
  const zero = navs.length ? navs[navs.length - 1] : evs.filter((e) => doFio(e) && typeof e.tts === 'number' && e.ts <= primeira).sort((x, y) => x.ts - y.ts)[0];
  const marcas = {}; for (const e of ts.filter(doFio)) marcas[e.args.data.message.slice(2)] = { cpu: (e.tts - zero.tts) / 1000, parede: (e.ts - zero.ts) / 1000 };
  const soma = (nome) => evs.filter((e) => e.name === nome && doFio(e) && e.ph === 'X').reduce((s, e) => s + (e.tdur || 0), 0) / 1000;
  const fim = Math.max(...ts.map((e) => e.ts));
  const tarefas = evs.filter((e) => e.name === 'RunTask' && doFio(e) && e.ph === 'X' && e.ts >= zero.ts && e.ts <= fim).map((e) => (e.tdur || 0) / 1000).sort((x, y) => y - x);
  const progs = evs.filter((e) => e.name === 'TimeStamp' && doFio(e) && e.args.data.message === 'P');
  const ate = (k) => (marcas[k] ? progs.filter((e) => e.tts <= zero.tts + marcas[k].cpu * 1000).length : null);
  return { zero: zero.name, marcas, avaliarModulo: soma('v8.evaluateModule') || soma('EvaluateScript'), compilar: soma('v8.compileModule') + soma('v8.compile'), maioresTarefas: tarefas.slice(0, 3), tarefasAcimaDe50ms: tarefas.filter((x) => x > 50).length,
    progs: progs.length, progsAteAbertura: ate('abertura'), progsAteDesenho: ate('desenho'), gc: soma('MinorGC') + soma('MajorGC') };
}

/** Perfil de CPU por amostragem → quem gasta (tempo próprio e total), com arquivo de origem. */
function quemGasta(prof, pacote) {
  const linhas = fs.readFileSync(pacote, 'utf8').split('\n');
  const marcos = []; linhas.forEach((l, k) => { const mm = /^\/\/ (src\/\S+|node_modules\/\S+)/.exec(l); if (mm) marcos.push([k, mm[1]]); });
  const arq = (ln) => { let r = '?'; for (const [k, a] of marcos) { if (k <= ln) r = a; else break; } return r.replace(/^node_modules\/three\/.*/, 'three.js'); };
  const nos = new Map(prof.nodes.map((n) => [n.id, n]));
  const dt = prof.timeDeltas, proprio = new Map();
  prof.samples.forEach((id, i) => proprio.set(id, (proprio.get(id) || 0) + (dt[i] || 0)));
  const pai = new Map(); for (const n of prof.nodes) for (const c of n.children || []) pai.set(c, n.id);
  const nome = (n) => { const cf = n.callFrame; return cf.url && /game\.js/.test(cf.url) ? `${cf.functionName || '(anônima)'} — ${arq(cf.lineNumber)}` : `${cf.functionName || '(nativo)'} — (navegador)`; };
  const porFn = new Map(), porArq = new Map(); let total = 0, ocioso = 0;
  for (const [id, us] of proprio) {
    const n = nos.get(id), fn = n.callFrame.functionName;
    if (fn === '(idle)' || fn === '(program)') { ocioso += us; continue; }
    total += us;
    porFn.set(nome(n), (porFn.get(nome(n)) || 0) + us);
    // dono: módulo do jogo (src/...) mais próximo subindo a pilha
    let x = n, dono = null; const visto = new Set();
    while (x) { const cf = x.callFrame; if (cf.url && /game\.js/.test(cf.url)) { const a = arq(cf.lineNumber); if (/^src\//.test(a)) { dono = a + ' · ' + (cf.functionName || '(anônima)'); break; } } const p = pai.get(x.id); x = p != null ? nos.get(p) : null; }
    // total por módulo/função do jogo (cada função conta uma vez por amostra)
    let y = n; while (y) { const cf = y.callFrame; if (cf.url && /game\.js/.test(cf.url)) { const k = `${cf.functionName || '(anônima)'} — ${arq(cf.lineNumber)}`; if (!visto.has(k)) { visto.add(k); porArq.set(k, (porArq.get(k) || 0) + us); } } const p = pai.get(y.id); y = p != null ? nos.get(p) : null; }
  }
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => ({ quem: k, ms: +(us / 1000).toFixed(1), pct: +(100 * us / total).toFixed(1) }));
  return { totalMs: total / 1000, proprio: top(porFn, 14), inclusivo: top(porArq, 40) };
}

async function transicoes(out) {
  console.log('\n# 4. Transições — ms de CPU do fio principal (JavaScript; sem o tempo de GPU e sem o tempo de compilar shader no driver)');
  if (REMENDO) console.log('  ' + execFileSync('node', [path.join(L.RAIZ, 'tools', 'perf', 'pacote-legivel.mjs'), '--min', '--remendo', REMENDO, '--out', PACOTE_REMENDO]).toString().trim());
  const { browser, page, cdp, erros } = await L.abrir({ init: [MARCAS], ...(REMENDO ? { pacote: PACOTE_REMENDO } : {}) });
  const res = {}, quem = {};
  const por = (nome, x) => (res[nome] = res[nome] || []).push(x);
  const CAT = ['devtools.timeline', 'disabled-by-default-devtools.timeline'];
  const FIL = (e) => e.name === 'TimeStamp' || e.name === 'RunTask' || e.name === 'MinorGC' || e.name === 'MajorGC';
  try {
    await page.evaluate(() => {
      const g = window.__game, T = window.__t;
      T.vazio = true; g.profile.seen.coach = true;
      // marcas dentro do fim da onda
      const embrulha = (obj, k, m) => { const o = obj[k]; obj[k] = function () { console.timeStamp(m + '<'); try { return o.apply(this, arguments); } finally { console.timeStamp(m + '>'); } }; };
      embrulha(g, '_finishWave', 'FW'); embrulha(g, '_backgroundReplay', 'BR'); embrulha(g.profile, 'save', 'SV'); embrulha(g.ui, 'show', 'UI');
      // quem usa os programas novos: objetos da cena cujo material ganhou um programa com id que não existia
      T.vistos = new Set();
      T.novos = () => {
        const r = g.view.raw.renderer, nomes = [];
        g.view.raw.scene.traverse((o) => {
          const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (const m of ms) { const p = r.properties.get(m).currentProgram; if (p && !T.vistos.has(p.id)) nomes.push((o.name || o.type) + (o.parent && o.parent.name ? ' <' + o.parent.name + '>' : '') + ' [' + (m.name || m.type) + ']'); }
        });
        for (const p of r.info.programs) T.vistos.add(p.id);
        return nomes;
      };
    });
    const medir = async (nome, fn, arg, extra = {}) => {
      const { evs } = await L.comRastro(cdp, async () => { await page.evaluate(([f, a]) => { console.timeStamp('A<'); (0, eval)('(' + f + ')')(a); console.timeStamp('A>'); }, [fn.toString(), arg]); }, { categorias: CAT, filtro: FIL });
      const { marcas, gcs } = L.linhaDoTempo(evs);
      const a = marcas.find((m) => m.m === 'A<'), b = marcas.find((m) => m.m === 'A>');
      const dentro = (k) => { const x = marcas.find((m) => m.m === k + '<' && m.t >= a.t), y = marcas.find((m) => m.m === k + '>' && x && m.t >= x.t); return x && y ? +(y.t - x.t).toFixed(2) : null; };
      const r = { ms: +(b.t - a.t).toFixed(2), progs: marcas.filter((m) => m.m === 'P' && m.t >= a.t && m.t <= b.t).length, gcMs: +gcs.filter((g) => g.t >= a.t && g.t <= b.t).reduce((s, g) => s + g.td, 0).toFixed(2), ...extra };
      if (nome) por(nome, r);
      return { r, dentro };
    };
    // ── primeiro toque: destrava e monta o áudio ──
    {
      const { evs } = await L.comRastro(cdp, async () => {
        await page.evaluate(() => { const a = window.__game.audio, o = a.unlock.bind(a); a.unlock = function () { console.timeStamp('U<'); try { return o.apply(this, arguments); } finally { console.timeStamp('U>'); } }; });
        await page.tap('[data-k="abrir"]'); await page.waitForTimeout(1200);
      }, { categorias: CAT, filtro: FIL });
      const marc = evs.filter((e) => e.name === 'TimeStamp' && typeof e.tts === 'number');
      const us = marc.filter((e) => e.args.data.message === 'U<'), ue = marc.filter((e) => e.args.data.message === 'U>');
      const fio = marc.length ? marc[0].pid + ':' + marc[0].tid : null;
      const tarefas = evs.filter((e) => e.name === 'RunTask' && e.ph === 'X' && e.pid + ':' + e.tid === fio).map((e) => (e.tdur || 0) / 1000).sort((x, y) => y - x);
      if (us.length && ue.length) por('primeiro toque: audio.unlock() (cria o AudioContext e o grafo)', { ms: +(Math.max(...us.map((u, i) => (ue[i] ? ue[i].tts - u.tts : 0))) / 1000).toFixed(2), progs: 0, chamadas: us.length });
      por('primeiro toque: maior tarefa do fio principal no 1º segundo (toque + troca de tela + áudio)', { ms: +(tarefas[0] || 0).toFixed(2), progs: 0, segunda: +(tarefas[1] || 0).toFixed(2), soma: +tarefas.reduce((s, x) => s + x, 0).toFixed(1) });
    }
    await page.evaluate(() => { window.__game.loop.stop(); window.__t.novos(); });
    const sairEEscolher = ([praia, nivel]) => {
      const g = window.__game;
      if (g.state === 'resultado' || g.state === 'surf') g.action('trocar-praia');
      g.view.raw.setOptions({ quality: nivel }); g.view.raw.governor.adaptativo = false;
      g.action('praia', { id: praia }); g.action('condicao', { key: 'size', value: 'medio' });
      g._sessionSeed = 20261224; g._waveCount = 0; g.loop.stop();
    };
    const surfar = () => { const g = window.__game; g.action('surfar'); g.loop.stop(); const fn = g.bots('variado'); g.autopilot = (st, ride) => fn(st, ride); window.__t.fase = 'onda'; window.__t.quadro = 0; };
    const umQuadro = () => { window.__game.manualFrame(1 / 60); };
    const ateOFim = () => { const g = window.__game; let n = 0; while (g.state === 'surf' && n++ < 20000) g.advance(1); };
    const novos = async (nome) => { const n = await page.evaluate(() => window.__t.novos()); (quem[nome] = quem[nome] || []).push(n); };
    let k = 0;
    for (const [praia, nivel] of [['arpoador', 'medio'], ['cacimba', 'medio'], ['itauna', 'alto'], ['arpoador', 'alto'], ['boldro', 'baixo'], ['maresias', 'medio'], ['arpoador', 'medio']]) {
      await medir(k === 0 ? 'abrir a seleção e escolher a praia (1ª vez)' : 'trocar de praia (sair do resultado + escolher outra)', sairEEscolher, [praia, nivel], { praia, nivel });
      await medir(null, umQuadro); await novos('ao escolher a praia');
      await medir(k === 0 ? 'tocar em Surfar (1ª onda da sessão)' : 'tocar em Surfar (ondas seguintes)', surfar, null, { praia, nivel });
      await medir(k === 0 ? '1º quadro da 1ª onda (simulação + cena + lado JS do render)' : '1º quadro das ondas seguintes', umQuadro, null, { praia, nivel });
      await novos('no 1º quadro da onda');
      // 600 quadros de onda: aparecem programas novos no meio? (partículas, rastro, espuma de contato…)
      const meio = await page.evaluate(() => { const g = window.__game, T = window.__t; const n0 = T.progs.length; const em = []; for (let i = 2; i <= 600 && g.state === 'surf'; i++) { T.quadro = i; const a = T.progs.length; g.manualFrame(1 / 60); if (T.progs.length > a) em.push([i, T.progs.length - a]); } return { novos: T.progs.length - n0, em }; });
      por('programas de shader compilados NO MEIO da onda (quadros 2..600)', { ms: null, progs: meio.novos, em: meio.em, praia, nivel });
      if (meio.novos) await novos('no meio da onda');
      if (k % 2 === 0) {
        // troca de nível de qualidade no meio da onda (o que o governador faz sozinho)
        const alvo = nivel === 'alto' ? 'medio' : nivel === 'medio' ? 'alto' : 'medio';
        await medir('troca de nível no meio da onda: governor.set() (malha, partículas, cenário)', (a) => { window.__game.view.raw.governor.set(a, 'alto'); }, alvo, { de: nivel, para: alvo });
        await medir('1º quadro depois da troca de nível', umQuadro, null, { de: nivel, para: alvo });
        await novos('depois da troca de nível');
      }
      // fim da onda: tudo o que acontece no passo que fecha a onda
      const { r, dentro } = await medir(null, ateOFim);
      const st = await page.evaluate(() => ({ s: window.__game.state, pulo: window.__game.run && window.__game.run.focus }));
      por('fim da onda: _finishWave() inteiro', { ms: dentro('FW'), progs: r.progs, praia, nivel, estado: st.s });
      por('  · gravar o perfil (localStorage, síncrono)', { ms: dentro('SV'), progs: 0 });
      por('  · montar a tela de resultado (DOM)', { ms: dentro('UI'), progs: 0 });
      por('  · replay de fundo: reexecutar a onda sem desenhar até o melhor momento', { ms: dentro('BR'), progs: 0, passos: st.pulo });
      await medir('1º quadro da tela de resultado (replay de fundo)', umQuadro, null, { praia, nivel });
      await novos('no 1º quadro do resultado');
      if (k % 2 === 1) {
        await medir('tocar em "outra onda"', () => { const g = window.__game; g.action('outra-onda'); g.loop.stop(); const fn = g.bots('variado'); g.autopilot = (st2, ride) => fn(st2, ride); });
        await medir('1º quadro depois de "outra onda"', umQuadro);
        await novos('no 1º quadro de "outra onda"');
        await page.evaluate(([f]) => (0, eval)('(' + f + ')')(), [ateOFim.toString()]);
        await medir(null, umQuadro); await novos('no 1º quadro do resultado');
      }
      k++;
    }
    out.transicoes = res; out.programasNovos = quem; out.errosTransicoes = erros;
    console.log('transição                                                                        |  n | mediana |   máx | programas compilados nela');
    for (const [nome, xs] of Object.entries(res)) {
      const ms = xs.map((x) => x.ms).filter((x) => x != null);
      const pr = xs.map((x) => x.progs);
      console.log(`${nome.slice(0, 80).padEnd(80)} | ${String(xs.length).padStart(2)} | ${ms.length ? L.f(L.pct(ms, 0.5), 1).padStart(7) : '      –'} | ${ms.length ? L.f(Math.max(...ms), 1).padStart(5) : '    –'} | ${Math.min(...pr)}–${Math.max(...pr)}${xs[0].em ? '  em que quadros: ' + JSON.stringify(xs.map((x) => x.em)) : ''}${xs[0].passos != null ? '  passos reexecutados: ' + xs.map((x) => x.passos).join(', ') : ''}`);
    }
    console.log('\nQuem usa os programas compilados em cada momento (objeto <pai> [material]; cada linha é uma passagem pelo momento):');
    for (const [nome, listas] of Object.entries(quem)) {
      const vistos = new Map(); for (const l of listas) { const k2 = l.length + ': ' + [...new Set(l)].join(' · '); vistos.set(k2, (vistos.get(k2) || 0) + 1); }
      console.log(`  ${nome}`);
      for (const [k2, n] of [...vistos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)) console.log(`     ${n}× → ${k2.slice(0, 600)}`);
    }
    if (erros.length) console.log('erros de página:', erros);
  } finally { await browser.close(); }
}

(async () => {
  const build = L.idDoBuild();
  console.log(`# perf-carga  ${L.utc()}  commit ${build && build.commit}${build && build.arquivosForaDoCommit ? ' +' + build.arquivosForaDoCommit : ''}  pacote ${build && build.sha1} (${build && build.bytes} B)`);
  const nomeSaida = L.arg('saida', REMENDO ? 'carga-remendo.json' : 'carga.json');
  let out = { build, geradoEm: L.utc() };
  try { if (SO) out = { ...JSON.parse(fs.readFileSync(path.join(L.SAIDA, nomeSaida), 'utf8')), build, geradoEm: L.utc() }; } catch { /* primeira vez */ }

  if (!SO || SO === 'tamanhos') {
    const t = tamanhos(); out.tamanhos = t;
    console.log('\n# 1. Tamanhos (bytes)');
    console.log('arquivo                                              |     cru |    gzip |  brotli');
    for (const x of t) console.log(`${x.arquivo.padEnd(52)} | ${String(x.cru).padStart(7)} | ${String(x.gzip).padStart(7)} | ${String(x.brotli).padStart(7)}`);
    const grupo = (nome, f) => { const xs = t.filter(f); const s = (k) => xs.reduce((a, x) => a + x[k], 0); out['grupo:' + nome] = { cru: s('cru'), gzip: s('gzip'), brotli: s('brotli') }; console.log(`${('= ' + nome).padEnd(52)} | ${String(s('cru')).padStart(7)} | ${String(s('gzip')).padStart(7)} | ${String(s('brotli')).padStart(7)}`); };
    grupo('TUDO', () => true);
    grupo('caminho crítico: html + css + game.js', (x) => /index\.html$|\.css$|game\.js$/.test(x.arquivo));
    grupo('fontes pré-carregadas (3 × woff2, já comprimidas)', (x) => /\.woff2$/.test(x.arquivo));
    grupo('modelos do surfista (2 × .bin)', (x) => /\.bin$/.test(x.arquivo));
  }

  if (!SO || SO === 'rede') {
    console.log('\n# 2. Carga a frio — tempos de PAREDE em ms desde o início da navegação');
    console.log('rede        | compressão | HTML | marca visível (FCP) | game.js chegou | abertura interativa | 1ª chamada de desenho 3D | modelos prontos | bytes na rede | requisições');
    out.rede = [];
    for (const [modo, rede] of [['cru', null], ['brotli', null], ['cru', QUATRO_G_LENTO], ['gzip', QUATRO_G_LENTO], ['brotli', QUATRO_G_LENTO]]) {
      const r = await umaCarga(modo, rede);
      const js = r.rec.find((x) => /game\.js$/.test(x.nome));
      const bytes = r.rec.reduce((s, x) => s + (x.transferido || 0), 0);
      const linha = { modo, rede: r.rede, utc: r.utc, html: r.nav.resp, fcp: r.m.fcp, gameJs: js && js.fim, jogo: r.m.jogo, abertura: r.m.abertura, desenho: r.m.desenho, modelo: r.m.modelo, bytes, n: r.rec.length, rec: r.rec, progs: r.progs, shaders: r.shaders, erros: r.erros };
      out.rede.push(linha);
      console.log(`${r.rede.padEnd(11)} | ${modo.padEnd(10)} | ${L.f(linha.html, 0).padStart(4)} | ${L.f(linha.fcp, 0).padStart(8)} | ${L.f(linha.gameJs, 0).padStart(8)} | ${L.f(linha.abertura, 0).padStart(8)} | ${L.f(linha.desenho, 0).padStart(8)} | ${L.f(linha.modelo, 0).padStart(8)} | ${String(bytes).padStart(8)} | ${linha.n}`);
      L.salvar(nomeSaida, out);
    }
    const lento = out.rede.find((x) => x.rede === '4G lento' && x.modo === 'brotli');
    console.log('\nCascata no 4G lento com brotli (início → fim em ms, bytes transferidos, quem pediu):');
    for (const x of [...lento.rec].sort((a, b) => a.ini - b.ini)) console.log(`  ${String(x.ini).padStart(6)} → ${String(x.fim).padStart(6)}  ${String(x.transferido).padStart(7)} B  ${x.nome.padEnd(48)} ${x.iniciador}${x.bloqueia === 'blocking' ? '  [bloqueia a pintura]' : ''}`);
  }

  if (!SO || SO === 'cpu') {
    console.log('\n# 3. CPU da partida (sem limite de rede) — ms de CPU do fio principal desde o início da navegação');
    const reps = [];
    for (let i = 0; i < 3; i++) { const r = await umaCarga('cru', null, { rastro: true }); const c = cpuDaPartida(r.evs); if (c) reps.push({ ...c, progsAteModelo: r.progs, shaders: r.shaders, nivel: r.nivel }); }
    out.cpuPartida = reps;
    const med = (f) => L.pct(reps.map(f).filter((x) => Number.isFinite(x)), 0.5);
    console.log(`(mediana de ${reps.length} cargas a frio; entre parênteses, mínimo–máximo)`);
    for (const k of ['jogo', 'abertura', 'desenho', 'modelo']) { const xs = reps.map((r) => r.marcas[k] && r.marcas[k].cpu).filter(Number.isFinite); console.log(`  até ${{ jogo: 'o módulo terminar de rodar (window.__game existe)', abertura: 'a abertura interativa', desenho: 'a 1ª chamada de desenho 3D', modelo: 'os modelos do surfista prontos' }[k].padEnd(52)} ${L.f(L.pct(xs, 0.5), 0).padStart(5)} ms  (${L.f(Math.min(...xs), 0)}–${L.f(Math.max(...xs), 0)})`); }
    console.log(`  avaliar o módulo game.js (rodar o código de topo até o fim do boot síncrono): ${L.f(med((r) => r.avaliarModulo), 0)} ms · coletas de lixo: ${L.f(med((r) => r.gc), 0)} ms`);
    console.log(`  tarefas do fio acima de 50 ms: ${reps.map((r) => r.tarefasAcimaDe50ms).join(' / ')} · as três maiores (ms de CPU): ${reps.map((r) => r.maioresTarefas.map((x) => L.f(x, 0)).join(', ')).join(' / ')}`);
    console.log(`  programas de shader compilados e ligados: ${reps.map((r) => r.progsAteModelo).join(' / ')} até os modelos ficarem prontos (${reps.map((r) => r.shaders).join(' / ')} shaders), dos quais ${reps.map((r) => r.progsAteAbertura).join(' / ')} antes da abertura interativa · nível inicial: ${reps[0] && reps[0].nivel}`);
    console.log('  (o TEMPO de compilar e ligar esses programas está dentro dos números acima, mas é o do SwiftShader; o do iPhone é outro e não é medido aqui)');
    // quem gasta: perfil por amostragem com o pacote legível
    const PACOTE = path.join(L.SAIDA, 'legivel', 'game.js');
    execFileSync('node', [path.join(L.RAIZ, 'tools', 'perf', 'pacote-legivel.mjs'), '--out', PACOTE]);
    const rp = await umaCarga('cru', null, { perfil: true, legivel: PACOTE });
    const q = quemGasta(rp.cpuProf, PACOTE); out.quemGastaNaPartida = q;
    console.log(`\nQuem gasta CPU na partida (perfil por amostragem, pacote legível; ${L.f(q.totalMs, 0)} ms amostrados — parede desta máquina, valem as PROPORÇÕES):`);
    console.log('  tempo total (com o que a função chama) — só código do jogo:');
    const interessa = q.inclusivo.filter((x) => !/^\(anônima\) — src\/main\.js|^boot — /.test(x.quem)).slice(0, 16);
    for (const x of interessa) console.log(`   ${String(x.pct).padStart(5)}%  ${x.quem}`);
    console.log('  tempo próprio:');
    for (const x of q.proprio.slice(0, 10)) console.log(`   ${String(x.pct).padStart(5)}%  ${x.quem}`);
    L.salvar(nomeSaida, out);
  }

  if (!SO || SO === 'transicoes') await transicoes(out);

  if (SO === 'precarga') {
    // Variantes do index.html servidas de memória (public/index.html e dist-perf/index.html NÃO são alterados):
    // mede, no 4G lento com brotli, o que muda ao pedir os modelos do surfista já no HTML e ao soltar as fontes.
    const BIN = (b) => `<link rel="preload" href="assets/character/surfer-${b}.bin" as="fetch" crossorigin>\n`;
    const comBin = (h) => h.replace('<link rel="stylesheet"', BIN('m') + BIN('f') + '<link rel="stylesheet"');
    const semFontes = (h) => h.replace(/<link rel="preload" href="fonts\/[^>]+>\n/g, '');
    const umaFonte = (h) => h.replace(/<link rel="preload" href="fonts\/SofiaSansExtraCondensed-Italic-VF\.woff2"[^>]+>\n/, '').replace(/<link rel="preload" href="fonts\/SofiaSans-VF\.woff2"[^>]+>\n/, '');
    const variantes = [
      ['como está (3 fontes pré-carregadas; modelos só depois do game.js rodar)', null],
      ['+ pré-carga dos 2 modelos no HTML', comBin],
      ['sem pré-carga de fontes (font-display: swap já está no CSS)', semFontes],
      ['pré-carga dos 2 modelos + só a fonte do título', (h) => comBin(umaFonte(h))],
      ['pré-carga dos 2 modelos + nenhuma fonte', (h) => comBin(semFontes(h))],
    ];
    const N = +L.arg('rep', 2);
    console.log(`\n# 5. Ordem de carga — 4G lento, brotli, ${N} cargas a frio por variante (menor valor); tempos de PAREDE em ms`);
    console.log('variante do index.html                                                  | marca (FCP) | game.js chegou | abertura interativa | modelos prontos | fontes chegaram | bytes');
    out.precarga = [];
    for (const [nome, html] of variantes) {
      const rs = [];
      for (let i = 0; i < N; i++) rs.push(await umaCarga('brotli', QUATRO_G_LENTO, { html }));
      const menor = (f) => Math.min(...rs.map(f).filter(Number.isFinite));
      const linha = { variante: nome, fcp: menor((r) => r.m.fcp), gameJs: menor((r) => (r.rec.find((x) => /game\.js$/.test(x.nome)) || {}).fim), abertura: menor((r) => r.m.abertura), modelo: menor((r) => r.m.modelo),
        fontes: menor((r) => Math.max(...r.rec.filter((x) => /\.woff2$/.test(x.nome)).map((x) => x.fim), 0)), nFontes: rs[0].rec.filter((x) => /\.woff2$/.test(x.nome)).length, bytes: rs[0].rec.reduce((a, x) => a + (x.transferido || 0), 0), erros: rs.flatMap((r) => r.erros) };
      out.precarga.push(linha);
      console.log(`${nome.padEnd(72)} | ${L.f(linha.fcp, 0).padStart(6)} | ${L.f(linha.gameJs, 0).padStart(6)} | ${L.f(linha.abertura, 0).padStart(6)} | ${L.f(linha.modelo, 0).padStart(6)} | ${(linha.nFontes ? L.f(linha.fontes, 0) : '–').padStart(6)} (${linha.nFontes}) | ${linha.bytes}${linha.erros.length ? '  ERROS: ' + linha.erros.join(' | ') : ''}`);
      L.salvar(nomeSaida, out);
    }
    console.log('  (parede desta máquina com a rede estrangulada pelo DevTools: vale a DIFERENÇA entre variantes; o CPU do iPhone muda a parte depois do game.js chegar)');
  }
  console.log('\nsalvo em', L.salvar(nomeSaida, out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
