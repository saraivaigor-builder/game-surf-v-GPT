// Segundo plano: com a aba escondida ou congelada, o jogo para mesmo?
//   node tests/e2e/perf-segundo-plano.cjs [--janela 4] [--saida segundo-plano.json] [--porta 5193]
//
// O que se conta em cada janela de N segundos (contadores injetados ANTES do jogo carregar):
//   - callbacks de requestAnimationFrame executados e quantos deles o jogo usou para pedir o próximo;
//   - callbacks de setInterval / setTimeout executados (por atraso pedido);
//   - chamadas de desenho WebGL; passos de simulação (tempo da onda que andou);
//   - estado do AudioContext; CPU do fio principal (Performance.getMetrics em relógio de fio).
//
// Três jeitos de "ir para segundo plano", porque nenhum sozinho imita o iPhone:
//   A. EVENTO: document.visibilityState vira 'hidden' e o evento visibilitychange é disparado, mas o navegador
//      continua entregando rAF e timers. Mostra o que o JOGO faz por conta própria (é a parte que é dele).
//   B. ABA ESCONDIDA DE VERDADE (Emulation/alvo em segundo plano, quando o Chromium sem tela aceitar): o
//      navegador corta o rAF e estrangula timers. Mostra o que sobra rodando.
//   C. CONGELADA: Page.setWebLifecycleState 'frozen' (o estado em que o Chrome do Android põe abas de fundo).
// O Safari do iPhone suspende o processo da página poucos segundos depois de sair da frente; isso NÃO dá
// para reproduzir aqui. O que dá para garantir é o lado do jogo (A) e o comportamento do Chromium (B, C).
//
// Os números de "CPU do fio principal" com a página ATIVA incluem o desenho por software e não valem como
// custo no aparelho; servem só de contraste com os estados parados. Nada aqui é FPS.
const L = require('./perf-_lib.cjs');
const JANELA = +L.arg('janela', 4);

const CONTADORES = `(() => {
  const C = window.__bg = { raf: 0, rafPedidos: 0, intervalos: 0, timeouts: 0, porAtraso: {}, desenhos: 0, eventos: [], ctxs: [] };
  for (const nome of ['AudioContext', 'webkitAudioContext']) { const AC = window[nome]; if (AC) window[nome] = class extends AC { constructor(...a) { super(...a); C.ctxs.push(this); } }; }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { C.rafPedidos++; return raf((t) => { C.raf++; cb(t); }); };
  const si = window.setInterval.bind(window), st = window.setTimeout.bind(window);
  window.setInterval = (fn, ms, ...a) => si(() => { C.intervalos++; const k = 'a cada ' + ms + ' ms'; C.porAtraso[k] = (C.porAtraso[k] || 0) + 1; fn(...a); }, ms);
  window.setTimeout = (fn, ms, ...a) => st(() => { C.timeouts++; if (typeof fn === 'function') fn(...a); }, ms);
  const P = WebGL2RenderingContext.prototype;
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[k]; P[k] = function () { C.desenhos++; return o.apply(this, arguments); }; }
  for (const t of ['visibilitychange', 'pagehide', 'pageshow', 'freeze', 'resume', 'blur', 'focus']) (t === 'blur' || t === 'focus' || t === 'pagehide' || t === 'pageshow' ? window : document).addEventListener(t, () => C.eventos.push(t + (t === 'visibilitychange' ? ':' + document.visibilityState : '')), true);
})();`;

(async () => {
  const build = L.idDoBuild();
  console.log(`# perf-segundo-plano  ${L.utc()}  commit ${build && build.commit}${build && build.arquivosForaDoCommit ? ' +' + build.arquivosForaDoCommit : ''}  janela de ${JANELA} s por estado`);
  const { browser, ctx, page, cdp, erros, toque } = await L.abrir({ init: [CONTADORES] });
  const out = { build, geradoEm: L.utc(), janelaS: JANELA, linhas: [], erros };
  try {
    await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
    const metr = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    const foto = () => page.evaluate(() => {
      const g = window.__game, C = window.__bg, a = C.ctxs[C.ctxs.length - 1];
      const r = g.run && g.run.ride;
      return { raf: C.raf, rafPedidos: C.rafPedidos, intervalos: C.intervalos, timeouts: C.timeouts, porAtraso: { ...C.porAtraso }, desenhos: C.desenhos, eventos: C.eventos.splice(0),
        estado: g.state, congelado: g.loop.frozen, rodando: g.loop.running, tOnda: r ? r.state.t : null, audio: a ? a.state : 'sem contexto', tAudio: a ? a.currentTime : null, visibilidade: document.visibilityState };
    });
    const janela = async (nome, obs = '') => {
      const a = await foto(), ma = await metr(), w0 = Date.now();
      await page.waitForTimeout(JANELA * 1000);
      const b = await foto().catch(() => null), mb = await metr().catch(() => null), s = (Date.now() - w0) / 1000;
      if (!b) { const l = { nome, obs, semResposta: true }; out.linhas.push(l); console.log(`${nome.padEnd(46)} | a página não respondeu durante a janela (congelada de verdade)`); return l; }
      const por = {}; for (const k of Object.keys(b.porAtraso)) { const d = b.porAtraso[k] - (a.porAtraso[k] || 0); if (d) por[k] = +(d / s).toFixed(1); }
      const l = { nome, obs, s, estado: b.estado, congelado: b.congelado, visibilidade: b.visibilidade, rafPorS: (b.raf - a.raf) / s, rafPedidosPorS: (b.rafPedidos - a.rafPedidos) / s, intervalosPorS: (b.intervalos - a.intervalos) / s, timeoutsPorS: (b.timeouts - a.timeouts) / s, porAtraso: por,
        desenhosPorS: (b.desenhos - a.desenhos) / s, ondaAndou: b.tOnda != null && a.tOnda != null ? b.tOnda - a.tOnda : null, audio: b.audio, audioAndou: b.tAudio != null && a.tAudio != null ? b.tAudio - a.tAudio : null,
        cpuFio: (mb.TaskDuration - ma.TaskDuration) / s, cpuScript: (mb.ScriptDuration - ma.ScriptDuration) / s, eventos: b.eventos };
      out.linhas.push(l);
      console.log(`${nome.padEnd(46)} | ${l.estado.padEnd(9)} | ${(l.congelado ? 'sim' : 'não').padEnd(9)} | ${(l.congelado || l.visibilidade === 'hidden' ? L.f(l.rafPorS, 1) : l.rafPorS > 0 ? 'roda' : 'parado').padStart(6)} | ${(l.desenhosPorS > 0 ? 'sim' : 'não').padStart(6)} | ${(l.ondaAndou == null ? '–' : L.f(l.ondaAndou, 2) + ' s').padStart(7)} | ${(L.f(l.intervalosPorS, 1) + ' + ' + L.f(l.timeoutsPorS, 1)).padStart(11)} | ${l.audio.padEnd(9)} ${(l.audioAndou == null ? '' : '(' + L.f(l.audioAndou, 2) + ' s)').padEnd(9)} | ${L.f(l.cpuFio * 100, 1).padStart(6)} % | ${L.f(l.cpuScript * 100, 1).padStart(6)} %${obs ? '  ' + obs : ''}`);
      return l;
    };
    console.log('estado                                         | jogo      | congelado | rAF    | dese-  | onda    | timers/s    | áudio (relógio andou) | CPU fio  | só script');
    console.log('                                               |           |           | (*)    | nha?   | andou   | interv.+t.o.|                       |          |');
    console.log('(*) com a página ativa só se diz se o laço roda (o ritmo é o do desenho por software, não é FPS); parado/congelado mostra callbacks ociosos por segundo');

    // ── página ativa: referência ──
    await janela('abertura, antes do primeiro toque');
    await page.tap('[data-k="abrir"]'); await page.waitForTimeout(600);
    await janela('menu depois do toque (onda de vitrine atrás)');
    // entra numa onda com o laço de verdade rodando
    await L.entrarNaOnda(page, { praia: 'arpoador', nivel: 'medio', semente: 20261224, bot: 'variado' });
    await page.evaluate(() => window.__game.loop.start());
    await toque('touchStart', [[200, 250]]); await page.waitForTimeout(400);
    await janela('surfando');
    await page.evaluate(() => window.__game.pause());
    await janela('pausado (menu de pausa)');
    await page.evaluate(() => { const g = window.__game; g.resume(); });
    await page.waitForTimeout(3600);                    // contagem de volta
    await janela('surfando de novo (depois da contagem)');

    // ── A. evento visibilitychange (o navegador continua entregando rAF e timers) ──
    await page.evaluate(() => {
      window.__vis = 'hidden';
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__vis === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(300);
    const A1 = await janela('A. escondido (evento), 0,3 s depois', 'rAF e timers ainda entregues pelo navegador');
    await page.waitForTimeout(5000);
    const A2 = await janela('A. escondido (evento), 10 s depois');
    // quanto custa cada callback que sobrou: rastro curto no relógio de fio
    const custo = await (async () => {
      const { evs } = await L.comRastro(cdp, async () => { await page.waitForTimeout(2000); }, { categorias: ['devtools.timeline', 'disabled-by-default-devtools.timeline'], filtro: (e) => e.name === 'FireAnimationFrame' || e.name === 'TimerFire' || e.name === 'FunctionCall' || e.name === 'RunTask' });
      const soma = (n) => { const xs = evs.filter((e) => e.name === n && e.ph === 'X'); return { n: xs.length, ms: xs.reduce((s, e) => s + (e.tdur || 0), 0) / 1000 }; };
      return { raf: soma('FireAnimationFrame'), timer: soma('TimerFire'), tarefas: soma('RunTask') };
    })();
    out.custoParado = custo;
    console.log(`   custo do que sobra rodando em 2 s (relógio de fio): ${custo.raf.n} callbacks de rAF = ${L.f(custo.raf.ms, 2)} ms · ${custo.timer.n} timers = ${L.f(custo.timer.ms, 2)} ms · todas as tarefas do fio: ${L.f(custo.tarefas.ms, 1)} ms (${L.f(custo.tarefas.ms / 20, 2)} % de um núcleo)`);
    await page.evaluate(() => { window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(300);
    const volta = await page.evaluate(() => { const g = window.__game, a = window.__bg.ctxs[window.__bg.ctxs.length - 1]; return { estado: g.state, congelado: g.loop.frozen, contagem: !!g.count, audio: a ? a.state : 'sem contexto', t: g.run && g.run.ride.state.t }; });
    out.voltaA = volta;
    console.log(`   voltou: estado ${volta.estado}, congelado ${volta.congelado}, contagem de retomada ${volta.contagem ? 'sim' : 'não'}, áudio ${volta.audio}`);
    await page.waitForTimeout(3600);
    await janela('de volta, surfando');

    // ── B. aba escondida de verdade ──
    let escondeu = false;
    try {
      const outra = await ctx.newPage(); await outra.goto('about:blank'); await outra.bringToFront();
      await page.waitForTimeout(500);
      escondeu = (await page.evaluate(() => { delete document.visibilityState; delete document.hidden; return document.visibilityState; })) === 'hidden';
      if (escondeu) {
        await janela('B. outra aba na frente, 0,5 s depois');
        await page.waitForTimeout(8000);
        await janela('B. outra aba na frente, 12 s depois');
      }
      await page.bringToFront(); await outra.close(); await page.waitForTimeout(500);
    } catch (e) { out.erroB = String(e); }
    out.abaEscondidaDeVerdade = escondeu;
    if (!escondeu) console.log('B. outra aba na frente                         | o Chromium sem tela manteve document.visibilityState = "visible": caso NÃO reproduzível aqui');

    // ── C. página congelada pelo navegador ──
    await page.evaluate(() => { delete document.visibilityState; delete document.hidden; });
    const antesC = await foto(), mC0 = await metr();
    await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
    await new Promise((r) => setTimeout(r, JANELA * 1000));
    const mC1 = await metr();
    await cdp.send('Page.setWebLifecycleState', { state: 'active' });
    await page.waitForTimeout(400);
    const depoisC = await foto();
    const C = { nome: 'C. congelada (Page.setWebLifecycleState)', rafNoPeriodo: depoisC.raf - antesC.raf, timersNoPeriodo: depoisC.intervalos + depoisC.timeouts - antesC.intervalos - antesC.timeouts, desenhos: depoisC.desenhos - antesC.desenhos, ondaAndou: depoisC.tOnda - antesC.tOnda, audioAndou: depoisC.tAudio - antesC.tAudio, cpuFio: (mC1.TaskDuration - mC0.TaskDuration) / JANELA, eventos: depoisC.eventos, audio: depoisC.audio, estado: depoisC.estado, congelado: depoisC.congelado };
    out.congelada = C;
    C.congelouDeVerdade = C.eventos.includes('freeze') || (C.rafNoPeriodo === 0 && C.desenhos === 0);
    if (C.congelouDeVerdade) console.log(`${C.nome.padEnd(46)} | em ${JANELA} s congelada + 0,4 s de volta: ${C.rafNoPeriodo} callbacks de rAF, ${C.timersNoPeriodo} timers, ${C.desenhos} desenhos, onda andou ${L.f(C.ondaAndou, 2)} s, relógio do áudio andou ${L.f(C.audioAndou, 2)} s, CPU do fio ${L.f(C.cpuFio * 100, 2)} % · eventos: ${C.eventos.join(', ') || 'nenhum'} · depois: ${C.estado}, áudio ${C.audio}`);
    else console.log(`${C.nome.padEnd(46)} | o Chromium sem tela NÃO congelou a página (nenhum evento "freeze", o laço seguiu rodando): caso NÃO reproduzível aqui`);

    // ── D. os outros avisos que o jogo escuta, um por vez (eventos sintéticos) ──
    out.avisos = [];
    for (const [nome, sai, volta2] of [['freeze / resume (document)', () => document.dispatchEvent(new Event('freeze')), () => document.dispatchEvent(new Event('resume'))], ['pagehide / pageshow (window)', () => window.dispatchEvent(new Event('pagehide')), () => window.dispatchEvent(new Event('pageshow'))], ['blur / focus (window) — não deve congelar nem pausar', () => window.dispatchEvent(new Event('blur')), () => window.dispatchEvent(new Event('focus'))]]) {
      const le = () => page.evaluate(() => { const g = window.__game, C2 = window.__bg, a = C2.ctxs[C2.ctxs.length - 1]; return { estado: g.state, congelado: g.loop.frozen, audio: a ? a.state : 'sem contexto', t: g.run && g.run.ride ? g.run.ride.state.t : null, desenhos: C2.desenhos }; });
      await page.waitForTimeout(3700);
      await page.evaluate((f) => (0, eval)('(' + f + ')')(), sai.toString());
      await page.waitForTimeout(400);
      const a = await le(); await page.waitForTimeout(1500); const b = await le();
      await page.evaluate((f) => (0, eval)('(' + f + ')')(), volta2.toString());
      await page.waitForTimeout(400);
      const c = await le();
      const l = { nome, congelou: a.congelado, audioFora: a.audio, ondaAndouFora: b.t - a.t, desenhosFora: b.desenhos - a.desenhos, estadoFora: a.estado, voltou: !c.congelado, audioDeVolta: c.audio, estadoDeVolta: c.estado };
      out.avisos.push(l);
      console.log(`D. ${nome.padEnd(52)} | fora: congelado ${l.congelou ? 'sim' : 'não'}, estado ${l.estadoFora}, áudio ${l.audioFora}, onda andou ${L.f(l.ondaAndouFora, 2)} s e ${l.desenhosFora} desenhos em 1,5 s | de volta: congelado ${c.congelado ? 'sim' : 'não'}, estado ${l.estadoDeVolta}, áudio ${l.audioDeVolta}`);
    }
    await page.waitForTimeout(3600);
    await janela('de volta do congelamento');
    await toque('touchEnd', []).catch(() => {});
    if (erros.length) console.log('erros de página:', erros);
  } finally { await browser.close(); }
  console.log('\nsalvo em', L.salvar(L.arg('saida', 'segundo-plano.json'), out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
