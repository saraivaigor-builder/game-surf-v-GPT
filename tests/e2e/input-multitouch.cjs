'use strict';
// Requisitos 5 e 8: dois dedos independentes, papéis que não trocam, touchcancel solta só aquele
// dedo; o Intent volta ao descanso quando todos os dedos saem e está sempre quantizado em [−1, 1].
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { SCHEMES, DEVICE_NAMES, openBench, closeBrowser, syntheticTouch, checkIntent, isNeutral, rng } = require('./input-_lib.cjs');

after(closeBrowser);
const roles = (s) => Object.fromEntries(s.debug.fingers.map((f) => [f.id, f.role]));

for (const device of DEVICE_NAMES) {
  test(`5. direção e ação independentes; papéis não trocam quando os dedos se cruzam — ${device}`, async () => {
    const b = await openBench(device, { scheme: 'direcao', static: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      const ax = w * 0.3, ay = h * 0.7, bx = w * 0.75, by = h * 0.65;

      await t.down(1, ax, ay); await t.move(1, ax + 40, ay - 30);
      let s = await b.snap();
      const steer0 = { x: s.intent.steerX, y: s.intent.steerY };
      assert.ok(steer0.x !== 0 && steer0.y > 0); assert.equal(s.intent.action, false);

      await t.down(2, bx, by);
      s = await b.snap();
      assert.deepEqual(roles(s), { 1: 'steer', 2: 'action' });
      assert.equal(s.intent.action, true);
      assert.deepEqual({ x: s.intent.steerX, y: s.intent.steerY }, steer0, 'encostar o 2º dedo mexeu na direção');

      // o dedo de ação passeia pela tela e cruza por cima do dedo de direção
      for (const [x, y] of [[bx - 80, by], [ax + 40, ay - 30], [ax - 60, ay + 40], [w * 0.1, h * 0.4], [bx, by]]) {
        await t.move(2, x, y);
        s = await b.snap();
        assert.deepEqual({ x: s.intent.steerX, y: s.intent.steerY }, steer0, 'o dedo de ação alterou a direção');
        assert.equal(s.intent.action, true);
        assert.deepEqual(roles(s), { 1: 'steer', 2: 'action' }, 'papéis trocaram ao cruzar');
      }

      // o dedo de direção cruza para o outro lado da tela: a ação não se altera
      await t.move(1, ax + 40, ay + 30);
      await t.move(1, w * 0.9, h * 0.5);
      s = await b.snap();
      assert.equal(s.intent.action, true);
      assert.deepEqual(roles(s), { 1: 'steer', 2: 'action' });
      assert.ok(s.intent.steerX !== steer0.x || s.intent.steerY !== steer0.y, 'a direção não respondeu');
      const steer1 = { x: s.intent.steerX, y: s.intent.steerY };

      // soltar a ação não afeta a direção
      await t.up(2);
      s = await b.snap();
      assert.equal(s.intent.action, false);
      assert.deepEqual({ x: s.intent.steerX, y: s.intent.steerY }, steer1, 'soltar a ação mexeu na direção');

      // soltar a direção não afeta a ação, e o dedo que ficou NÃO vira direção
      await t.down(2, bx, by);
      await t.up(1);
      s = await b.snap();
      assert.equal(s.intent.action, true); assert.equal(s.intent.steerX, 0); assert.equal(s.intent.steerY, 0);
      await t.move(2, bx - 90, by - 90);
      s = await b.snap();
      assert.deepEqual(roles(s), { 2: 'action' }, 'o dedo de ação foi promovido a direção');
      assert.equal(s.intent.steerX, 0); assert.equal(s.intent.steerY, 0);

      // um dedo novo assume a direção; um terceiro é ignorado
      await t.down(3, ax, ay); await t.move(3, ax, ay - 50);
      await t.down(4, w * 0.5, h * 0.5); await t.move(4, w * 0.5 + 80, h * 0.5);
      s = await b.snap();
      assert.deepEqual(roles(s), { 2: 'action', 3: 'steer', 4: 'extra' });
      assert.ok(s.intent.steerY > 0); assert.equal(s.intent.steerX, 0, 'o terceiro dedo interferiu');
      await t.up(3);
      s = await b.snap();
      assert.deepEqual(roles(s), { 2: 'action', 4: 'extra' }, 'dedo extra foi promovido');
      assert.equal(s.intent.steerY, 0);
      await t.upAll();
      s = await b.snap();
      assert.ok(isNeutral(s.intent)); assert.equal(s.debug.fingers.length, 0);
      assert.equal(s.counters.pause, 0);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}

for (const scheme of SCHEMES) {
  test(`5b. touchcancel solta só aquele dedo — ${scheme}`, async () => {
    const b = await openBench('iPhone 15 paisagem', { scheme, static: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      await t.down(1, w * 0.3, h * 0.6); await t.move(1, w * 0.3 + 45, h * 0.6 - 10);
      await t.down(2, w * 0.7, h * 0.6);
      await b.wait(260);
      const both = await b.snap();
      assert.equal(both.intent.action, true);
      assert.ok(both.intent.steerX !== 0 || both.intent.steerY !== 0);

      // o sistema cancela só o dedo de ação
      await syntheticTouch(b.page, 'touchcancel', [2], [1]);
      let s = await b.snap();
      assert.deepEqual(roles(s), { 1: 'steer' }, 'touchcancel de um dedo derrubou o outro');
      assert.equal(s.intent.action, false);
      assert.equal(s.intent.steerX, both.intent.steerX); assert.equal(s.intent.steerY, both.intent.steerY);
      assert.equal(s.debug.counts.cancel, 1);
      assert.equal(s.counters.pause, 0, 'touchcancel pausou'); assert.equal(s.counters.freeze, 0);

      // o dedo cancelado pode voltar; agora o sistema cancela só o de direção
      await syntheticTouch(b.page, 'touchstart', [2], [1, 2]);
      s = await b.snap();
      assert.deepEqual(roles(s), { 1: 'steer', 2: 'action' });
      await syntheticTouch(b.page, 'touchcancel', [1], [2]);
      s = await b.snap();
      assert.deepEqual(roles(s), { 2: 'action' });
      assert.equal(s.intent.action, true);
      if (scheme !== 'umtoque') { assert.equal(s.intent.steerX, 0); assert.equal(s.intent.steerY, 0); }
      assert.equal(s.counters.pause, 0);
      await syntheticTouch(b.page, 'touchend', [2], []);
      await t.upAll();

      // cancelamento real (CDP) dos dois dedos de uma vez
      await t.down(1, w * 0.3, h * 0.6); await t.move(1, w * 0.3, h * 0.6 - 50); await t.down(2, w * 0.7, h * 0.6);
      await t.cancelAll();
      s = await b.snap();
      assert.equal(s.debug.fingers.length, 0);
      assert.equal(s.intent.action, false);
      assert.equal(s.counters.pause, 0); assert.equal(s.counters.freeze, 0); assert.equal(s.paused, false);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}

test("5c. papéis por lado ('lados') e inversão para canhotos", async () => {
  for (const canhoto of [0, 1]) {
    const b = await openBench('iPhone 15 paisagem', { scheme: 'direcao', roles: 'lados', canhoto, static: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      const steerX = canhoto ? w * 0.25 : w * 0.75, actionX = canhoto ? w * 0.75 : w * 0.25;
      // o primeiro dedo cai no lado da AÇÃO: é ação, não direção
      await t.down(1, actionX, h * 0.6); await t.move(1, actionX + 40, h * 0.6 - 40);
      let s = await b.snap();
      assert.deepEqual(roles(s), { 1: 'action' }, `canhoto=${canhoto}`);
      assert.equal(s.intent.action, true); assert.equal(s.intent.steerX, 0); assert.equal(s.intent.steerY, 0);
      await t.down(2, steerX, h * 0.6); await t.move(2, steerX, h * 0.6 - 50);
      s = await b.snap();
      assert.deepEqual(roles(s), { 1: 'action', 2: 'steer' });
      assert.ok(s.intent.steerY > 0);
      // cruzam de lado: cada um mantém o papel com que nasceu
      await t.moveMany({ 1: [steerX, h * 0.5], 2: [actionX, h * 0.5] });
      s = await b.snap();
      assert.deepEqual(roles(s), { 1: 'action', 2: 'steer' });
      // segundo dedo no lado da direção já ocupado: extra
      await t.down(3, steerX + 20, h * 0.4);
      s = await b.snap();
      assert.equal(roles(s)[3], 'extra');
      await t.upAll();
      assert.ok(isNeutral((await b.snap()).intent));
    } finally { await b.close(); }
  }
});

test('8. descanso: todos os dedos fora ⇒ neutro (Direção e Borda) / descida automática só na água (Um toque)', async () => {
  for (const scheme of SCHEMES) {
    const b = await openBench('iPhone 15 retrato', { scheme, static: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      await t.down(1, w * 0.5, h * 0.6); await t.move(1, w * 0.5 + 60, h * 0.6 - 60);
      await t.down(2, w * 0.2, h * 0.8);
      await t.up(1); await t.up(2);
      let s = await b.snap();
      assert.equal(s.debug.fingers.length, 0);
      assert.equal(s.intent.action, false);
      if (scheme === 'umtoque') {
        assert.ok(s.intent.steerX > 0 && s.intent.steerY < 0, 'Um toque solto na face deve descer a linha');
        for (const phase of ['air', 'wipeout', 'out']) {
          await b.setMock({ phase });
          assert.ok(isNeutral((await b.snap()).intent), `Um toque deveria ser neutro em '${phase}'`);
        }
        await b.setMock({ phase: 'face' });
      } else assert.ok(isNeutral(s.intent), `${scheme} não voltou ao neutro`);
      // desligado, é neutro em qualquer esquema, com ou sem dedo
      await t.down(1, w * 0.5, h * 0.6); await t.move(1, w * 0.5 + 60, h * 0.6 - 60);
      await b.page.evaluate(() => window.__input.manager.setEnabled(false));
      assert.ok(isNeutral((await b.snap()).intent), 'setEnabled(false) não neutralizou');
      await t.upAll();
      await b.page.evaluate(() => window.__input.manager.setEnabled(true));
    } finally { await b.close(); }
  }
});

for (const scheme of SCHEMES) {
  test(`8b. bateria aleatória: Intent sempre em [−1, 1], na grade de 1/127, módulo ≤ 1 — ${scheme}`, async () => {
    const b = await openBench('iPhone 15 paisagem', { scheme, trace: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      const rand = rng(20261224 + scheme.length);
      const down = new Set();
      const px = () => 20 + rand() * (w - 40), py = () => h * 0.25 + rand() * (h * 0.7);
      let samples = 0;
      for (let i = 0; i < 260; i++) {
        const r = rand();
        const ids = [...down];
        if ((r < 0.22 && down.size < 3) || down.size === 0) { const id = [1, 2, 3].find((k) => !down.has(k)); down.add(id); await t.down(id, px(), py()); }
        else if (r < 0.9) { const id = ids[Math.floor(rand() * ids.length)]; await t.move(id, px(), py()); }
        else { const id = ids[Math.floor(rand() * ids.length)]; down.delete(id); await t.up(id); }
        if (i % 4 === 0) { checkIntent(assert, (await b.snap()).intent, `passo ${i}`); samples++; }
      }
      await t.upAll();
      const s = await b.snap();
      assert.equal(s.debug.fingers.length, 0);
      assert.equal(s.intent.action, false);
      if (scheme !== 'umtoque') assert.ok(isNeutral(s.intent));
      // tudo o que foi lido DENTRO dos eventos de toque também está na grade
      const trace = await b.page.evaluate(() => window.__input.trace);
      assert.ok(trace.length > 200);
      for (const e of trace) checkIntent(assert, e, `evento ${e.type}`);
      assert.ok(samples > 50);
      assert.equal(s.counters.pause, 0); assert.equal(s.counters.click + s.counters.clickCapture, 0);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}
