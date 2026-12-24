// Custo do que o NAVEGADOR faz no fio principal depois do JavaScript de cada quadro: recálculo de estilo,
// layout, pré-pintura, pintura (gravação) e entrega ao compositor — é o preço de o HUD ser DOM por cima do canvas.
// O item 1 (perf-cpu.cjs) mede só o JavaScript do quadro; isto aqui é o resto do fio principal.
//   node tests/e2e/perf-hud.cjs [--praia arpoador] [--nivel medio] [--segundos 12] [--porta 5193]
// Um quadro de jogo de 1/60 s por requestAnimationFrame (`game.manualFrame`), onda de robô: o HUD muda de um
// quadro para o outro o que mudaria a 60 quadros por segundo. Relógio de CPU do fio (tdur do rastro),
// agrupado por quadro (do disparo de um rAF ao seguinte). O desenho 3D é por software neste navegador, mas o
// trabalho medido aqui (estilo, layout, pintura do DOM) é CPU do fio principal e não depende da GPU.
// A rasterização e a composição (outros fios/processo de GPU) NÃO são medidas: no aparelho são trabalho de GPU.
const L = require('./perf-_lib.cjs');

const ETAPAS = {
  UpdateLayoutTree: 'estilo', ScheduleStyleRecalculation: null, Layout: 'layout', PrePaint: 'pré-pintura', Paint: 'pintura (gravação)',
  Layerize: 'camadas', Commit: 'entrega ao compositor', UpdateLayer: 'camadas', HitTest: 'teste de toque',
};

(async () => {
  const praia = L.arg('praia', 'arpoador'), nivel = L.arg('nivel', 'medio'), segundos = +L.arg('segundos', 12);
  const build = L.idDoBuild();
  console.log(`# perf-hud  ${L.utc()}  commit ${build && build.commit}  pacote ${build && build.sha1}`);
  const { browser, page, cdp, erros } = await L.abrir();
  const out = { build, geradoEm: L.utc(), praia, nivel, casos: [] };
  try {
    const caso = async (nome, preparar) => {
      await L.entrarNaOnda(page, { praia, nivel, bot: 'variado', semente: 12345 });
      if (preparar) await page.evaluate(preparar);
      // um quadro de jogo de 1/60 s por requestAnimationFrame, seja qual for o ritmo deste navegador: o HUD muda
      // de um quadro para o outro exatamente o que mudaria a 60 quadros por segundo
      await page.evaluate(() => {
        const g = window.__game; window.__hudRoda = true;
        const tick = () => { if (!window.__hudRoda) return; if (g.state === 'surf') g.manualFrame(1 / 60); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      await page.waitForTimeout(2500);
      const { evs } = await comRastro(cdp, () => page.waitForTimeout(segundos * 1000));
      const estado = await page.evaluate(() => ({ estado: window.__game.state, nos: document.querySelectorAll('#ui *').length }));
      const quadros = evs.filter((e) => e.name === 'FireAnimationFrame').sort((a, b) => a.ts - b.ts);
      if (quadros.length < 10) throw new Error('rastro sem quadros');
      const fio = quadros[0].pid + ':' + quadros[0].tid;
      const doFio = (e) => e.pid + ':' + e.tid === fio && e.ph === 'X' && typeof e.tdur === 'number';
      const porQuadro = quadros.map(() => ({ js: 0, total: 0 }));
      const porEtapa = {}, vezes = {};
      let k = 0;
      for (const e of evs.filter(doFio).sort((a, b) => a.ts - b.ts)) {
        while (k + 1 < quadros.length && quadros[k + 1].ts <= e.ts) k++;
        if (e.ts < quadros[0].ts) continue;
        if (e.name === 'FireAnimationFrame') { porQuadro[k].js += e.tdur / 1000; continue; }
        const etapa = ETAPAS[e.name]; if (!etapa) continue;
        porQuadro[k][etapa] = (porQuadro[k][etapa] || 0) + e.tdur / 1000; porQuadro[k].total += e.tdur / 1000;
        porEtapa[etapa] = (porEtapa[etapa] || 0) + e.tdur / 1000; vezes[etapa] = (vezes[etapa] || 0) + 1;
      }
      const q = porQuadro.slice(1, -1), n = q.length;
      const r = { nome, quadros: n, ...estado, navegador: L.resumo(q.map((x) => x.total)), js: L.resumo(q.map((x) => x.js)), etapas: {} };
      for (const [et, ms] of Object.entries(porEtapa)) r.etapas[et] = { msPorQuadro: ms / quadros.length, vezesPorQuadro: vezes[et] / quadros.length, ...L.resumo(q.map((x) => x[et] || 0)) };
      out.casos.push(r);
      console.log(`\n## ${nome}  (${n} quadros, estado ${estado.estado}, ${estado.nos} nós na interface)`);
      console.log('ms de CPU do fio principal por quadro          | mediana |   p95 |   p99 |   máx | média | vezes por quadro');
      const linha = (rot, s, v) => console.log(`${rot.padEnd(46)} | ${L.f(s.med, 3).padStart(7)} | ${L.f(s.p95, 3).padStart(5)} | ${L.f(s.p99, 3).padStart(5)} | ${L.f(s.max, 2).padStart(5)} | ${L.f(s.media, 3).padStart(5)} | ${v == null ? '' : L.f(v, 2)}`);
      linha('JavaScript do quadro (callback do rAF)', r.js);
      linha('NAVEGADOR depois do JavaScript (soma)', r.navegador);
      for (const [et, s] of Object.entries(r.etapas).sort((a, b) => b[1].msPorQuadro - a[1].msPorQuadro)) linha('  ' + et, s, s.vezesPorQuadro);
      await page.evaluate(() => { window.__hudRoda = false; });
      await page.waitForTimeout(200);
      return r;
    };
    const comRastro = (cdp, fn) => L.comRastro(cdp, fn, { filtro: (e) => e.name === 'FireAnimationFrame' || e.name in ETAPAS });
    const a = await caso('surfando, HUD ligado (como no jogo)');
    const b = await caso('surfando, HUD escondido (#ui com display: none) — referência', () => { document.querySelector('#ui').style.display = 'none'; });
    await page.evaluate(() => { document.querySelector('#ui').style.display = ''; });
    out.custoDoHud = { mediana: a.navegador.med - b.navegador.med, p95: a.navegador.p95 - b.navegador.p95 };
    console.log(`\nCusto do HUD em DOM no fio principal (com − sem): ${L.f(out.custoDoHud.mediana, 3)} ms por quadro na mediana, ${L.f(out.custoDoHud.p95, 3)} no p95`);
    console.log('(rasterização e composição do HUD por cima do canvas não entram: são de outros fios e, no aparelho, da GPU)');
    if (erros.length) console.log('ERROS DE PÁGINA:', erros.join(' | '));
  } finally { await browser.close(); }
  console.log('\nsalvo em', L.salvar(L.arg('saida', 'hud.json'), out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
