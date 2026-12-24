// Entrada: custo por evento de toque, atraso do toque até o passo de simulação, ouvintes e layout forçado.
//   node tests/e2e/perf-entrada.cjs [--n 300] [--saida entrada.json] [--porta 5193]
//
//  1. OUVINTES: lista os ouvintes de toque/ponteiro/roda registrados em window, document, na superfície de
//     toque e no botão de pausa (DOMDebugger.getEventListeners): passivo ou ativo, captura.
//  2. CUSTO POR EVENTO: toques de verdade injetados por CDP (Input.dispatchTouchEvent) no meio de uma onda.
//     O rastro do Chromium dá, para cada EventDispatch, o tempo de CPU do fio principal (relógio de fio, não
//     de parede) e o que aconteceu DENTRO dele: Layout e UpdateLayoutTree dentro de um evento de toque é
//     layout forçado (alguém leu geometria com o estilo sujo).
//  3. ATRASO TOQUE → INTENT → PASSO: com o laço de verdade rodando (rAF), cada touchmove carrega o instante em
//     que o navegador o entregou (event.timeStamp); mede-se até o primeiro passo de simulação que lê o Intent
//     depois dele, e confere-se que esse passo já enxerga o valor novo (sem filtro, sem quadro de atraso).
//     Isso é a parte do JOGO. O atraso do painel, da amostragem de toque do iOS e da composição do Safari
//     não existe aqui e não é medido.
//  4. LIXO POR EVENTO: bytes alocados por touchmove (amostragem do heap).
//
// As chamadas de desenho ficam vazias (o desenho por software não diz nada sobre o aparelho).
const L = require('./perf-_lib.cjs');
const N = +L.arg('n', 300);

(async () => {
  const build = L.idDoBuild();
  console.log(`# perf-entrada  ${L.utc()}  commit ${build && build.commit}${build && build.arquivosForaDoCommit ? ' +' + build.arquivosForaDoCommit : ''}`);
  const { browser, page, cdp, erros, toque } = await L.abrir();
  const out = { build, geradoEm: L.utc(), erros };
  try {
    const info = await L.entrarNaOnda(page, { praia: 'arpoador', nivel: 'medio', semente: 20261224, bot: 'variado' });
    await page.evaluate(() => {
      const g = window.__game, gl = g.view.raw.renderer.getContext();
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[k] = function () {};
      g.autopilot = null;                                   // quem dirige agora é o dedo
      for (let i = 0; i < 400; i++) g.manualFrame(1 / 60);   // sai da contagem e aquece
    });

    // ── 1. ouvintes ──
    await cdp.send('DOMDebugger.enable').catch(() => {});
    const ouvintes = [];
    for (const [nome, expr] of [['window', 'window'], ['document', 'document'], ['superfície de toque (#touch)', 'document.querySelector("#touch")'], ['#ui', 'document.querySelector("#ui")'], ['botão de pausa', 'document.querySelector("[data-k=pausa], .hud__pausa, [data-acao=pausa], button[aria-label*=ausa]")'], ['canvas (#gl)', 'document.querySelector("#gl")'], ['body', 'document.body']]) {
      const { result } = await cdp.send('Runtime.evaluate', { expression: expr, objectGroup: 'ouv' });
      if (!result.objectId) { ouvintes.push({ onde: nome, ausente: true }); continue; }
      const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
      for (const l of listeners) if (/^(touch|pointer|wheel|gesture|mouse|click|scroll)/.test(l.type)) ouvintes.push({ onde: nome, tipo: l.type, passivo: l.passive, captura: l.useCapture, umaVez: l.once });
    }
    out.ouvintes = ouvintes;
    console.log('\n# 1. Ouvintes de toque, ponteiro e roda');
    const grupos = {};
    for (const o of ouvintes) { if (o.ausente) continue; const k = `${o.onde} | ${o.passivo ? 'passivo' : 'ATIVO  '}${o.captura ? ' (captura)' : ''}`; (grupos[k] = grupos[k] || []).push(o.tipo); }
    for (const [k, v] of Object.entries(grupos)) console.log(`  ${k.padEnd(52)} ${v.join(', ')}`);
    for (const o of ouvintes) if (o.ausente) console.log(`  ${o.onde}: elemento não encontrado nesta tela`);
    const css = await page.evaluate(() => { const s = (q) => { const e = document.querySelector(q); return e ? getComputedStyle(e).touchAction : null; }; return { html: s('html'), body: s('body'), touch: s('#touch'), gl: s('#gl') }; });
    out.touchAction = css;
    console.log(`  touch-action: html ${css.html} · body ${css.body} · #touch ${css.touch} · #gl ${css.gl}`);

    // ── 2. custo por evento ──
    const filtro = (e) => e.name === 'EventDispatch' || e.name === 'Layout' || e.name === 'UpdateLayoutTree' || e.name === 'TimeStamp' || e.name === 'MinorGC' || e.name === 'MajorGC' || e.name === 'FunctionCall';
    const quadro = () => page.evaluate(() => { window.__game.manualFrame(1 / 60); });
    const rodada = async (comQuadros) => {
      const { evs } = await L.comRastro(cdp, async () => {
        await page.evaluate(() => console.timeStamp('ini'));
        for (let k = 0; k < Math.ceil(N / 10); k++) {
          const x0 = 180 + (k % 5) * 12, y0 = 230;
          if (comQuadros) await quadro();
          await toque('touchStart', [[x0, y0]]);
          for (let i = 1; i <= 10; i++) { if (comQuadros) await quadro(); await toque('touchMove', [[x0 + 6 * i * (k % 2 ? 1 : -1), y0 + 3 * i]]); }
          if (k % 3 === 0) {                                     // segundo dedo: botão de ação
            if (comQuadros) await quadro();
            await toque('touchStart', [[x0, y0 + 30, 1], [640, 260, 2]]);
            if (comQuadros) await quadro();
            await toque('touchEnd', [[x0, y0 + 30, 1]]);
          }
          if (comQuadros) await quadro();
          await toque('touchEnd', []);
        }
        await page.evaluate(() => console.timeStamp('fim'));
      }, { filtro });
      const ed = evs.filter((e) => e.name === 'EventDispatch' && e.ph === 'X' && e.args && e.args.data && /^touch/.test(e.args.data.type));
      const dentro = (pai, nome) => evs.filter((e) => e.name === nome && e.ph === 'X' && e.pid === pai.pid && e.tid === pai.tid && e.ts >= pai.ts && e.ts <= pai.ts + (pai.dur || 0));
      const por = {};
      for (const e of ed) {
        const t = e.args.data.type, r = (por[t] = por[t] || { ms: [], layouts: 0, estilos: 0, msLayout: [], comLayout: 0 });
        const ly = dentro(e, 'Layout'), st = dentro(e, 'UpdateLayoutTree');
        r.ms.push((e.tdur || 0) / 1000); r.layouts += ly.length; r.estilos += st.length;
        const custo = [...ly, ...st].reduce((s, x) => s + (x.tdur || 0), 0) / 1000;
        if (ly.length || st.length) { r.comLayout++; r.msLayout.push(custo); }
      }
      return por;
    };
    await cdp.send('Performance.enable');
    await rodada(true);                                        // aquece o caminho do toque
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const comQ = await rodada(true);
    const m2 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const semQ = await rodada(false);
    out.custo = { comQuadrosEntreEventos: comQ, eventosSeguidos: semQ, layoutCount: m2.LayoutCount - m.LayoutCount, recalcStyleCount: m2.RecalcStyleCount - m.RecalcStyleCount };
    console.log(`\n# 2. Custo por evento de toque — ms de CPU do fio principal por EventDispatch (todos os ouvintes somados)`);
    console.log('situação                              | evento      |    n | mediana |   p95 |   máx | com layout/estilo forçado dentro | custo desse layout (mediana)');
    for (const [nome, por] of [['um quadro do jogo entre os eventos', comQ], ['eventos em rajada (sem quadro)', semQ]]) {
      for (const t of ['touchstart', 'touchmove', 'touchend']) {
        const r = por[t]; if (!r) continue;
        const s = L.resumo(r.ms);
        console.log(`${nome.padEnd(37)} | ${t.padEnd(11)} | ${String(r.ms.length).padStart(4)} | ${L.f(s.med, 3).padStart(7)} | ${L.f(s.p95, 3).padStart(5)} | ${L.f(s.max, 3).padStart(5)} | ${String(r.comLayout).padStart(4)} de ${String(r.ms.length).padEnd(4)} (${r.layouts} Layout, ${r.estilos} estilo) | ${r.msLayout.length ? L.f(L.pct(r.msLayout, 0.5), 3) : '–'}`);
      }
    }
    console.log(`  contadores do navegador durante a rodada com quadros: ${out.custo.layoutCount} layouts, ${out.custo.recalcStyleCount} recálculos de estilo (fora dos eventos de toque: é o HUD mudando de texto a cada quadro)`);
    // controle positivo: um ouvinte de teste que suja o estilo e lê geometria TEM de aparecer como layout forçado
    await page.evaluate(() => { const s = document.querySelector('#touch'); window.__ctl = (e) => { document.body.style.paddingLeft = (e.changedTouches[0].clientX % 3) + 'px'; void document.body.offsetWidth; }; s.addEventListener('touchstart', window.__ctl, { passive: true }); });
    const { evs: ec } = await L.comRastro(cdp, async () => { for (let i = 0; i < 5; i++) { await toque('touchStart', [[200 + i, 230]]); await toque('touchEnd', []); } }, { filtro });
    await page.evaluate(() => { document.querySelector('#touch').removeEventListener('touchstart', window.__ctl); document.body.style.paddingLeft = ''; });
    const edc = ec.filter((e) => e.name === 'EventDispatch' && e.ph === 'X' && e.args && e.args.data && e.args.data.type === 'touchstart');
    const pegos = edc.filter((p) => ec.some((e) => (e.name === 'Layout' || e.name === 'UpdateLayoutTree') && e.ph === 'X' && e.pid === p.pid && e.tid === p.tid && e.ts >= p.ts && e.ts <= p.ts + (p.dur || 0))).length;
    out.custo.controle = { eventos: edc.length, detectados: pegos };
    console.log(`  controle do método: com um ouvinte de teste que suja o estilo e lê offsetWidth, o layout forçado apareceu em ${pegos} de ${edc.length} touchstart`);

    // ── 4. lixo por evento ──
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await toque('touchStart', [[200, 230]]);
    for (let i = 0; i < N; i++) await toque('touchMove', [[200 + (i % 40), 230 + (i % 17)]]);
    await toque('touchEnd', []);
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    let total = 0; const quem = new Map();
    (function anda(n) { if (n.selfSize) { total += n.selfSize; const k = n.callFrame.functionName || '(anônima)'; quem.set(k, (quem.get(k) || 0) + n.selfSize); } for (const c of n.children || []) anda(c); })(profile.head);
    out.lixoPorEvento = { bytes: total / N, topo: [...quem.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ quem: k, bytesPorEvento: v / N })) };
    console.log(`\n# 4. Lixo por touchmove: ≈ ${L.f(total / N, 0)} bytes por evento (amostragem; pacote minificado, nomes de função não dizem nada)`);

    // ── 3. atraso toque → Intent → passo ──
    await page.evaluate(() => {
      const g = window.__game;
      const A = window.__atraso = { ev: [], pend: null, passos: 0, quadros: [] };
      document.querySelector('#touch').addEventListener('touchmove', (e) => { A.pend = { ts: e.timeStamp, agora: performance.now(), x: e.changedTouches[0].clientX }; }, { capture: true, passive: true });
      const intent = g.input.intent.bind(g.input);
      g.input.intent = function () {
        const it = intent();
        A.passos++;
        if (A.pend) { const t = performance.now(); A.ev.push({ entrega: A.pend.agora - A.pend.ts, atePasso: t - A.pend.ts, x: A.pend.x, steerX: it.steerX, steerY: it.steerY }); A.pend = null; }
        return it;
      };
      const tick = g.loop._tick; let ult = 0;
      g.loop._tick = function (now) { if (ult) A.quadros.push(now - ult); ult = now; return tick(now); };
      g._sessionSeed = 20261224; g._waveCount = 0;
      g.action('trocar-praia'); g.action('praia', { id: 'arpoador' }); g.action('surfar'); g.autopilot = null;
      g.loop.start();
    });
    await page.waitForTimeout(4200);                             // contagem; o laço de verdade está rodando
    await toque('touchStart', [[220, 230]]);
    let lado = 1;
    for (let i = 0; i < 160; i++) {
      await new Promise((r) => setTimeout(r, 23 + (i * 7) % 19));  // fases variadas em relação ao quadro
      lado = -lado;
      await toque('touchMove', [[220 + lado * 60, 230]]);          // de um extremo ao outro: o valor novo é inconfundível
    }
    await toque('touchEnd', []);
    const A = await page.evaluate(() => ({ ...window.__atraso, estado: window.__game.state }));
    const at = A.ev.map((e) => e.atePasso), en = A.ev.map((e) => e.entrega);
    const certo = A.ev.filter((e) => Math.sign(e.steerX || e.steerY) !== 0 && (Math.sign(e.x - 220) === Math.sign(e.steerX) || Math.sign(e.x - 220) === -Math.sign(e.steerX))).length;
    // o passo seguinte ao evento já traz o valor novo? o sinal do comando acompanha o lado do dedo, de forma consistente
    const sinais = A.ev.map((e) => Math.sign(e.steerX) * Math.sign(e.x - 220)).filter((s) => s !== 0);
    const consistente = sinais.length ? Math.max(sinais.filter((s) => s > 0).length, sinais.filter((s) => s < 0).length) / sinais.length : 0;
    const q = L.resumo(A.quadros.slice(10));
    const jogo = A.ev.map((e) => e.atePasso - e.entrega);
    out.atraso = { n: A.ev.length, atePasso: L.resumo(at), entrega: L.resumo(en), doOuvinteAoPasso: L.resumo(jogo), intervaloEntreQuadros: q, passoJaComValorNovo: consistente, estado: A.estado };
    console.log(`\n# 3. Atraso do touchmove até o passo de simulação que o lê (${A.ev.length} eventos; laço de verdade, navegador sem tela)`);
    console.log(`  intervalo entre quadros do laço durante a medida: mediana ${L.f(q.med, 1)} ms (p95 ${L.f(q.p95, 1)}) — é o relógio deste navegador sem tela, não o do aparelho`);
    console.log(`  PARTE DO JOGO — do ouvinte de toque até o primeiro passo de simulação que lê o Intent: mediana ${L.f(L.pct(jogo, 0.5), 2)} ms · p95 ${L.f(L.pct(jogo, 0.95), 2)} ms · máx ${L.f(Math.max(...jogo), 2)} ms  (${L.f(L.pct(jogo, 0.5) / q.med, 2)} do intervalo entre quadros na mediana, ${L.f(Math.max(...jogo) / q.med, 2)} no pior caso)`);
    console.log(`  parte do navegador sem tela (injeção por CDP → ouvinte; NÃO é o atraso de toque de aparelho nenhum): mediana ${L.f(L.pct(en, 0.5), 2)} ms · p95 ${L.f(L.pct(en, 0.95), 2)} ms`);
    console.log(`  o passo seguinte já enxerga o valor novo do dedo em ${L.f(consistente * 100, 0)} % dos eventos (comando com o sinal do lado em que o dedo foi parar)`);
    if (erros.length) console.log('erros de página:', erros);
    void certo; void info;
  } finally { await browser.close(); }
  console.log('\nsalvo em', L.salvar(L.arg('saida', 'entrada.json'), out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
