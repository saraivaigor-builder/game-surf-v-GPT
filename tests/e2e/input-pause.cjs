'use strict';
// Requisitos 1 e 2: gesto de jogo NUNCA pausa; a pausa só sai de um toque que começa e termina no botão.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { SCHEMES, DEVICE_NAMES, openBench, closeBrowser } = require('./input-_lib.cjs');

after(closeBrowser);

/** Tudo o que um jogador faz com os dedos durante uma onda, inclusive por cima do botão de pausa. */
async function battery(b) {
  const { w, h } = await b.size();
  const pr = await b.pauseRect();
  const t = b.touch;

  // toque simples e toque demorado
  await t.down(1, w * 0.5, h * 0.6); await b.wait(30); await t.up(1);
  await t.down(1, w * 0.4, h * 0.7); await b.wait(320); await t.up(1);

  // arrasto longo que atravessa o botão de pausa e segue viagem
  await t.drag(1, w * 0.2, h * 0.85, pr.cx, pr.cy, 12);
  await t.drag(1, pr.cx, pr.cy, w * 0.3, h * 0.5, 6);
  await t.up(1);

  // arrasto que começa fora e TERMINA em cima do botão de pausa
  await t.drag(1, w * 0.5, h * 0.7, pr.cx, pr.cy, 10);
  await b.wait(20);
  await t.up(1);

  // flicks: encosta, um ou dois movimentos, solta, sem intervalo
  const dirs = [[90, 0], [-90, 0], [0, -110], [0, 110], [70, -70], [-60, 80]];
  for (const [dx, dy] of dirs) {
    await t.down(1, w * 0.5, h * 0.6);
    await t.move(1, w * 0.5 + dx * 0.5, h * 0.6 + dy * 0.5);
    await t.move(1, w * 0.5 + dx, h * 0.6 + dy);
    await t.up(1);
  }

  // dois dedos ao mesmo tempo, os dois arrastando; o segundo passa pelo botão e é solto em cima dele
  await t.down(1, w * 0.3, h * 0.75);
  await t.down(2, w * 0.7, h * 0.75);
  for (let i = 1; i <= 10; i++) {
    const k = i / 10;
    await t.moveMany({ 1: [w * 0.3 + 60 * Math.sin(k * 6), h * 0.75 - 80 * k], 2: [w * 0.7 + (pr.cx - w * 0.7) * k, h * 0.75 + (pr.cy - h * 0.75) * k] });
  }
  await t.up(2);
  await t.move(1, w * 0.5, h * 0.5);
  await t.up(1);

  // toque duplo e toque duplo com arrasto
  for (let k = 0; k < 2; k++) { await t.down(1, w * 0.6, h * 0.6); await b.wait(25); await t.up(1); await b.wait(60); }
  await t.down(1, w * 0.6, h * 0.6); await b.wait(25); await t.up(1); await b.wait(60);
  await t.drag(1, w * 0.6, h * 0.6, w * 0.6, h * 0.4, 5); await t.up(1);

  // toque colado na borda do botão, do lado de fora (cai na superfície de jogo)
  await t.down(1, pr.x - 16, pr.cy); await b.wait(40); await t.up(1);
  await t.down(1, pr.cx, pr.y + pr.h + 16); await b.wait(40); await t.up(1);

  // dois dedos cancelados pelo sistema
  await t.down(1, w * 0.3, h * 0.7); await t.down(2, w * 0.7, h * 0.6);
  await t.move(1, w * 0.35, h * 0.6);
  await t.cancelAll();
  await b.wait(380);   // tempo para qualquer clique de compatibilidade atrasado aparecer
}

for (const device of DEVICE_NAMES) {
  for (const scheme of SCHEMES) {
    test(`1. gestos de jogo não pausam — ${device} — ${scheme}`, async () => {
      const b = await openBench(device, { scheme });
      try {
        await battery(b);
        const s = await b.snap();
        assert.equal(s.counters.pause, 0, 'contador de pausa mexeu');
        assert.equal(s.paused, false, 'a bancada entrou em pausa');
        assert.equal(s.counters.freeze, 0, 'freeze indevido');
        assert.equal(s.counters.click + s.counters.clickCapture, 0, 'um clique chegou ao documento');
        assert.equal(s.debug.fingers.length, 0, 'sobrou dedo preso');
        assert.ok(s.debug.counts.start >= 18, 'a bateria não chegou à superfície');
        assert.deepEqual(b.errors, []);
      } finally { await b.close(); }
    });
  }
}

for (const device of DEVICE_NAMES) {
  test(`2. só o toque que começa e termina no botão pausa — ${device}`, async () => {
    const b = await openBench(device, { scheme: 'direcao', static: 1 });   // surfista parado: o Intent só depende dos dedos
    try {
      const { w, h } = await b.size();
      const pr = await b.pauseRect();
      const t = b.touch;
      const pauses = async () => (await b.snap()).counters.pause;

      // começa e termina dentro: exatamente uma pausa
      await t.down(1, pr.cx, pr.cy); await b.wait(40);
      assert.equal(await pauses(), 0, 'pausou no touchstart: tem de esperar o fim do toque');
      assert.equal((await b.snap()).debug.pausePressed, true);
      await t.up(1);
      let s = await b.snap();
      assert.equal(s.counters.pause, 1); assert.equal(s.paused, true); assert.deepEqual(s.pauseSources, ['touch']);
      assert.equal(s.debug.fingers.length, 0, 'o dedo do botão virou dedo de jogo');
      await b.wait(380);
      assert.equal(await pauses(), 1, 'pausa duplicada por clique atrasado');

      // de novo: retoma (a bancada alterna), e continua sendo exatamente um evento por toque
      await t.down(1, pr.cx + 6, pr.cy - 5); await t.move(1, pr.cx + 9, pr.cy - 2); await t.up(1);
      s = await b.snap();
      assert.equal(s.counters.pause, 2); assert.equal(s.paused, false);

      // começa fora (na superfície), termina dentro: nada
      await t.drag(1, w * 0.5, h * 0.7, pr.cx, pr.cy, 8); await t.up(1);
      assert.equal(await pauses(), 2, 'pausou com toque que começou fora do botão');

      // começa dentro, termina fora: nada
      await t.down(1, pr.cx, pr.cy); await t.drag(1, pr.cx, pr.cy, w * 0.4, h * 0.6, 8); await t.up(1);
      s = await b.snap();
      assert.equal(s.counters.pause, 2, 'pausou com toque que terminou fora do botão');
      assert.equal(s.debug.fingers.length, 0);
      assert.equal(s.intent.steerX, 0, 'o dedo do botão dirigiu a prancha'); assert.equal(s.intent.steerY, 0);

      // começa dentro, sai e volta: descartado de vez
      await t.down(1, pr.cx, pr.cy); await t.move(1, pr.cx - pr.w - 40, pr.cy + 60); await t.move(1, pr.cx, pr.cy); await t.up(1);
      assert.equal(await pauses(), 2, 'pausou depois de sair e voltar ao botão');

      // começa dentro e o sistema cancela: nada
      await t.down(1, pr.cx, pr.cy); await t.cancelAll();
      s = await b.snap();
      assert.equal(s.counters.pause, 2); assert.equal(s.debug.pausePressed, false);

      // 'click' puro no botão (clique fantasma de webview): nada, e nem chega ao documento
      await b.page.evaluate(() => {
        const btn = document.getElementById('pause');
        btn.click();
        btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      });
      s = await b.snap();
      assert.equal(s.counters.pause, 2, 'um clique pausou o jogo');
      assert.equal(s.counters.click + s.counters.clickCapture, 0, 'clique no botão de pausa chegou ao documento');

      // um dedo dirigindo + outro tocando o botão: uma pausa; o dedo de jogo não se perde
      await t.down(1, w * 0.4, h * 0.7); await t.move(1, w * 0.4 + 50, h * 0.7);
      const before = (await b.snap()).intent;
      assert.notEqual(before.steerX, 0);
      await t.down(2, pr.cx, pr.cy);
      s = await b.snap();
      assert.equal(s.debug.fingers.length, 1, 'o toque no botão entrou na lista de dedos de jogo');
      assert.equal(s.intent.action, false, 'o toque no botão virou ação');
      assert.deepEqual(s.intent, before);
      await t.up(2);
      s = await b.snap();
      assert.equal(s.counters.pause, 3); assert.equal(s.paused, true);
      assert.equal(s.debug.fingers.length, 1);
      await t.up(1);
      await t.down(1, pr.cx, pr.cy); await t.up(1);          // retoma
      s = await b.snap();
      assert.equal(s.counters.pause, 4); assert.equal(s.paused, false);

      // O fim do toque decide sozinho: termina fora sem nenhum touchmove no caminho (o sistema pode
      // engolir o movimento) = nada. Eventos sintéticos no botão; o par dentro/dentro é o controle.
      const tap = (dx, dy) => b.page.evaluate(({ dx, dy }) => {
        const btn = document.getElementById('pause'), r = btn.getBoundingClientRect();
        const mk = (x, y) => new Touch({ identifier: 41, target: btn, clientX: x, clientY: y });
        const a = mk(r.left + r.width / 2, r.top + r.height / 2), z = mk(r.left + r.width / 2 + dx, r.top + r.height / 2 + dy);
        btn.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, changedTouches: [a], touches: [a], targetTouches: [a] }));
        btn.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, changedTouches: [z], touches: [], targetTouches: [] }));
      }, { dx, dy });
      await tap(-pr.w - 120, pr.h + 120);
      s = await b.snap();
      assert.equal(s.counters.pause, 4, 'pausou com toque que terminou fora do botão sem touchmove no caminho');
      assert.equal(s.debug.pausePressed, false);
      await tap(3, -2);
      s = await b.snap();
      assert.equal(s.counters.pause, 5, 'o toque sintético dentro/dentro deveria pausar (controle)');
      assert.equal(s.counters.freeze, 0);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}
