// Alocação e coleta de lixo no laço do jogo.
//   node tests/e2e/perf-alocacao.cjs [--praia arpoador] [--niveis baixo,medio,alto] [--quadros 600]
//                                    [--remendo tools/perf/remendos/x.mjs] [--saida alocacao.json] [--porta 5193]
//
// Para cada nível, numa onda de robô (`variado`), em regime (depois de 5 s de aquecimento):
//   1. BYTES POR QUADRO, por dois caminhos independentes:
//      a) perfil de alocação por amostragem do V8 (CDP HeapProfiler.startSampling, contando também o que as
//         coletas já levaram) — dá o total E quem alocou;
//      b) coletas menores no rastro do Chromium: soma de (heap antes − heap depois) de cada MinorGC.
//   2. QUEM ALOCA: funções com mais bytes por quadro. Para ter nome de função, a página carrega um pacote
//      LEGÍVEL (tools/perf/pacote-legivel.mjs: mesmas opções do build de produção, sem minificar).
//   3. PAUSAS: quantas coletas por quadro e quanto dura cada uma (ms de CPU do fio principal).
//
// As chamadas de desenho do WebGL ficam vazias (o resto do three.js roda): rasterizar por software não
// muda quanto o JavaScript aloca.
//
// --remendo: mede um pacote com uma correção de rascunho aplicada em memória (src/ não é tocado), para provar
// o ganho de uma mudança proposta no relatório.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const L = require('./perf-_lib.cjs');

const PRAIA = L.arg('praia', 'arpoador');
const NIVEIS = L.arg('niveis', 'baixo,medio,alto').split(',');
const QUADROS = +L.arg('quadros', 600);
const REMENDO = L.arg('remendo', null);
const SEMENTE = 20261224;
const PACOTE = path.join(L.SAIDA, REMENDO ? 'legivel-remendo' : 'legivel', 'game.js');

function preparar() {
  const g = window.__game, v = g.view.raw;
  const gl = v.renderer.getContext();
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[k] = function () {};
  const fn = g.bots('variado');
  window.__botar = () => { g.autopilot = (st, ride) => { g.input.intent(); return fn(st, ride); }; };
  window.__botar();
  window.__rodar = (n, marcar) => {
    let feitos = 0, guard = 0;
    while (feitos < n && guard++ < 100000) {
      if (g.state !== 'surf') { g.action('outra-onda'); g.loop.stop(); window.__botar(); g._acc = 0; if (g.state !== 'surf') throw new Error('não voltou para a onda'); }
      if (marcar) console.timeStamp('Q<');
      g.manualFrame(1 / 60);
      if (marcar) console.timeStamp('Q>');
      if (g.state === 'surf') feitos++;
    }
    return feitos;
  };
}

/** Linhas `// src/...` do pacote legível → de que arquivo é cada linha. */
function mapaDeArquivos(pacote) {
  const linhas = fs.readFileSync(pacote, 'utf8').split('\n');
  const marcos = [];
  linhas.forEach((l, i) => { const m = /^\/\/ (src\/\S+|node_modules\/\S+)/.exec(l); if (m) marcos.push([i, m[1]]); });
  return (linha) => { let a = 0, b = marcos.length - 1, r = '?'; while (a <= b) { const m = (a + b) >> 1; if (marcos[m][0] <= linha) { r = marcos[m][1]; a = m + 1; } else b = m - 1; } return r.replace(/^node_modules\/(three)\/.*/, 'three.js'); };
}

async function medir(nivel, arquivoDe) {
  const { browser, page, cdp, erros, toque } = await L.abrir({ pacote: PACOTE });
  try {
    const info = await L.entrarNaOnda(page, { praia: PRAIA, nivel, semente: SEMENTE });
    await page.evaluate(preparar);
    await toque('touchStart', [[250, 240]]); await toque('touchMove', [[290, 215]]);
    for (let k = 0; k < 3; k++) { await page.evaluate(() => window.__rodar(100, false)); await page.waitForTimeout(300); }
    // mesma onda desde o começo
    await L.entrarNaOnda(page, { praia: PRAIA, nivel, semente: SEMENTE, tocar: false });
    await page.evaluate(() => { window.__botar(); window.__game._acc = 0; window.__rodar(120, false); });
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.collectGarbage');
    const utc = L.utc();
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    const { evs } = await L.comRastro(cdp, async () => {
      let f = 0; while (f < QUADROS) f += await page.evaluate((n) => window.__rodar(n, true), Math.min(150, QUADROS - f));
    });
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const st = await page.evaluate(() => window.__game.view.raw.stats());
    if (st.nivel !== nivel) throw new Error(`nível mudou: ${st.nivel}`);

    // a) perfil por amostragem
    const porFn = new Map(); let total = 0;
    const porArquivo = new Map();
    (function anda(n, pilha) {
      const cf = n.callFrame, arq = cf.url && /game\.js/.test(cf.url) ? arquivoDe(cf.lineNumber) : (cf.url ? cf.url : '(nativo)');
      const nome = `${cf.functionName || '(anônima)'} — ${arq}`;
      const p2 = cf.functionName || cf.url ? [...pilha, nome] : pilha;
      if (n.selfSize) {
        total += n.selfSize;
        const k = `${nome}:${cf.lineNumber + 1}`;
        const x = porFn.get(k) || { fn: cf.functionName || '(anônima)', arquivo: arq, linhaNoPacote: cf.lineNumber + 1, bytes: 0, pilha: null, maior: 0 };
        x.bytes += n.selfSize; if (n.selfSize > x.maior) { x.maior = n.selfSize; x.pilha = p2.slice(-5, -1); }
        porFn.set(k, x);
        // dono = primeiro quadro da pilha (de dentro para fora) que é código do jogo (src/), não three nem nativo
        const dono = [...p2].reverse().find((s) => / — src\//.test(s)) || nome;
        porArquivo.set(dono, (porArquivo.get(dono) || 0) + n.selfSize);
      }
      for (const c of n.children || []) anda(c, p2);
    })(profile.head, []);
    const topo = [...porFn.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 14).map((x) => ({ ...x, bytesPorQuadro: Math.round(x.bytes / QUADROS), pct: +(100 * x.bytes / total).toFixed(1) }));
    const donos = [...porArquivo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, b]) => ({ quem: k, bytesPorQuadro: Math.round(b / QUADROS), pct: +(100 * b / total).toFixed(1) }));

    // b) coletas no rastro
    const { marcas, gcs } = L.linhaDoTempo(evs);
    const t0 = marcas.find((m) => m.m === 'Q<').t, t1 = [...marcas].reverse().find((m) => m.m === 'Q>').t;
    const dentro = gcs.filter((x) => x.t >= t0 && x.t <= t1);
    const menores = dentro.filter((x) => x.tipo === 'MinorGC'), maiores = dentro.filter((x) => x.tipo === 'MajorGC');
    const liberado = menores.reduce((s, x) => s + Math.max(0, (x.antes || 0) - (x.depois || 0)), 0);
    // bytes entre a 1ª e a última coleta menor ÷ quadros entre elas (não conta o que ainda não foi coletado)
    let bytesPorQuadroGc = null;
    if (menores.length >= 3) {
      const qs = []; for (let i = 0; i + 1 < marcas.length; i++) if (marcas[i].m === 'Q<') qs.push(marcas[i].t);
      const a = menores[0], b = menores[menores.length - 1];
      const nq = qs.filter((t) => t > a.t && t <= b.t).length;
      const lib = menores.slice(1).reduce((s, x) => s + Math.max(0, (x.antes || 0) - (x.depois || 0)), 0);
      bytesPorQuadroGc = nq ? Math.round(lib / nq) : null;
    }
    return {
      nivel, utc, vertices: st.vertices, malha: `${st.colunas}×${st.faixas}`, quadros: QUADROS, dur: info.dur,
      amostragem: { bytesPorQuadro: Math.round(total / QUADROS), total },
      coletas: { menores: menores.length, maiores: maiores.length, quadrosPorColeta: menores.length ? +(QUADROS / menores.length).toFixed(1) : null, bytesPorColeta: menores.length ? Math.round(liberado / menores.length) : null, bytesPorQuadro: bytesPorQuadroGc, pausaMs: L.resumo(menores.map((x) => x.td)), pausaMaiorMs: L.resumo(maiores.map((x) => x.td)) },
      topo, donos, erros,
    };
  } finally { await browser.close(); }
}

(async () => {
  const build = L.idDoBuild();
  const argsPacote = [path.join(L.RAIZ, 'tools', 'perf', 'pacote-legivel.mjs'), '--out', PACOTE];
  if (REMENDO) argsPacote.push('--remendo', REMENDO);
  console.log(`# perf-alocacao  ${L.utc()}  commit ${build && build.commit}${build && build.arquivosForaDoCommit ? ' +' + build.arquivosForaDoCommit : ''}  ${execFileSync('node', argsPacote).toString().trim()}`);
  const arquivoDe = mapaDeArquivos(PACOTE);
  const out = { build, geradoEm: L.utc(), praia: PRAIA, remendo: REMENDO, niveis: [] };
  const nome = L.arg('saida', REMENDO ? 'alocacao-remendo.json' : 'alocacao.json');
  for (const nivel of NIVEIS) {
    const r = await medir(nivel, arquivoDe);
    out.niveis.push(r);
    console.log(`\n## ${PRAIA} · ${nivel} (${r.utc}; malha ${r.malha} = ${r.vertices} vértices; ${r.quadros} quadros)`);
    console.log(`alocação por quadro: ${L.f(r.amostragem.bytesPorQuadro / 1024, 1)} kB (perfil por amostragem) · ${r.coletas.bytesPorQuadro == null ? '–' : L.f(r.coletas.bytesPorQuadro / 1024, 1) + ' kB'} (coletas no rastro)  = ${L.f(r.amostragem.bytesPorQuadro * 60 / 1048576, 1)} MB por segundo a 60 quadros`);
    console.log(`coletas menores: ${r.coletas.menores} em ${r.quadros} quadros (uma a cada ${r.coletas.quadrosPorColeta} quadros, ${L.f((r.coletas.bytesPorColeta || 0) / 1024, 0)} kB cada) · pausa ${L.f(r.coletas.pausaMs.med, 2)} ms mediana, ${L.f(r.coletas.pausaMs.p95, 2)} p95, ${L.f(r.coletas.pausaMs.max, 2)} máx · coletas maiores: ${r.coletas.maiores}${r.coletas.maiores ? ' (' + L.f(r.coletas.pausaMaiorMs.max, 2) + ' ms a maior)' : ''}`);
    console.log('quem aloca (função que fez a alocação):');
    for (const x of r.topo.slice(0, 10)) console.log(`  ${String(x.bytesPorQuadro).padStart(8)} B/quadro ${String(x.pct).padStart(5)}%  ${x.fn} — ${x.arquivo} (pacote legível, linha ${x.linhaNoPacote})${x.pilha && x.pilha.length ? '  ← ' + x.pilha.reverse().map((s) => s.split(' — ')[0]).join(' ← ') : ''}`);
    console.log('por dono (código do jogo mais próximo na pilha):');
    for (const x of r.donos.slice(0, 7)) console.log(`  ${String(x.bytesPorQuadro).padStart(8)} B/quadro ${String(x.pct).padStart(5)}%  ${x.quem}`);
    L.salvar(nome, out);
  }
  console.log('\nsalvo em', L.salvar(nome, out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
