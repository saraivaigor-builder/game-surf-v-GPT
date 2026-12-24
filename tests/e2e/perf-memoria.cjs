// Memória ao longo do tempo: 40 ondas seguidas, trocando de praia, hora, tamanho, qualidade e robô.
//   node tests/e2e/perf-memoria.cjs [--ondas 40] [--producao] [--so vazamento] [--remendo tools/perf/remendos/x.mjs]
//                                   [--saida memoria.json] [--porta 5193]
//
// Depois de cada onda (na tela de resultado, com coleta de lixo FORÇADA por CDP) anota:
//   - heap JavaScript em uso (Runtime.getHeapUsage) e memória de ArrayBuffers;
//   - three.js: renderer.info.memory.geometries / textures e renderer.info.programs.length;
//   - objetos WebGL vivos de verdade (criados − apagados), contados na fonte: um script injetado antes do jogo
//     embrulha create*/delete* do WebGL2RenderingContext;
//   - nós de DOM e ouvintes de evento (Performance.getMetrics), canvases criados;
//   - perfil salvo: bytes em localStorage, replays guardados.
// No fim: inclinação (por onda) de cada série nas ondas 11..N, e — se o heap cresce — QUEM segura a memória:
// perfil de alocação por amostragem só com o que continua vivo depois da coleta (ondas 11..N).
//
// Por padrão a página carrega o pacote LEGÍVEL (tools/perf/pacote-legivel.mjs; mesmo código, com nomes), para
// o "quem segura" ter nome de função. `--producao` usa o pacote minificado de dist-perf.
// As chamadas de desenho ficam vazias: o three.js cria, envia e apaga os recursos do mesmo jeito.
// Cada quadro vale 1/30 s (4 passos de simulação) para a bateria caber em poucos minutos.
//
// Além das séries, duas provas de autoria:
//   - INSTANTÂNEOS DO HEAP (HeapProfiler.takeHeapSnapshot) depois da onda 10 e da última: o que cresceu, por
//     tipo de objeto. É o que separa vazamento de verdade de cache que enche e para.
//   - ISOLAMENTO DO VAZAMENTO DE GPU: cada operação repetida 12 vezes sozinha (trocar nível, nova onda, trocar
//     praia, hora, tamanho) e a contagem de buffers WebGL que sobram vivos de repetições antigas, com tamanho.
//     `--so vazamento` roda só esta parte (1 minuto); `--remendo` roda com uma correção de rascunho aplicada
//     em memória ao pacote (src/ não é tocado), para provar que ela fecha o vazamento.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const L = require('./perf-_lib.cjs');

const ONDAS = +L.arg('ondas', 40);
const PROD = L.flag('producao');
const SO = L.arg('so', null);
const REMENDO = L.arg('remendo', null);
const PACOTE = path.join(L.SAIDA, REMENDO ? 'legivel-remendo' : 'legivel', 'game.js');
const PRAIAS = ['arpoador', 'cacimba', 'itauna', 'boldro', 'bode', 'conceicao', 'maresias', 'itamambuca', 'camburi', 'felix', 'praia-grande', 'prainha', 'grumari', 'macumba'];
const HORAS = ['amanhecer', 'manha', 'meio-dia', 'tarde', 'por-do-sol', 'noite'];
const TAMANHOS = ['pequeno', 'medio', 'grande'];
const NIVEIS = ['auto', 'baixo', 'alto', 'medio'];
const BOTS = ['variado', 'excelente', 'casual', 'beginner', 'tube', 'aerial'];

/** Injetado antes do jogo: conta objetos WebGL vivos e canvases criados. */
const CONTADOR_GL = `(() => {
  const C = window.__gl = { texturas: 0, buffers: 0, programas: 0, shaders: 0, vaos: 0, framebuffers: 0, renderbuffers: 0, canvases: 0, criadas: { texturas: 0, buffers: 0, programas: 0 }, envios: [], bytesEnviados: 0, canvasPx: 0 };
  const P = WebGL2RenderingContext.prototype;
  const par = (cria, apaga, k) => {
    const c = P[cria], d = P[apaga];
    P[cria] = function () { C[k]++; if (C.criadas[k] !== undefined) C.criadas[k]++; return c.apply(this, arguments); };
    P[apaga] = function (o) { if (o) C[k]--; return d.apply(this, arguments); };
  };
  par('createTexture', 'deleteTexture', 'texturas');
  // buffers: além de contar, guarda quando nasceram e o tamanho (para dizer QUAL buffer sobra vivo)
  C.bufVivos = new Map(); C.bufN = 0;
  { const c = P.createBuffer, d = P.deleteBuffer, bb = P.bindBuffer, bd = P.bufferData, atual = {};
    P.createBuffer = function () { const b = c.apply(this, arguments); C.buffers++; C.criadas.buffers++; C.bufVivos.set(b, { n: C.bufN++ }); return b; };
    P.deleteBuffer = function (o) { if (o && C.bufVivos.delete(o)) C.buffers--; return d.apply(this, arguments); };
    P.bindBuffer = function (t, b) { atual[t] = b; return bb.apply(this, arguments); };
    P.bufferData = function (t, dados, uso) { const x = C.bufVivos.get(atual[t]); if (x) { x.bytes = typeof dados === 'number' ? dados : dados.byteLength; x.alvo = t === 34963 ? 'índice' : 'vértices'; x.tipo = dados && dados.constructor ? dados.constructor.name : ''; x.uso = uso === 35048 ? 'dinâmico' : 'estático'; } return bd.apply(this, arguments); }; }
  par('createProgram', 'deleteProgram', 'programas'); par('createShader', 'deleteShader', 'shaders');
  par('createVertexArray', 'deleteVertexArray', 'vaos'); par('createFramebuffer', 'deleteFramebuffer', 'framebuffers');
  par('createRenderbuffer', 'deleteRenderbuffer', 'renderbuffers');
  // envios de textura: tamanho, formato e de onde vieram os pixels
  const ti = P.texImage2D;
  P.texImage2D = function (alvo, nivel, fmtInterno, a, b, c, d, e, f) {
    let w, h, origem;
    if (arguments.length >= 9) { w = a; h = b; origem = f ? f.constructor.name : 'vazio'; }
    else { const src = arguments[5]; w = src && (src.width || src.videoWidth) || 0; h = src && (src.height || src.videoHeight) || 0; origem = src ? src.constructor.name : '?'; if (src instanceof HTMLCanvasElement) C.canvasPx += w * h; }
    if (nivel === 0) { C.envios.push([w, h, fmtInterno, origem]); C.bytesEnviados += w * h * 4; }
    return ti.apply(this, arguments);
  };
  const ts3 = P.texStorage2D;
  P.texStorage2D = function (alvo, niveis, fmtInterno, w, h) { C.envios.push([w, h, fmtInterno, 'texStorage2D×' + niveis]); C.bytesEnviados += w * h * 4; return ts3.apply(this, arguments); };
  const ce = Document.prototype.createElement;
  Document.prototype.createElement = function (t) { if (String(t).toLowerCase() === 'canvas') C.canvases++; return ce.apply(this, arguments); };
})();`;

function preparar() {
  const g = window.__game, v = g.view.raw;
  const gl = v.renderer.getContext();
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[k] = function () {};
  g.profile.seen.coach = true;
  // cada quadro do teste vale 1/30 s; o governador tem de enxergar um aparelho folgado (16,7 ms), senão
  // derruba tudo para o nível baixo e o teste deixa de exercitar as trocas de nível
  const govFrame = v.governor.frame.bind(v.governor);
  v.governor.frame = (dt) => govFrame(dt * 0.5);
  /** Uma onda inteira + tela de resultado (+ replay). Devolve o que aconteceu. */
  window.__onda = (c) => {
    if (g.state === 'abertura') g.action('abrir');
    if (c.mesma && g.state === 'resultado') g.action('outra-onda');
    else {
      if (g.state === 'resultado' || g.state === 'surf' || g.state === 'replay') g.action('trocar-praia');
      g.action('ajuste', { key: 'quality', value: c.nivel });
      if (g.profile.settings.quality !== c.nivel) { g.profile.settings.quality = c.nivel; g._applySettings(); }
      g.action('praia', { id: c.praia });
      g.action('condicao', { key: 'size', value: c.tamanho });
      g.action('condicao', { key: 'hour', value: c.hora });
      g.action('surfar');
    }
    g.loop.stop();
    if (g.state !== 'surf') throw new Error('não entrou na onda: ' + g.state);
    const fn = g.bots(c.bot);
    g.autopilot = (st, ride) => fn(st, ride);
    const meta = g.run.meta;
    let quadros = 0;
    while (g.state === 'surf' && quadros < 6000) { g.manualFrame(1 / 30); quadros++; }
    const estado = g.state;
    for (let i = 0; i < 45; i++) g.manualFrame(1 / 30);                      // replay em câmera lenta atrás do resultado
    let replay = false;
    if (c.replay && g.state === 'resultado' && g.lastReplay) {
      g.action('replay'); replay = g.state === 'replay';
      for (let i = 0; i < 90; i++) g.manualFrame(1 / 30);
      g.action('replay-sair'); g.loop.stop();
    }
    return { praia: meta.beachId, hora: meta.cond.hour, tamanho: meta.cond.size, quadros, estado, depois: g.state, replay, nivel: v.governor.nivel, qualidade: g.profile.settings.quality };
  };
  window.__foto = () => {
    const i = v.renderer.info, ls = Object.keys(localStorage).reduce((s, k) => s + k.length + (localStorage.getItem(k) || '').length, 0);
    const p = g.profile;
    return {
      geometrias: i.memory.geometries, texturas: i.memory.textures, programas: i.programs.length,
      gl: { ...window.__gl, bufVivos: undefined, criadas: { ...window.__gl.criadas }, envios: window.__gl.envios.splice(0) },
      localStorageChars: ls, replaysGuardados: p.bestWaves.length, replaysPorPraia: Math.max(0, ...Object.values(p.bestWaves.reduce((a, w) => (a[w.beachId] = (a[w.beachId] || 0) + 1, a), {}))),
      maiorReplayChars: Math.max(0, ...p.bestWaves.map((w) => (w.replay && w.replay.log ? JSON.stringify(w.replay.log).length : 0))),
      ultimoReplayChars: g.lastReplay ? JSON.stringify(g.lastReplay.replay.log).length : 0,
      cenaObjetos: (() => { let n = 0; v.scene.traverse(() => n++); return n; })(),
      canvasesNoDom: document.querySelectorAll('canvas').length,
    };
  };
}

/** Na página: repete cada operação sozinha e conta os buffers WebGL de repetições ANTIGAS que continuam vivos. */
function isolar(vezes) {
  const g = window.__game, v = g.view.raw, C = window.__gl;
  const q = (n = 3) => { for (let i = 0; i < n; i++) g.manualFrame(1 / 60); };
  const out = [];
  const exp = (nome, fn) => {
    q(5);
    const a = C.buffers, n0 = C.bufN; let nPen = 0;
    for (let i = 0; i < vezes; i++) { if (i === vezes - 2) nPen = C.bufN; fn(i); q(3); }
    q(5);
    const sobras = {}; let bytes = 0;
    for (const [, x] of C.bufVivos) if (x.n >= n0 && x.n < nPen) { const k = `${x.alvo} ${x.tipo} de ${x.bytes} B (${x.uso})`; sobras[k] = (sobras[k] || 0) + 1; bytes += x.bytes || 0; }
    out.push({ nome, vezes, delta: C.buffers - a, sobras, bytes, lados: g.run && g.run.meta ? g.run.meta.side : null });
  };
  const nova = (f) => () => { g.action('trocar-praia'); if (f) f(); g.action('surfar'); g.loop.stop(); };
  if (g.state !== 'surf') { g.action('trocar-praia'); g.action('surfar'); g.loop.stop(); }
  v.governor.adaptativo = false;
  exp('troca de nível médio ↔ alto no meio da onda', (i) => v.governor.set(i % 2 ? 'medio' : 'alto', 'alto'));
  v.governor.set('medio', 'medio');
  let i2 = 0;
  exp('nova onda, mesma praia e mesmo nível', nova());
  exp('troca de praia, mesmo nível', nova(() => g.action('praia', { id: ['cacimba', 'itauna', 'arpoador'][i2++ % 3] })));
  exp('troca de hora', nova(() => g.action('condicao', { key: 'hour', value: ['manha', 'noite', 'tarde'][i2++ % 3] })));
  exp('troca de tamanho', nova(() => g.action('condicao', { key: 'size', value: ['pequeno', 'grande', 'medio'][i2++ % 3] })));
  // a mesma coisa com o lado da onda anotado: o vazamento acompanha a troca de lado?
  let trocas = 0, lado = g.run.meta.side; const a0 = C.buffers;
  for (let i = 0; i < 24; i++) { g.action('trocar-praia'); g.action('surfar'); g.loop.stop(); q(3); if (g.run.meta.side !== lado) { trocas++; lado = g.run.meta.side; } }
  out.push({ nome: '24 ondas seguidas: trocas de lado (esquerda ↔ direita) × buffers a mais', trocasDeLado: trocas, delta: C.buffers - a0 });
  return out;
}

/** Instantâneo do heap → bytes próprios por tipo de objeto (tipo do nó + nome). */
async function instantaneo(cdp) {
  const partes = [];
  const h = (d) => partes.push(d.chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', h);
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false, captureNumericValue: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', h);
  const snap = JSON.parse(partes.join(''));
  const F = snap.snapshot.meta.node_fields, T = snap.snapshot.meta.node_types[0], n = F.length;
  const iT = F.indexOf('type'), iN = F.indexOf('name'), iS = F.indexOf('self_size');
  const por = new Map(); let total = 0;
  for (let i = 0; i < snap.nodes.length; i += n) {
    const tipo = T[snap.nodes[i + iT]], sz = snap.nodes[i + iS]; let nome = snap.strings[snap.nodes[i + iN]];
    if (tipo === 'string' || tipo === 'concatenated string' || tipo === 'sliced string') nome = '(texto)';
    else if (tipo === 'code') nome = '(código compilado e metadados de função)';
    else if (tipo === 'number' || tipo === 'heap number') nome = '(número)';
    else if (tipo === 'closure') nome = '(funções/closures)';
    else if (tipo === 'hidden') nome = '(interno do motor)';
    else if (tipo === 'array') nome = nome && nome.length < 40 ? nome : '(arrays internos)';
    else if (nome.length > 60) nome = nome.slice(0, 60) + '…';
    const k = tipo + ' · ' + nome; const x = por.get(k) || { bytes: 0, n: 0 }; x.bytes += sz; x.n++; por.set(k, x); total += sz;
  }
  return { total, por };
}

/** Inclinação por onda (mínimos quadrados) e r². */
function reta(ys, de = 10) {
  const pts = ys.map((y, i) => [i, y]).slice(de);
  const n = pts.length; if (n < 3) return { porOnda: NaN, r2: NaN };
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return { porOnda: sxy / sxx, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 0, de: ys[de], ate: ys[ys.length - 1], min: Math.min(...ys.slice(de)), max: Math.max(...ys.slice(de)) };
}

(async () => {
  const build = L.idDoBuild();
  let pacoteMsg = 'pacote de produção (dist-perf)';
  if (!PROD) pacoteMsg = execFileSync('node', [path.join(L.RAIZ, 'tools', 'perf', 'pacote-legivel.mjs'), '--out', PACOTE, ...(REMENDO ? ['--remendo', REMENDO] : [])]).toString().trim();
  console.log(`# perf-memoria  ${L.utc()}  commit ${build && build.commit}${build && build.arquivosForaDoCommit ? ' +' + build.arquivosForaDoCommit : ''}  ${pacoteMsg}  ${ONDAS} ondas`);
  const { browser, page, cdp, erros } = await L.abrir({ pacote: PROD ? undefined : PACOTE, init: [CONTADOR_GL] });
  const out = { build, geradoEm: L.utc(), remendo: REMENDO, ondas: [], erros };
  const nomeSaida = L.arg('saida', SO === 'vazamento' ? (REMENDO ? 'memoria-vazamento-remendo.json' : 'memoria-vazamento.json') : 'memoria.json');
  const mostrarIsolamento = async () => {
    const iso = await page.evaluate(`(${isolar.toString()})(12)`);
    out.isolamento = iso;
    console.log(`\n# Isolamento do vazamento de GPU — cada operação repetida 12 vezes; "sobras" = buffers criados nas 10 primeiras repetições e ainda vivos${REMENDO ? '  [COM REMENDO ' + REMENDO + ']' : ''}`);
    for (const x of iso) {
      if (x.trocasDeLado != null) console.log(`  ${x.nome}: ${x.trocasDeLado} trocas de lado → ${x.delta >= 0 ? '+' : ''}${x.delta} buffers vivos`);
      else console.log(`  ${x.nome.padEnd(46)} | buffers vivos ${x.delta >= 0 ? '+' : ''}${x.delta} | sobras: ${Object.entries(x.sobras).map(([k, n]) => n + ' × ' + k).join('; ') || 'nenhuma'}${x.bytes ? ' = ' + L.f(x.bytes / 1024, 0) + ' kB de GPU' : ''}`);
    }
  };
  try {
    await page.tap('[data-k="abrir"]').catch(() => {});
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__game.loop.stop());
    await page.evaluate(preparar);
    await cdp.send('HeapProfiler.enable'); await cdp.send('Performance.enable');
    const medir = async () => {
      await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
      const h = await cdp.send('Runtime.getHeapUsage');
      const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      const f = await page.evaluate(() => window.__foto());
      return { heap: h.usedSize, heapTotal: h.totalSize, arrayBuffers: m.ArrayBufferContents, nos: m.Nodes, ouvintes: m.JSEventListeners, documentos: m.Documents, ...f };
    };
    if (SO === 'vazamento') {
      await page.evaluate(() => { const g = window.__game; g.action('abrir'); g.action('praia', { id: 'arpoador' }); g.view.raw.setOptions({ quality: 'medio' }); g.action('surfar'); g.loop.stop(); });
      await mostrarIsolamento();
      console.log('\nsalvo em', L.salvar(nomeSaida, out));
      return;
    }
    out.inicio = await medir();
    let ant = out.inicio, snapA = null;
    console.log(' onda | praia · hora · tam · qualidade→nível · robô        | quadros | heap MB | geom | tex | prog | GL vivos tex/buf/prog/vao | CRIADOS NESTA ONDA: prog/tex/canvas (MB de textura enviados) | nós DOM | ouvintes | replays | localStorage kB');
    let amostrando = false;
    for (let i = 0; i < ONDAS; i++) {
      const c = { praia: PRAIAS[i % PRAIAS.length], hora: HORAS[(i * 5 + 1) % HORAS.length], tamanho: TAMANHOS[i % 3], nivel: NIVEIS[i % 4], bot: BOTS[i % BOTS.length], mesma: i % 5 === 3, replay: i % 4 === 2 };
      if (i === 10 && !PROD) { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096 }); amostrando = true; }
      const r = await page.evaluate((c) => window.__onda(c), c);
      const m = await medir();
      m.nestaOnda = { programas: m.gl.criadas.programas - ant.gl.criadas.programas, texturas: m.gl.criadas.texturas - ant.gl.criadas.texturas, buffers: m.gl.criadas.buffers - ant.gl.criadas.buffers, canvases: m.gl.canvases - ant.gl.canvases, texturaMB: (m.gl.bytesEnviados - ant.gl.bytesEnviados) / 1048576, canvasMP: (m.gl.canvasPx - ant.gl.canvasPx) / 1e6 };
      ant = m;
      out.ondas.push({ i: i + 1, pedido: c, ...r, ...m });
      console.log(`${String(i + 1).padStart(5)} | ${(r.praia + ' · ' + r.hora + ' · ' + r.tamanho + ' · ' + r.qualidade + '→' + r.nivel + ' · ' + c.bot + (c.mesma ? ' (outra onda)' : '') + (r.replay ? ' +replay' : '')).padEnd(62)} | ${String(r.quadros).padStart(5)} | ${L.f(m.heap / 1048576, 2).padStart(7)} | ${String(m.geometrias).padStart(4)} | ${String(m.texturas).padStart(3)} | ${String(m.programas).padStart(4)} | ${`${m.gl.texturas}/${m.gl.buffers}/${m.gl.programas}/${m.gl.vaos}`.padStart(15)} | ${`${m.nestaOnda.programas}/${m.nestaOnda.texturas}/${m.nestaOnda.canvases} (${L.f(m.nestaOnda.texturaMB, 1)} MB)`.padStart(18)} | ${String(m.nos).padStart(6)} | ${String(m.ouvintes).padStart(6)} | ${String(m.replaysGuardados).padStart(4)} | ${L.f(m.localStorageChars / 1024, 1).padStart(6)}`);
      L.salvar(nomeSaida, out);
      if (i === 9 && ONDAS >= 20) { await cdp.send('HeapProfiler.collectGarbage'); snapA = await instantaneo(cdp); }
    }
    if (snapA) {
      await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
      const snapB = await instantaneo(cdp);
      const dif = [];
      for (const [k, b] of snapB.por) { const a = snapA.por.get(k) || { bytes: 0, n: 0 }; if (b.bytes !== a.bytes) dif.push({ quem: k, bytes: b.bytes - a.bytes, n: b.n - a.n, agora: b.bytes }); }
      for (const [k, a] of snapA.por) if (!snapB.por.has(k)) dif.push({ quem: k, bytes: -a.bytes, n: -a.n, agora: 0 });
      dif.sort((x, y) => y.bytes - x.bytes);
      out.instantaneos = { onda10: snapA.total, ultima: snapB.total, cresceu: dif.slice(0, 25), encolheu: dif.slice(-8).reverse() };
    }
    if (amostrando) {
      await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
      const { profile } = await cdp.send('HeapProfiler.stopSampling');
      const linhas = fs.readFileSync(PACOTE, 'utf8').split('\n');
      const marcos = []; linhas.forEach((l, k) => { const mm = /^\/\/ (src\/\S+|node_modules\/\S+)/.exec(l); if (mm) marcos.push([k, mm[1]]); });
      const arq = (ln) => { let r = '?'; for (const [k, a] of marcos) { if (k <= ln) r = a; else break; } return r.replace(/^node_modules\/three\/.*/, 'three.js'); };
      const vivos = new Map(); let total = 0;
      (function anda(n, pilha) {
        const cf = n.callFrame, nome = `${cf.functionName || '(anônima)'} — ${cf.url && /game\.js/.test(cf.url) ? arq(cf.lineNumber) : '(nativo)'}`;
        const p2 = [...pilha, nome];
        if (n.selfSize) { total += n.selfSize; const k = p2.slice(-4).reverse().join(' ← '); vivos.set(k, (vivos.get(k) || 0) + n.selfSize); }
        for (const ch of n.children || []) anda(ch, p2);
      })(profile.head, []);
      out.vivos = { total, topo: [...vivos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([quem, bytes]) => ({ quem, bytes })) };
    }
    // séries e inclinações
    const S = (fn) => out.ondas.map(fn);
    const series = {
      'heap JS (bytes)': S((o) => o.heap), 'ArrayBuffers (n)': S((o) => o.arrayBuffers), 'geometrias three': S((o) => o.geometrias), 'texturas three': S((o) => o.texturas), 'programas three': S((o) => o.programas),
      'texturas WebGL vivas': S((o) => o.gl.texturas), 'buffers WebGL vivos': S((o) => o.gl.buffers), 'programas WebGL vivos': S((o) => o.gl.programas), 'VAOs WebGL vivos': S((o) => o.gl.vaos),
      'objetos na cena': S((o) => o.cenaObjetos), 'nós de DOM': S((o) => o.nos), 'ouvintes de evento': S((o) => o.ouvintes), 'localStorage (caracteres)': S((o) => o.localStorageChars), 'replays guardados': S((o) => o.replaysGuardados),
    };
    out.tendencia = {};
    console.log(`\n# Tendência nas ondas 11..${ONDAS} (depois de coleta forçada)`);
    console.log('série                        | onda 11 | última | mín–máx | inclinação por onda | r²');
    for (const [k, ys] of Object.entries(series)) {
      const r = reta(ys); out.tendencia[k] = r;
      const u = k.startsWith('heap') ? (x) => L.f(x / 1048576, 2) + ' MB' : (x) => String(Math.round(x));
      const inc = k.startsWith('heap') ? L.f(r.porOnda / 1024, 1) + ' kB' : L.f(r.porOnda, 2);
      console.log(`${k.padEnd(28)} | ${u(r.de).padStart(9)} | ${u(r.ate).padStart(9)} | ${u(r.min)}–${u(r.max)} | ${inc.padStart(10)} | ${L.f(r.r2, 2)}`);
    }
    const u = out.ondas[out.ondas.length - 1];
    const tipo = (o) => (o.pedido.mesma ? 'outra onda (mesma praia)' : 'troca de praia') + (o.replay ? ' + replay' : '');
    const porTipo = {};
    for (const o of out.ondas.slice(1)) { const k = tipo(o); (porTipo[k] = porTipo[k] || []).push(o.nestaOnda); }
    out.porTipo = {};
    console.log('\n# Recursos de GPU criados por transição (média; ondas 2..N)');
    for (const [k, xs] of Object.entries(porTipo)) {
      const md = (f) => xs.reduce((a, x) => a + f(x), 0) / xs.length;
      out.porTipo[k] = { n: xs.length, programas: md((x) => x.programas), texturas: md((x) => x.texturas), buffers: md((x) => x.buffers), canvases: md((x) => x.canvases), texturaMB: md((x) => x.texturaMB), canvasMP: md((x) => x.canvasMP) };
      const t = out.porTipo[k];
      console.log(`  ${k.padEnd(34)} (${t.n}×): ${L.f(t.programas, 1)} programas compilados · ${L.f(t.texturas, 1)} texturas · ${L.f(t.buffers, 0)} buffers · ${L.f(t.canvases, 1)} canvases 2D (${L.f(t.canvasMP, 2)} MP pintados e enviados) · ${L.f(t.texturaMB, 1)} MB de textura enviados`);
    }
    const env = {}; for (const o of [out.inicio, ...out.ondas]) for (const e of o.gl.envios) { const k = `${e[0]}×${e[1]} fmt 0x${(e[2] || 0).toString(16)} de ${e[3]}`; env[k] = (env[k] || 0) + 1; }
    out.envios = env;
    console.log('# Envios de textura (tamanho, formato interno, origem → quantas vezes em toda a bateria)');
    for (const [k, n] of Object.entries(env).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(`  ${String(n).padStart(4)}×  ${k}`);
    console.log(`\ntexturas WebGL criadas no total: ${u.gl.criadas.texturas} · buffers criados: ${u.gl.criadas.buffers} · programas criados: ${u.gl.criadas.programas} · canvases criados: ${u.gl.canvases} (no DOM: ${u.canvasesNoDom})`);
    console.log(`replays: ${u.replaysGuardados} guardados (máximo por praia ${u.replaysPorPraia}); maior replay ${u.maiorReplayChars} caracteres; último replay ${u.ultimoReplayChars} caracteres; perfil em localStorage ${L.f(u.localStorageChars / 1024, 1)} kB`);
    if (out.vivos) {
      console.log(`\n# Quem segura memória alocada nas ondas 11..${ONDAS} e ainda viva no fim (amostragem; total ≈ ${L.f(out.vivos.total / 1024, 0)} kB)`);
      for (const x of out.vivos.topo.slice(0, 10)) console.log(`  ${L.f(x.bytes / 1024, 1).padStart(8)} kB  ${x.quem}`);
    }
    if (out.instantaneos) {
      const I = out.instantaneos, n = ONDAS - 10;
      console.log(`\n# Instantâneos do heap: onda 10 → onda ${ONDAS} (objetos vivos, bytes próprios): ${L.f(I.onda10 / 1048576, 2)} MB → ${L.f(I.ultima / 1048576, 2)} MB (${L.f((I.ultima - I.onda10) / 1024 / n, 1)} kB por onda)`);
      console.log('  o que mais cresceu (tipo · nome | bytes a mais | objetos a mais | por onda):');
      for (const x of I.cresceu.slice(0, 16)) console.log(`   ${('+' + L.f(x.bytes / 1024, 1) + ' kB').padStart(12)} | ${String(x.n >= 0 ? '+' + x.n : x.n).padStart(7)} | ${(L.f(x.bytes / 1024 / n, 2) + ' kB').padStart(9)} | ${x.quem}`);
      console.log('  o que mais encolheu:');
      for (const x of I.encolheu.slice(0, 4)) console.log(`   ${(L.f(x.bytes / 1024, 1) + ' kB').padStart(12)} | ${String(x.n).padStart(7)} | ${x.quem}`);
    }
    await mostrarIsolamento();
    if (erros.length) console.log('erros de página:', erros);
  } finally { await browser.close(); }
  console.log('\nsalvo em', L.salvar(nomeSaida, out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
