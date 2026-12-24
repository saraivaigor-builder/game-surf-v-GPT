// Orçamento de CPU por quadro, por subsistema, numa onda de robô (`variado`).
//   node tests/e2e/perf-cpu.cjs [--praias arpoador,cacimba,itauna] [--niveis baixo,medio,alto] [--taxas 1,4,6]
//                               [--quadros 900] [--quadros-taxa 600] [--rep 5] [--com-desenho] [--saida cpu.json]
//                               [--remendo tools/perf/remendos/x.mjs] [--porta 5193]
//   --remendo: mede um pacote minificado com uma correção de RASCUNHO aplicada em memória (src/ não é tocado;
//   ver tools/perf/pacote-legivel.mjs), para provar o ganho de uma mudança proposta no relatório.
//
// O QUE É MEDIDO
//   Tempo de CPU do fio principal (JavaScript) por quadro de 1/60 s: 2 passos de simulação + entrada + HUD +
//   áudio + view.advance + lado JavaScript do render. O laço do jogo fica parado e o teste chama
//   `game.manualFrame(1/60)`; cada subsistema é cercado por `console.timeStamp()` e os tempos saem do relógio
//   de CPU do fio (ver tests/e2e/perf-_lib.cjs). A máquina é compartilhada e o relógio de parede não presta.
//
//   Duas passadas na MESMA onda (mesma semente): "total" só com as marcas de início/fim do quadro (número
//   limpo do quadro inteiro) e "partes" com todas as marcas (divisão por subsistema; o custo das marcas,
//   medido na própria passada, é descontado).
//
//   A 1× a passada "partes" é repetida `--rep` vezes (padrão 5) na mesma onda e de cada quadro (e de cada
//   subsistema) fica o MENOR tempo: com a máquina cheia até o relógio de CPU do fio incha de 20 a 70%
//   (núcleo dividido com outro fio, cache frio) e a mesma conta sai diferente de uma passada para outra.
//   O mínimo por quadro tira esse ruído — e tira também as pausas de coleta de lixo, que por isso são
//   contadas à parte (coletas por quadro e ms por coleta; em detalhe em perf-alocacao.cjs). A mediana de
//   cada repetição também é impressa: a diferença entre elas é o tamanho do ruído.
//   Cada passada termina com uma "régua" (trabalho fixo): se ela muda, a máquina mudou, não o jogo.
//
//   As chamadas de desenho do WebGL (`drawElements` etc.) ficam vazias (sem `--com-desenho`): o three.js ainda
//   percorre a cena, ordena, envia uniformes e sobe os buffers, mas o rasterizador por software não recebe
//   triângulo. `render` aqui é só o lado JavaScript do desenho; o custo de GPU NÃO está em lugar nenhum.
//
//   Um dedo fica encostado na tela (toque real via CDP) e `input.intent()` roda a cada passo, como com gente;
//   o comando que vale é o do robô, cujo custo é medido à parte e descontado do quadro.
//
//   `--taxas 4,6` liga `Emulation.setCPUThrottlingRate`: aproximação GROSSEIRA de CPU lenta (o Chromium
//   interrompe o fio e o faz esperar). Não imita cache, memória, nem o JIT do Safari. Com a máquina cheia o
//   fator efetivo sai menor que o nominal; por isso o resultado traz as duas coisas: o medido com o regulador
//   (e o fator efetivo) e a projeção nominal (1× medido × taxa), que é conta, não medição.
//
// Nada aqui é quadro por segundo de aparelho.
const os = require('node:os');
const L = require('./perf-_lib.cjs');

const PRAIAS = L.arg('praias', 'arpoador,cacimba,itauna').split(',');
const NIVEIS = L.arg('niveis', 'baixo,medio,alto').split(',');
const TAXAS = L.arg('taxas', '1,4,6').split(',').map(Number);
const QUADROS = +L.arg('quadros', 900);
const QUADROS_TAXA = +L.arg('quadros-taxa', 600);
const COM_DESENHO = L.flag('com-desenho');
const SEMENTE = +L.arg('semente', 20261224);
const REMENDO = L.arg('remendo', null);
const PACOTE = REMENDO ? require('node:path').join(L.SAIDA, 'min-remendo', 'game.js') : null;
const REP = +L.arg('rep', 5);              // repetições da passada "partes" a 1×, na mesma onda; fica o MENOR tempo de cada quadro
const AQUECE = 120;                       // 2 s de onda antes de contar (decolagem + aquecimento do JIT)

/** Roda dentro da página: embrulha os subsistemas com marcas de rastreamento. */
function instrumentar(comDesenho) {
  const g = window.__game, v = g.view.raw;
  if (window.__perf) return;
  const P = window.__perf = { on: false, inWave: 0 };
  const ts = console.timeStamp.bind(console);
  const wrap = (obj, name, key) => {
    const orig = obj && obj[name];
    if (typeof orig !== 'function' || orig.__perf) return false;
    const B = key + '<', E = key + '>';
    const w = function () { if (!P.on) return orig.apply(this, arguments); ts(B); try { return orig.apply(this, arguments); } finally { ts(E); } };
    w.__perf = true; obj[name] = w; return true;
  };
  wrap(g, '_step', 'passo');                                        // um passo inteiro: robô/entrada + Ride.step + placar + eventos
  wrap(Object.getPrototypeOf(g.run.ride), 'step', 'sim');           // Ride.step: física + manobras + pontuação
  wrap(g, '_drain', 'eventos');                                     // eventos da simulação → partículas, som, HUD, vibração
  wrap(g.ui.hud, 'update', 'hud');
  wrap(g.audio, 'frame', 'audio');
  wrap(v.governor, 'frame', 'governador');
  wrap(v, 'advance', 'advance');
  wrap(v, 'render', 'render');
  wrap(v.mesh, 'update', 'malha');
  wrap(v.rig, 'update', 'camera');
  wrap(v.effects, 'updateWave', 'emissores');
  wrap(v.effects, 'updateSurfer', 'emissores');
  wrap(v.trail, 'update', 'rastro');
  wrap(v.particles, 'flush', 'flush');
  wrap(v, '_tickScenery', 'cenario');
  P.temSurfista = !!(v.surfer && wrap(v.surfer, 'update', 'surfista'));
  if (!comDesenho) {
    const gl = v.renderer.getContext();
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[k] = function () {};
  }
  P.botar = () => {
    const fn = g.bots('variado');
    g.autopilot = (st, ride) => {
      if (P.on) { ts('entrada<'); g.input.intent(); ts('entrada>'); ts('robo<'); const r = fn(st, ride); ts('robo>'); return r; }
      g.input.intent();
      return fn(st, ride);
    };
  };
  // custo de uma marca: 4000 marcas seguidas; só as últimas 1000 contam (laço já otimizado pelo JIT)
  P.calibrar = () => { for (let i = 0; i < 3000; i++) ts('n'); ts('C<'); for (let i = 0; i < 1000; i++) ts('n'); ts('C>'); };
  // régua: trabalho fixo (2 milhões de raízes). Se o tempo de CPU dela mudar de uma passada para outra, o
  // relógio do fio está sendo inflado pela máquina (núcleo dividido, VM sem processador) e a passada é suspeita.
  P.regua = () => { for (let k = 0; k < 7; k++) { ts('R<'); let s = 0; for (let i = 0; i < 2e6; i++) s += Math.sqrt(i); ts('R>'); if (s < 0) throw 0; } };
}

/** Roda dentro da página: `n` quadros de 1/60 s com marca de início/fim. Quadro em que a onda acaba leva a marca 'X'. */
function rodar([n, marcar]) {
  const g = window.__game, P = window.__perf, ts = console.timeStamp.bind(console);
  let feitos = 0, ondas = 0, guard = 0;
  while (feitos < n && guard++ < 100000) {
    if (g.state !== 'surf') {
      g.action('outra-onda'); g.loop.stop(); P.botar(); g._acc = 0; P.inWave = 0; ondas++;
      if (g.state !== 'surf') throw new Error('não voltou para a onda: ' + g.state);
    }
    if (marcar) ts('Q<');
    g.manualFrame(1 / 60);
    if (marcar) { ts('Q>'); if (g.state !== 'surf') ts('X'); }
    P.inWave++;
    if (g.state === 'surf') feitos++;      // o quadro que monta a tela de resultado fica de fora (medido em perf-carga)
  }
  return { feitos, ondas, t: g.run && g.run.ride.state.t };
}

/** Marcas do rastro → quadros com tempo total e por subsistema (ms de CPU do fio). */
function quadrosDoRastro(evs) {
  const { marcas, gcs } = L.linhaDoTempo(evs);
  // custo de uma marca, medido na própria passada
  const iC = marcas.findIndex((x) => x.m === 'C<'), jC = marcas.findIndex((x) => x.m === 'C>');
  const c = iC >= 0 && jC > iC ? (marcas[jC].t - marcas[iC].t) / (jC - iC) : 0;
  const reguas = [];
  for (let i = 0; i + 1 < marcas.length; i++) if (marcas[i].m === 'R<' && marcas[i + 1].m === 'R>') reguas.push(marcas[i + 1].t - marcas[i].t);
  const regua = reguas.length ? L.pct(reguas, 0.5) : NaN;
  const quadros = [];
  let q = null, pilha = [];
  for (let i = 0; i < marcas.length; i++) {
    const { m, t, w } = marcas[i];
    if (m === 'Q<') { q = { t0: t, w0: w, partes: {}, n: 0 }; pilha = []; continue; }
    if (!q) continue;
    if (m === 'Q>') {
      if (pilha.length) throw new Error('marcas desencontradas no quadro ' + quadros.length);
      q.total = Math.max(0, t - q.t0 - (q.n + 1) * c); q.parede = w - q.w0; q.t1 = t;
      q.valido = !(marcas[i + 1] && marcas[i + 1].m === 'X');
      quadros.push(q); q = null; continue;
    }
    q.n++;
    const key = m.slice(0, -1);
    if (m.endsWith('<')) { pilha.push({ key, t, n: q.n }); continue; }
    const a = pilha.pop();
    if (!a || a.key !== key) throw new Error(`marca ${m} sem par no quadro ${quadros.length}`);
    const dentro = q.n - a.n - 1;                                  // marcas emitidas dentro do intervalo
    q.partes[key] = (q.partes[key] || 0) + Math.max(0, t - a.t - (dentro + 1) * c);
  }
  // coletas de lixo por quadro
  let k = 0;
  for (const fr of quadros) {
    fr.gc = 0; fr.gcN = 0;
    while (k < gcs.length && gcs[k].t < fr.t0) k++;
    for (let j = k; j < gcs.length && gcs[j].t <= fr.t1; j++) { fr.gc += gcs[j].td; fr.gcN++; }
  }
  return { quadros: quadros.filter((x) => x.valido), custoMarcaUs: c * 1000, gcs, regua };
}

const serie = (qs, fn) => qs.map(fn);

async function medirConfig(praia, nivel) {
  const { browser, page, cdp, erros, toque } = await L.abrir(PACOTE ? { pacote: PACOTE } : {});
  const out = { praia, nivel, passadas: [], erros };
  try {
    const info = await L.entrarNaOnda(page, { praia, nivel, semente: SEMENTE });
    out.info = info;
    await page.evaluate(instrumentar, COM_DESENHO);
    await toque('touchStart', [[250, 240]]);
    await toque('touchMove', [[290, 215]]);
    const umaPassada = async (taxa, modo, alvo) => {
      // mesma onda de novo: mesma semente, mesma contagem
      const inf2 = await L.entrarNaOnda(page, { praia, nivel, semente: SEMENTE, tocar: false });
      if (Math.abs(inf2.dur - info.dur) > 1e-9) throw new Error(`onda diferente ao repetir (${inf2.dur} vs ${info.dur})`);
      await page.evaluate(() => { const P = window.__perf, g = window.__game; P.botar(); g._acc = 0; P.inWave = 0; P.on = false; });
      await page.evaluate(rodar, [AQUECE, false]);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: taxa });
      const utc = L.utc(), carga0 = L.carga()[0];
      const { r, evs } = await L.comRastro(cdp, async () => {
        await page.evaluate((on) => { window.__perf.on = on; }, modo === 'partes');
        let feitos = 0, ondas = 0;
        while (feitos < alvo) { const x = await page.evaluate(rodar, [Math.min(150, alvo - feitos), true]); feitos += x.feitos; ondas += x.ondas; }
        await page.evaluate(() => { window.__perf.on = false; window.__perf.calibrar(); window.__perf.regua(); });
        return { feitos, ondas };
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const st = await page.evaluate(() => ({ s: window.__game.view.raw.stats(), progs: window.__game.view.raw.renderer.info.programs.length, mem: { ...window.__game.view.raw.renderer.info.memory } }));
      if (st.s.nivel !== nivel) throw new Error(`nível mudou durante a medição: pedido ${nivel}, ficou ${st.s.nivel}`);
      const x = quadrosDoRastro(evs);
      if (x.quadros.length < alvo) throw new Error(`rastro incompleto: ${x.quadros.length} de ${alvo} quadros`);
      return { ...x, utc, carga: [carga0, L.carga()[0]], ondas: 1 + r.ondas, st };
    };
    // aquecimento: 10 s de jogo numa onda descartada, em pedaços com pausa — o V8 otimiza em fios de fundo e,
    // com a máquina cheia, o código rápido demora a chegar. Medir antes disso mede o interpretador.
    await page.evaluate(() => { const P = window.__perf; P.botar(); window.__game._acc = 0; P.on = true; });
    for (let k = 0; k < 6; k++) { await page.evaluate(rodar, [100, true]); await page.waitForTimeout(400); }
    await page.evaluate(() => { const P = window.__perf; P.on = false; for (let k = 0; k < 3; k++) { P.calibrar(); P.regua(); } });
    await page.waitForTimeout(800);
    const CHAVES = ['sim', 'entrada', 'robo', 'eventos', 'passo', 'hud', 'audio', 'governador', 'advance', 'malha', 'surfista', 'camera', 'emissores', 'rastro', 'cenario', 'flush', 'render'];
    for (const taxa of TAXAS) {
      for (const modo of (taxa === 1 ? ['total', 'partes'] : ['total'])) {
        const alvo = taxa === 1 ? QUADROS : QUADROS_TAXA;
        const reps = [];
        const nRep = taxa === 1 && modo === 'partes' ? REP : 1;
        for (let k = 0; k < nRep; k++) reps.push(await umaPassada(taxa, modo, alvo));
        const n = Math.min(...reps.map((x) => x.quadros.length));
        const menor = (fn) => Array.from({ length: n }, (_, i) => Math.min(...reps.map((x) => fn(x.quadros[i]))));
        const u = reps[reps.length - 1];
        const p = { taxa, modo, utc: reps[0].utc, carga: [reps[0].carga[0], u.carga[1]], quadros: n, ondas: u.ondas, reps: reps.length, custoMarcaUs: u.custoMarcaUs, stats: u.st.s, progs: u.st.progs, mem: u.st.mem };
        const robo = (q) => q.partes.robo || 0;
        const tot = (q) => q.total - (modo === 'partes' ? robo(q) : 0);
        p.reguaPorRep = reps.map((x) => +x.regua.toFixed(3));
        p.medianaPorRep = reps.map((x) => +L.pct(x.quadros.map(tot), 0.5).toFixed(3));
        p.p99PorRep = reps.map((x) => +L.pct(x.quadros.map(tot), 0.99).toFixed(3));
        p.total = L.resumo(menor(tot));
        p.parede = L.resumo(reps[0].quadros.map((q) => q.parede));
        const gcs = reps[0].gcs, q0 = reps[0].quadros;
        p.gc = { menores: gcs.filter((x) => x.tipo === 'MinorGC').length, maiores: gcs.filter((x) => x.tipo === 'MajorGC').length, msPorColeta: L.resumo(gcs.map((x) => x.td)), quadrosComColeta: q0.filter((q) => q.gcN).length, msNoPiorQuadro: Math.max(0, ...q0.map((q) => q.gc)) };
        p.serieTotal = menor(tot).map((x) => +x.toFixed(3));
        p.serieTotalRep0 = q0.map((q) => +tot(q).toFixed(3));
        p.serieGcRep0 = q0.map((q) => +q.gc.toFixed(3));
        if (modo === 'partes') {
          const S = {};
          for (const k of CHAVES) S[k] = menor((q) => q.partes[k] || 0);
          S['app (resto do passo)'] = menor((q) => Math.max(0, (q.partes.passo || 0) - (q.partes.sim || 0) - robo(q) - (q.partes.entrada || 0) - (q.partes.eventos || 0)));
          S['advance: resto'] = menor((q) => Math.max(0, (q.partes.advance || 0) - ['malha', 'surfista', 'camera', 'emissores', 'rastro', 'cenario', 'flush'].reduce((a, k) => a + (q.partes[k] || 0), 0)));
          S['quadro sem render'] = menor((q) => q.total - robo(q) - (q.partes.render || 0));
          p.partes = {}; for (const k of Object.keys(S)) p.partes[k] = L.resumo(S[k]);
        }
        out.passadas.push(p);
      }
    }
    await toque('touchEnd', []);
  } finally { await browser.close(); }
  return out;
}

function imprimir(c) {
  const um = c.passadas.find((p) => p.taxa === 1 && p.modo === 'total');
  const pt = c.passadas.find((p) => p.modo === 'partes');
  console.log(`\n## ${c.praia} · ${c.nivel}   (onda de ${L.f(c.info.dur, 1)} s, H0 ${L.f(c.info.H0)} m; malha ${um.stats.colunas}×${um.stats.faixas} = ${um.stats.vertices} vértices; ${um.stats.triangulos} triângulos, ${um.stats.drawCalls} chamadas de desenho, ${um.progs} programas, ${um.mem.geometries} geometrias, ${um.mem.textures} texturas)`);
  console.log('ms de CPU do fio principal                 mediana     p95     p99     máx   média');
  const lin = (nome, x) => console.log(`${nome.padEnd(40)} ${L.f(x.med, 3).padStart(8)} ${L.f(x.p95, 3).padStart(7)} ${L.f(x.p99, 3).padStart(7)} ${L.f(x.max, 2).padStart(7)} ${L.f(x.media, 3).padStart(7)}`);
  for (const p of c.passadas) {
    if (p.modo === 'total') {
      const nome = p.taxa === 1 ? `QUADRO 1× 1 passada, com robô (${p.utc.slice(11)})` : `QUADRO com regulador ${p.taxa}× (${p.utc.slice(11)})`;
      lin(nome, p.total);
      if (p.reps > 1) console.log(`   menor de ${p.reps} repetições por quadro · mediana de cada repetição: ${p.medianaPorRep.map((x) => L.f(x)).join(' / ')} · p99 de cada: ${p.p99PorRep.map((x) => L.f(x)).join(' / ')}`);
      console.log(`   régua (trabalho fixo): ${p.reguaPorRep.map((x) => L.f(x)).join(' / ')} ms`);
      if (p.taxa !== 1) {
        const base = pt ? pt.total : um.total, reguaBase = pt ? Math.min(...pt.reguaPorRep) : um.reguaPorRep[0];
        p.fatorEfetivo = p.reguaPorRep[0] / reguaBase;
        console.log(`   fator efetivo do regulador pela régua: ${L.f(p.fatorEfetivo)}× (nominal ${p.taxa}×) · PROJEÇÃO NOMINAL (conta: 1× medido × ${p.taxa}): mediana ${L.f(base.med * p.taxa)}  p95 ${L.f(base.p95 * p.taxa)}  p99 ${L.f(base.p99 * p.taxa)} ms`);
      }
      console.log(`   parede/fio (carga da máquina): ${L.f(p.parede.med / p.total.med, 1)}× · carga ${p.carga[0]}→${p.carga[1]} · coletas de lixo: ${p.gc.menores} menores + ${p.gc.maiores} maiores em ${p.quadros} quadros (${L.f(p.gc.msPorColeta.med, 2)} ms medianos, ${L.f(p.gc.msPorColeta.max, 2)} máx; pior quadro +${L.f(p.gc.msNoPiorQuadro, 2)} ms)`);
    } else {
      lin(`QUADRO 1× sem robô [partes] (${p.utc.slice(11)})`, p.total);
      if (p.reps > 1) console.log(`   menor de ${p.reps} repetições por quadro e por subsistema · mediana de cada repetição: ${p.medianaPorRep.map((x) => L.f(x)).join(' / ')}`);
      for (const k of ['quadro sem render', 'sim', 'entrada', 'eventos', 'app (resto do passo)', 'hud', 'audio', 'governador', 'advance', 'malha', 'surfista', 'camera', 'emissores', 'rastro', 'cenario', 'flush', 'advance: resto', 'render', 'robo']) lin('  ' + k, p.partes[k]);
      console.log(`   custo de uma marca: ${L.f(p.custoMarcaUs, 2)} µs (descontado)`);
    }
  }
  if (c.erros.length) console.log('erros de página:', c.erros);
}

(async () => {
  const build = L.idDoBuild();
  const maquina = { cpu: os.cpus()[0].model, nucleos: os.cpus().length };
  if (REMENDO) console.log('# ' + require('node:child_process').execFileSync('node', [require('node:path').join(L.RAIZ, 'tools', 'perf', 'pacote-legivel.mjs'), '--min', '--remendo', REMENDO, '--out', PACOTE]).toString().trim());
  console.log(`# perf-cpu  ${L.utc()}  commit ${build && build.commit}${build && build.arquivosForaDoCommit ? ' +' + build.arquivosForaDoCommit + ' arquivo(s) fora do commit' : ''}  pacote ${build && build.sha1} (${build && build.bytes} B)  ${maquina.cpu} ×${maquina.nucleos}  carga ${L.carga()}${COM_DESENHO ? '  COM desenho' : ''}`);
  const todos = [];
  const nome = L.arg('saida', REMENDO ? 'cpu-remendo.json' : 'cpu.json');
  for (const praia of PRAIAS) for (const nivel of NIVEIS) {
    let c;
    try { c = await medirConfig(praia, nivel); } catch (e) { console.log(`\nFALHOU ${praia}/${nivel}: ${e.message}`); todos.push({ praia, nivel, falhou: e.message }); continue; }
    todos.push(c); imprimir(c);
    L.salvar(nome, { build, maquina, geradoEm: L.utc(), comDesenho: COM_DESENHO, semente: SEMENTE, remendo: REMENDO, configs: todos });
  }
  console.log('\nsalvo em', L.salvar(nome, { build, maquina, geradoEm: L.utc(), comDesenho: COM_DESENHO, semente: SEMENTE, remendo: REMENDO, configs: todos }));
  if (todos.some((c) => c.falhou)) process.exitCode = 1;
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
