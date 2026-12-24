// Fluxo do jogo integrado (página real; com --bancada, a interface provisória de dev/jogo.html): entra na água por toque, abusa
// dos gestos, sai e volta do segundo plano, pausa de propósito, termina a onda, vê o resultado e o replay.
// Chromium com emulação de toque; não é aparelho físico. Uso: node tests/e2e/jogo-fluxo.cjs [porta] ["nome do viewport"] [--bancada]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const ARGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const BENCH = process.argv.includes('--bancada');          // interface provisória de dev/jogo.html
const PORT = ARGS[0] || 5190;
const URL = `http://localhost:${PORT}/${BENCH ? 'dev/jogo.html' : ''}`;
const ONLY = ARGS[1];
const btn = (k) => (BENCH ? `[data-acao="${k}"]` : `[data-k="${k}"]`);
const PAUSE = BENCH ? PAUSE : '.hud__pausa';
const VIEWS = [
  { name: 'iPhone paisagem', viewport: { width: 844, height: 390 } },
  { name: 'iPhone retrato', viewport: { width: 390, height: 844 } },
  { name: 'iPad paisagem', viewport: { width: 1180, height: 820 } },
];

async function run(view) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: view.viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__game && window.__game.state === 'abertura');
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] ?? i + 1 })) });
  const dbg = () => page.evaluate(() => window.__game.debug());
  const W = view.viewport.width, H = view.viewport.height;
  const step = [];
  const ok = (name) => step.push(name);

  await page.tap(btn('abrir'));
  await page.waitForFunction(() => window.__game.state === 'inicio');
  await page.tap(btn('surfar'));
  await page.waitForFunction(() => window.__game.state === 'surf');
  ok('entra na água pelo toque em SURFAR');

  // 1) Um dedo arrastando, depois dois dedos, depois batucada rápida pela tela inteira (menos o botão de pausa).
  await touch('touchStart', [[W * 0.3, H * 0.6]]);
  for (let i = 0; i < 12; i++) { await touch('touchMove', [[W * 0.3 + 60, H * 0.6 + (i % 2 ? 70 : -70)]]); await page.waitForTimeout(40); }
  await touch('touchStart', [[W * 0.3 + 60, H * 0.6], [W * 0.75, H * 0.7]]);
  for (let i = 0; i < 12; i++) { await touch('touchMove', [[W * 0.3 + (i % 2 ? 90 : -40), H * 0.6 - 30], [W * 0.75 + (i % 3) * 20, H * 0.7 - (i % 2) * 40]]); await page.waitForTimeout(30); }
  await touch('touchEnd', []);
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  let taps = 0, waves = 1;
  for (let i = 0; i < 80; i++) {
    // Batucar derruba o surfista. Quando a onda acaba, a tela de resultado tem botões de verdade: paro aí,
    // então peço outra onda pelo app e sigo batucando: o que este passo mede é toque DURANTE a onda.
    if ((await page.evaluate(() => window.__game.state)) !== 'surf') {
      const dd = await dbg();
      assert.equal(dd.pauses, 0, 'a onda acabou por queda, não por pausa'); assert.notEqual(dd.state, 'pausa');
      waves++;
      await page.evaluate(() => window.__game.action('outra-onda'));
      await page.waitForFunction(() => window.__game.state === 'surf');
    }
    taps++;
    const x = 6 + rnd() * (W - 80), y = 70 + rnd() * (H - 80);
    await touch('touchStart', [[x, y]]);
    if (i % 3 === 0) await touch('touchMove', [[x + rnd() * 80 - 40, y + rnd() * 80 - 40]]);
    await touch(i % 7 === 0 ? 'touchCancel' : 'touchEnd', []);
  }
  let d = await dbg();
  // Batucar a tela derruba o surfista: a onda pode ter acabado. O que não pode é ter pausado.
  assert.ok(d.state === 'surf' || d.state === 'resultado', `estado ${d.state}`); assert.equal(d.pauses, 0, 'gestos de jogo nunca pausam');
  // a dica do treinador não é menu: é uma faixa que não recebe toque e sai sozinha
  const over = await page.evaluate(() => (document.getElementById('ui') && document.getElementById('ui').dataset.sobre) || window.__game.ui.overlayName || null);
  assert.ok(over === null || over === 'dica', `nenhum menu por cima da partida (havia: ${over})`);
  const ensureSurf = async () => {
    if ((await dbg()).state === 'resultado') { await page.tap(btn('outra-onda')); await page.waitForFunction(() => window.__game.state === 'surf'); }
  };
  await ensureSurf();
  ok(`arrastar, dois dedos e ${taps} toques aleatórios ao longo de ${waves} onda(s): 0 pausas`);

  // 2) Eventos de janela que derrubavam a versão anterior.
  await page.evaluate(() => { for (const t of ['blur', 'focus', 'resize', 'orientationchange', 'scroll']) window.dispatchEvent(new Event(t)); document.dispatchEvent(new Event('focusout')); });
  await page.setViewportSize({ width: H, height: W }); await page.waitForTimeout(250);
  await page.setViewportSize(view.viewport); await page.waitForTimeout(250);
  d = await dbg();
  assert.equal(d.state, 'surf'); assert.equal(d.pauses, 0, 'blur/focus/resize/rotação não pausam');
  await ensureSurf();
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'a página não rola');
  ok('blur, focus, resize e rotação: partida preservada, 0 pausas');

  // 3) Segundo plano: congela em silêncio; ao voltar, contagem e segue. Nenhum menu.
  await page.evaluate(() => { const g = window.__game; if (g.run.ride.state.t > 6) g.action('reiniciar'); });
  await page.waitForFunction(() => window.__game.state === 'surf');
  const tBefore = (await dbg()).run.t;
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(600);
  d = await dbg();
  assert.equal(d.frozen, true, 'congelou'); assert.equal(d.state, 'surf'); assert.equal(d.pauses, 0);
  assert.ok(d.run.t - tBefore < 0.2, 'a simulação não andou em segundo plano');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(150);
  d = await dbg();
  assert.equal(d.frozen, false); assert.equal(d.counting, true, 'volta com contagem'); assert.equal(d.state, 'surf');
  await page.waitForFunction(() => !window.__game.debug().counting, null, { timeout: 8000 });
  ok('segundo plano: congela sem menu, volta com contagem');

  // 3b) Congelamento órfão (QA-14): chega 'pagehide' e nunca chega 'pageshow', com a página visível.
  //     O primeiro toque devolve o jogo, com contagem e sem menu; depois disso o segundo plano de verdade ainda congela.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
  await page.waitForTimeout(300);
  d = await dbg();
  assert.equal(d.frozen, true, 'pagehide congela'); assert.equal(d.state, 'surf');
  const tOrphan = d.run.t;
  await touch('touchStart', [[W * 0.35, H * 0.6]]); await page.waitForTimeout(40); await touch('touchEnd', []);
  await page.waitForTimeout(200);
  d = await dbg();
  assert.equal(d.frozen, false, 'um toque com a página visível descongela'); assert.equal(d.state, 'surf'); assert.equal(d.pauses, 0, 'sem pausa');
  assert.equal(d.counting, true, 'volta com contagem'); assert.ok(d.run.t - tOrphan < 0.2, 'a onda esperou');
  await page.waitForFunction(() => !window.__game.debug().counting, null, { timeout: 8000 });
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(300);
  d = await dbg();
  assert.equal(d.frozen, true, 'depois do congelamento órfão, o segundo plano de verdade ainda congela');
  await touch('touchStart', [[W * 0.35, H * 0.6]]); await page.waitForTimeout(40); await touch('touchEnd', []);
  await page.waitForTimeout(150);
  assert.equal((await dbg()).frozen, true, 'com a página oculta, toque não descongela');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForFunction(() => { const x = window.__game.debug(); return !x.frozen && !x.counting; }, null, { timeout: 8000 });
  assert.equal((await dbg()).pauses, 0);
  ok('pagehide sem pageshow: um toque devolve o jogo com contagem, sem menu');

  // 4) Pausa só por intenção: toque que começa e termina no botão.
  await page.tap(PAUSE);
  await page.waitForFunction(() => window.__game.state === 'pausa');
  d = await dbg(); assert.equal(d.pauses, 1);
  const tPaused = d.run.t; await page.waitForTimeout(400);
  assert.ok((await dbg()).run.t === tPaused, 'pausado não anda');
  await page.waitForTimeout(260);                        // a interface arma os botões da pausa um instante depois de abrir (anti-toque acidental)
  await page.tap(btn('continuar'));
  await page.waitForFunction(() => window.__game.state === 'surf' && !window.__game.debug().counting, null, { timeout: 8000 });
  ok('pausa pelo botão e retomada com contagem');

  // 5) Termina a onda (adianta a simulação com o dedo solto) e confere resultado e replay.
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); });
  await page.waitForFunction(() => window.__game.state === 'resultado', null, { timeout: 8000 });
  d = await dbg();
  assert.equal(d.run.kind, 'replay', 'replay em câmera lenta atrás do resultado');
  ok('fim de onda → resultado com replay ao fundo');
  await page.tap(btn('replay'));
  await page.waitForFunction(() => window.__game.state === 'replay');
  await page.waitForTimeout(400);
  await page.tap(btn('replay-sair'));
  await page.waitForFunction(() => window.__game.state === 'resultado');
  ok('abre e fecha o replay');
  await page.tap(btn('outra-onda'));
  await page.waitForFunction(() => window.__game.state === 'surf');
  // Custo de começar uma onda, medido dentro da página (o relógio do teste inclui a lentidão do GL por software).
  const ms = await page.evaluate(() => { const g = window.__game; g.advance(120 * 60); const t = performance.now(); g.action('outra-onda'); return { ms: performance.now() - t, state: g.state }; });
  assert.equal(ms.state, 'surf'); assert.ok(ms.ms < 500, `nova onda em ${ms.ms.toFixed(0)} ms`);
  ok(`mais uma onda: ${ms.ms.toFixed(0)} ms do comando à água`);

  assert.deepEqual(errors, [], 'sem erros de página');
  await browser.close();
  return step;
}

(async () => {
  let failed = 0;
  for (const view of VIEWS.filter((v) => !ONLY || v.name.includes(ONLY))) {
    try { const steps = await run(view); console.log(`ok   ${view.name}: ${steps.length} verificações\n     - ${steps.join('\n     - ')}`); }
    catch (e) { failed++; console.log(`FALHA ${view.name}: ${e.message.split('\n').slice(0, 6).join(' | ')}\n${(e.stack || '').split('\n').filter((l) => l.includes('jogo-fluxo')).slice(0, 2).join('\n')}`); }
  }
  process.exit(failed ? 1 : 0);
})();
