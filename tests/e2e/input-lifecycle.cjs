'use strict';
// Requisitos 3, 4 e 9: blur/focus/resize/orientationchange não pausam nem congelam; visibilitychange
// congela e descongela sem pausar; mudar o viewport no meio do arrasto não trava o dedo.
// A visibilidade é simulada por script (redefinindo document.visibilityState): o Chromium headless
// deste ambiente não oculta a página de verdade.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { SCHEMES, DEVICE_NAMES, openBench, closeBrowser, isNeutral } = require('./input-_lib.cjs');

after(closeBrowser);

const fire = (b, target, type) => b.page.evaluate(({ target, type }) => {
  (target === 'window' ? window : document).dispatchEvent(new Event(type));
}, { target, type });

async function installVisibility(b) {
  await b.page.evaluate(() => {
    window.__vis = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__vis === 'hidden' });
  });
  return (v) => b.page.evaluate((v) => { window.__vis = v; document.dispatchEvent(new Event('visibilitychange')); }, v);
}

for (const device of DEVICE_NAMES) {
  test(`3. blur, focus, resize e orientationchange não pausam nem congelam — ${device}`, async () => {
    const b = await openBench(device, { scheme: 'direcao', static: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      await t.down(1, w * 0.4, h * 0.7); await t.move(1, w * 0.4 + 45, h * 0.7 - 20);
      await t.down(2, w * 0.7, h * 0.6);
      const before = await b.snap();
      assert.notEqual(before.intent.steerX, 0); assert.equal(before.intent.action, true);

      for (let round = 0; round < 3; round++) {
        for (const type of ['blur', 'focus', 'resize', 'orientationchange']) await fire(b, 'window', type);
        await fire(b, 'document', 'visibilitychange');     // sem mudar de estado: continua visível
      }
      await b.wait(450);                                    // cobre as reconferências de layout (120 e 400 ms)
      let s = await b.snap();
      assert.equal(s.counters.pause, 0, 'pausou');
      assert.equal(s.counters.freeze, 0, 'congelou');
      assert.equal(s.counters.thaw, 0);
      assert.equal(s.paused, false); assert.equal(s.frozen, false);
      assert.equal(s.debug.fingers.length, 2, 'blur/resize soltou dedos de verdade');
      assert.deepEqual(s.intent, before.intent, 'o comando mudou sem o dedo se mexer');
      assert.ok(s.counters.layout >= 3, 'orientationchange deveria emitir layout');

      // os dedos continuam vivos depois da tempestade de eventos
      await t.move(1, w * 0.4 - 45, h * 0.7);
      s = await b.snap();
      assert.ok(Math.sign(s.intent.steerX) === -Math.sign(before.intent.steerX), 'o dedo de direção travou');
      await t.upAll();
      s = await b.snap();
      assert.ok(isNeutral(s.intent));
      assert.equal(s.counters.pause, 0); assert.equal(s.counters.freeze, 0);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}

test('3b. blur solta teclado e mouse (o keyup pode se perder), nunca dedos; sem pausa', async () => {
  const b = await openBench(null, { scheme: 'direcao', static: 1 });
  try {
    await b.page.keyboard.down('ArrowUp'); await b.page.keyboard.down('Space');
    await b.page.mouse.move(400, 400); await b.page.mouse.down(); await b.page.mouse.move(460, 400);
    let s = await b.snap();
    assert.equal(s.intent.action, true); assert.notEqual(s.intent.steerX, 0);
    await fire(b, 'window', 'blur');
    s = await b.snap();
    assert.ok(isNeutral(s.intent), 'tecla ou mouse ficaram presos depois do blur');
    assert.equal(s.debug.fingers.length, 0);
    assert.equal(s.counters.pause, 0); assert.equal(s.counters.freeze, 0);
    await b.page.mouse.up(); await b.page.keyboard.up('ArrowUp'); await b.page.keyboard.up('Space');
  } finally { await b.close(); }
});

for (const device of ['iPhone 15 retrato', 'iPad (gen 7) paisagem']) {
  test(`4. visibilitychange: oculto → freeze, visível → thaw, sem pausa — ${device}`, async () => {
    // simulação andando (para ver que ela para e retoma), sem a recentragem de decolagem/pouso no caminho
    const b = await openBench(device, { scheme: 'direcao', recenter: 0 });
    try {
      const { w, h } = await b.size();
      const setVis = await installVisibility(b);
      const t = b.touch;
      await t.down(1, w * 0.4, h * 0.7); await t.move(1, w * 0.4 + 50, h * 0.7);
      assert.notEqual((await b.snap()).intent.steerX, 0);

      await setVis('hidden');
      let s = await b.snap();
      assert.equal(s.counters.freeze, 1); assert.equal(s.counters.thaw, 0); assert.equal(s.counters.pause, 0);
      assert.equal(s.frozen, true); assert.equal(s.paused, false, 'abriu o menu de pausa ao ir para segundo plano');
      assert.ok(isNeutral(s.intent), 'congelado, o Intent tem de ser neutro');
      const steps = s.steps;
      await b.wait(150);
      assert.equal((await b.snap()).steps, steps, 'a simulação andou com o app oculto');

      await setVis('hidden');                               // repetido: não congela duas vezes
      assert.equal((await b.snap()).counters.freeze, 1);

      await setVis('visible');
      s = await b.snap();
      assert.equal(s.counters.thaw, 1); assert.equal(s.counters.freeze, 1); assert.equal(s.counters.pause, 0);
      assert.equal(s.frozen, false); assert.equal(s.paused, false);
      // o dedo que estava na tela não comanda nada até dar sinal de vida (o touchend pode ter se perdido)
      assert.ok(isNeutral(s.intent), 'dedo de antes do congelamento voltou comandando');
      await b.wait(120);
      assert.ok((await b.snap()).steps > steps, 'a simulação não retomou sozinha');
      await t.move(1, w * 0.4 + 60, h * 0.7); await t.move(1, w * 0.4 + 60, h * 0.7 - 50);
      s = await b.snap();
      assert.ok(s.intent.steerY > 0, 'o dedo não voltou a funcionar depois do thaw');
      await t.upAll();

      // dedo perdido durante o congelamento (sem touchend): some no primeiro toque seguinte
      await t.down(1, w * 0.5, h * 0.6); await t.move(1, w * 0.5, h * 0.6 - 40);
      await setVis('hidden'); await setVis('visible');
      await b.page.evaluate(() => {
        const el = document.getElementById('surface');
        const n = new Touch({ identifier: 77, target: el, clientX: 120, clientY: 300 });
        el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, changedTouches: [n], touches: [n], targetTouches: [n] }));
      });
      s = await b.snap();
      assert.deepEqual(s.debug.fingers.map((f) => f.id), [77], 'dedo fantasma não foi limpo');
      assert.equal(s.debug.counts.stale, 1);
      await b.page.evaluate(() => {
        const el = document.getElementById('surface');
        const n = new Touch({ identifier: 77, target: el, clientX: 120, clientY: 300 });
        el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, changedTouches: [n], touches: [], targetTouches: [] }));
      });
      await t.upAll().catch(() => {});

      // pagehide / pageshow
      await fire(b, 'window', 'pagehide');
      s = await b.snap();
      assert.equal(s.counters.freeze, 3); assert.equal(s.frozen, true);
      await fire(b, 'window', 'pageshow');
      s = await b.snap();
      assert.equal(s.counters.thaw, 3); assert.equal(s.frozen, false);
      assert.equal(s.counters.pause, 0, 'o ciclo de vida gerou pausa');
      assert.ok(isNeutral(s.intent));
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}

for (const scheme of SCHEMES) {
  test(`9. rotação no meio do arrasto não trava o dedo — ${scheme}`, async () => {
    const b = await openBench('iPhone 15 retrato', { scheme, static: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      await t.down(1, w * 0.5, h * 0.6); await t.move(1, w * 0.5 + 50, h * 0.6);
      await b.wait(260);                                            // Um toque: deixa a rampa de intensidade chegar ao fim
      const before = await b.snap();
      assert.equal(before.debug.fingers.length, 1);

      await b.page.setViewportSize({ width: h, height: w });        // retrato → paisagem com o dedo na tela
      await fire(b, 'window', 'orientationchange');
      await b.wait(450);
      let s = await b.snap();
      assert.equal(s.viewport.w, h, 'o viewport não girou');
      assert.ok(s.counters.layout >= 1, 'faltou o evento layout');
      assert.equal(s.counters.pause, 0); assert.equal(s.counters.freeze, 0);
      assert.equal(s.paused, false); assert.equal(s.frozen, false);
      assert.equal(s.debug.fingers.length, 1, 'a rotação soltou o dedo');
      assert.deepEqual(s.intent, before.intent, 'o comando pulou sem o dedo se mexer');

      // o mesmo dedo, agora nas coordenadas novas: primeiro evento reancora, os seguintes comandam
      const nx = h * 0.5, ny = w * 0.5;
      await t.move(1, nx, ny);
      s = await b.snap();
      assert.deepEqual(s.intent, before.intent, 'o primeiro movimento depois da rotação deu um salto');
      await t.move(1, nx - 120, ny);
      s = await b.snap();
      if (scheme === 'umtoque') assert.ok(s.intent.steerY > 0, 'segurar deixou de subir');
      else assert.notDeepEqual(s.intent, before.intent, 'o dedo travou depois da rotação');
      await t.up(1);
      s = await b.snap();
      assert.equal(s.debug.fingers.length, 0, 'dedo preso depois da rotação');
      if (scheme !== 'umtoque') assert.ok(isNeutral(s.intent));

      await b.page.setViewportSize({ width: w, height: h });        // volta para retrato e joga de novo
      await b.wait(200);
      await t.down(1, w * 0.5, h * 0.6); await t.move(1, w * 0.5, h * 0.6 - 60);
      s = await b.snap();
      assert.equal(s.debug.fingers.length, 1);
      assert.ok(scheme === 'borda' ? s.intent.steerY === 0 : s.intent.steerY > 0);
      await t.up(1);
      s = await b.snap();
      assert.equal(s.counters.pause, 0); assert.equal(s.counters.freeze, 0);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}

for (const device of ['iPhone 15 paisagem', 'iPad (gen 7) paisagem']) {
  test(`4b. pagehide ou freeze sem o par de volta (QA-14): com a página visível o primeiro toque descongela, sem pausa; oculta, não — ${device}`, async () => {
    const b = await openBench(device, { scheme: 'direcao', recenter: 0 });
    try {
      const { w, h } = await b.size();
      const setVis = await installVisibility(b);
      const t = b.touch;
      await b.page.evaluate(() => { window.__why = []; window.__input.manager.on('thaw', (e) => window.__why.push(e.reason)); });
      const why = () => b.page.evaluate(() => window.__why.slice());

      for (const [target, type] of [['window', 'pagehide'], ['document', 'freeze']]) {
        const before = (await b.snap()).counters;
        // um dedo dirigindo quando a página "sai"
        await t.down(1, w * 0.4, h * 0.7); await t.move(1, w * 0.4 + 50, h * 0.7);
        await fire(b, target, type);                       // …e o par de volta (pageshow/resume) nunca chega
        let s = await b.snap();
        assert.equal(s.frozen, true); assert.equal(s.counters.freeze, before.freeze + 1);
        const steps = s.steps;
        await b.wait(200);
        s = await b.snap();
        assert.equal(s.steps, steps); assert.equal(s.frozen, true, `${type}: descongelou sozinho, sem gesto e sem evento de volta`);
        assert.equal(s.debug.active, false, 'congelado, não há comando do jogador');
        await t.upAll();                                   // levantar o dedo não é gesto de acordar
        assert.equal((await b.snap()).frozen, true, `${type}: soltar o dedo descongelou`);

        // página oculta: um toque sintético que chegue assim mesmo não descongela
        await b.page.evaluate(() => { window.__vis = 'hidden'; });
        await t.down(5, w * 0.5, h * 0.6); await t.up(5);
        s = await b.snap();
        assert.equal(s.frozen, true, `${type}: descongelou com a página oculta`);
        assert.equal(s.counters.thaw, before.thaw);
        await b.page.evaluate(() => { window.__vis = 'visible'; });   // sem disparar visibilitychange: só o gesto pode acordar

        // página visível: o primeiro toque acorda, não pausa, e já comanda
        await t.down(2, w * 0.4, h * 0.7);
        s = await b.snap();
        assert.equal(s.frozen, false, `${type}: o toque com a página visível não descongelou`);
        assert.equal(s.counters.thaw, before.thaw + 1); assert.equal(s.counters.freeze, before.freeze + 1);
        assert.equal(s.counters.pause, before.pause, `${type}: acordar abriu a pausa`); assert.equal(s.paused, false);
        assert.equal((await why()).pop(), 'gesto');
        assert.deepEqual(s.debug.fingers.map((f) => [f.id, f.role, f.dormant]), [[2, 'steer', false]], 'o toque que acordou tem de ser o dedo de direção, sem fantasma do dedo anterior');
        await t.move(2, w * 0.4, h * 0.7 - 60);
        s = await b.snap();
        assert.ok(s.intent.steerY > 0.5, 'o toque que acordou não comanda');
        await b.wait(120);
        assert.ok((await b.snap()).steps > steps, 'a simulação não retomou');
        await t.upAll();
        // acordado, toque nenhum conta como "volta" de novo
        await t.down(3, w * 0.5, h * 0.6); await t.up(3);
        assert.equal((await b.snap()).counters.thaw, before.thaw + 1);
      }
    } finally { await b.close(); }
  });
}

test('4c. congelado sem o par de volta (QA-14): clique do mouse e tecla também descongelam; Esc acorda e pausa (é o comando de pausa), seta só acorda', async () => {
  const b = await openBench(null, { scheme: 'direcao', static: 1 });
  try {
    const setVis = await installVisibility(b);
    void setVis;
    // mouse
    await fire(b, 'window', 'pagehide');
    assert.equal((await b.snap()).frozen, true);
    await b.page.mouse.move(400, 400);                       // mexer o mouse não é gesto de acordar
    assert.equal((await b.snap()).frozen, true, 'mover o mouse descongelou');
    await b.page.mouse.down();
    let s = await b.snap();
    assert.equal(s.frozen, false, 'o clique não descongelou'); assert.equal(s.counters.thaw, 1); assert.equal(s.counters.pause, 0);
    await b.page.mouse.up();
    // tecla de jogo
    await fire(b, 'window', 'pagehide');
    assert.equal((await b.snap()).frozen, true);
    await b.page.keyboard.down('ArrowUp');
    s = await b.snap();
    assert.equal(s.frozen, false, 'a tecla não descongelou'); assert.equal(s.counters.thaw, 2); assert.equal(s.counters.pause, 0);
    assert.equal(s.intent.steerY, 1, 'a tecla que acordou não comanda');
    await b.page.keyboard.up('ArrowUp');
    // Esc: acorda e, como sempre, pede a pausa — uma vez
    await fire(b, 'window', 'pagehide');
    await b.page.keyboard.press('Escape');
    s = await b.snap();
    assert.equal(s.frozen, false); assert.equal(s.counters.thaw, 3); assert.equal(s.counters.pause, 1);
  } finally { await b.close(); }
});

test('9b. resize sem rotação (barra de endereço, webview) no meio do arrasto não engole movimento', async () => {
  const b = await openBench('iPhone 15 retrato', { scheme: 'direcao', static: 1, trace: 1, side: 1 });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    const cx = w * 0.5, cy = h * 0.5;
    await t.down(1, cx, cy); await t.move(1, cx + 20, cy);
    const a = (await b.snap()).intent.steerX;
    // a barra de endereço some e volta, o webview dispara resize a cada passo do arrasto
    for (let i = 1; i <= 6; i++) {
      await b.page.setViewportSize({ width: w, height: h + (i % 2 ? 56 : 0) });
      await b.page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await t.move(1, cx + 20 + i * 5, cy);
      const s = await b.snap();
      assert.ok(s.intent.steerX > a, `passo ${i}: o movimento foi engolido pelo resize`);
      assert.equal(s.debug.fingers.length, 1);
    }
    let s = await b.snap();
    assert.ok(s.counters.layout >= 3);
    assert.equal(s.counters.pause, 0); assert.equal(s.counters.freeze, 0);
    await t.up(1);
    s = await b.snap();
    assert.ok(isNeutral(s.intent)); assert.equal(s.debug.fingers.length, 0);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
