'use strict';
// Desktop: teclado (setas/WASD, Espaço, Shift, Esc/P), mouse (Pointer Events só de mouse) e gamepad.
// O gamepad é um dublê: navigator.getGamepads é substituído por script (não há controle no headless).
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openBench, closeBrowser, isNeutral, checkIntent, quant } = require('./input-_lib.cjs');

after(closeBrowser);
const Q = quant(Math.SQRT1_2);

test('teclado: setas e WASD dirigem na tela, Espaço é ação, Shift suaviza, e nada rola a página', async () => {
  for (const side of [-1, 1]) {
    const b = await openBench(null, { scheme: 'direcao', static: 1, side, tall: 1 });
    try {
      const kb = b.page.keyboard;
      const hold = async (keys) => { for (const k of keys) await kb.down(k); const s = await b.snap(); for (const k of keys) await kb.up(k); return s.intent; };
      assert.ok(isNeutral((await b.snap()).intent));
      for (const [up, down, left, right] of [['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], ['KeyW', 'KeyS', 'KeyA', 'KeyD']]) {
        assert.deepEqual(await hold([up]), { steerX: 0, steerY: 1, action: false });
        assert.deepEqual(await hold([down]), { steerX: 0, steerY: -1, action: false });
        assert.deepEqual(await hold([right]), { steerX: side, steerY: 0, action: false }, 'direita da tela = lado da onda');
        assert.deepEqual(await hold([left]), { steerX: -side, steerY: 0, action: false });
        const diag = await hold([up, right]);
        checkIntent(assert, diag);
        assert.ok(Math.abs(diag.steerX - side * Q) <= 1 / 127 + 1e-9 && Math.abs(diag.steerY - Q) <= 1 / 127 + 1e-9, 'diagonal normalizada');
        assert.ok(isNeutral(await hold([left, right])), 'opostos se anulam');
      }
      assert.deepEqual(await hold(['Space']), { steerX: 0, steerY: 0, action: true });
      assert.deepEqual(await hold(['ArrowUp', 'Space']), { steerX: 0, steerY: 1, action: true });
      const soft = await hold(['ArrowUp', 'ShiftLeft']);
      assert.equal(soft.steerY, quant(0.5), 'Shift = meia intensidade');
      assert.ok(isNeutral((await b.snap()).intent), 'soltar as teclas volta ao neutro');
      // active: há comando do jogador enquanto uma tecla de direção ou de ação está apertada (Shift sozinho não é comando)
      const active = async (keys) => { for (const k of keys) await kb.down(k); const s = await b.snap(); for (const k of keys) await kb.up(k); return s.debug.active; };
      assert.equal((await b.snap()).debug.active, false);
      assert.equal(await active(['ArrowUp']), true); assert.equal(await active(['Space']), true);
      assert.equal(await active(['ArrowLeft', 'ArrowRight']), true, 'opostos se anulam no Intent, mas o jogador está comandando');
      assert.equal(await active(['ShiftLeft']), false);
      assert.equal((await b.snap()).debug.active, false, 'soltou as teclas e active continuou verdadeiro');
      // setas e espaço não rolam a página (documento rolável de propósito)
      for (let i = 0; i < 6; i++) { await kb.press('ArrowDown'); await kb.press('Space'); }
      const s = await b.snap();
      assert.deepEqual(s.scroll, { x: 0, y: 0, top: 0 });
      assert.equal(s.counters.pause, 0);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  }
});

test('teclado: Esc e P pausam uma vez por toque de tecla; digitar num campo de texto não pausa', async () => {
  const b = await openBench(null, { scheme: 'direcao', static: 1 });
  try {
    const kb = b.page.keyboard;
    await kb.press('Escape');
    let s = await b.snap();
    assert.equal(s.counters.pause, 1); assert.deepEqual(s.pauseSources, ['keyboard']); assert.equal(s.paused, true);
    await kb.press('KeyP');
    s = await b.snap();
    assert.equal(s.counters.pause, 2); assert.equal(s.paused, false);
    // tecla segurada (repetição automática) não dispara de novo
    await kb.down('KeyP'); await kb.down('KeyP'); await kb.down('KeyP'); await kb.up('KeyP');
    assert.equal((await b.snap()).counters.pause, 3);
    await kb.press('Escape');
    assert.equal((await b.snap()).counters.pause, 4);
    // atalhos do navegador (Ctrl+P) não são do jogo
    await b.page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', ctrlKey: true, bubbles: true })));
    assert.equal((await b.snap()).counters.pause, 4);
    // digitando o nome num campo de texto
    await b.page.evaluate(() => { const i = document.createElement('input'); i.id = 'nome'; i.style.cssText = 'position:fixed;left:10px;top:300px;z-index:9'; i.setAttribute('data-input-allow-click', ''); document.body.appendChild(i); i.focus(); });
    await kb.type('pipa ');
    s = await b.snap();
    assert.equal(s.counters.pause, 4, 'digitar "p" num campo de texto pausou');
    assert.equal(await b.page.evaluate(() => document.getElementById('nome').value), 'pipa ', 'o jogo engoliu teclas do campo de texto');
    assert.ok(isNeutral(s.intent));
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('teclado: decolagem e pouso exigem apertar a tecla de novo (mesma regra do toque)', async () => {
  const b = await openBench(null, { scheme: 'direcao', static: 1, side: 1 });
  try {
    const kb = b.page.keyboard;
    await b.setMock({ phase: 'face' });
    await kb.down('ArrowUp');
    assert.equal((await b.snap()).intent.steerY, 1);
    await b.setMock({ phase: 'air' });
    assert.ok(isNeutral((await b.snap()).intent), 'subir segurado virou flip');
    await kb.down('ArrowRight');
    assert.deepEqual((await b.snap()).intent, { steerX: 1, steerY: 0, action: false });
    await kb.up('ArrowUp'); await kb.down('ArrowUp');
    assert.ok((await b.snap()).intent.steerY > 0);
    await kb.up('ArrowUp'); await kb.up('ArrowRight');
  } finally { await b.close(); }
});

test('mouse: botão esquerdo dirige, direito é ação, sem clique no documento; pausa por pressionar e soltar no botão', async () => {
  const b = await openBench(null, { scheme: 'direcao', static: 1, side: 1 });
  try {
    const m = b.page.mouse;
    const R = (await b.snap()).debug.radius;
    await m.move(600, 400);
    assert.ok(isNeutral((await b.snap()).intent), 'mouse solto não comanda');
    await m.down(); await m.move(600 + R + 5, 400);
    let s = await b.snap();
    assert.deepEqual(s.intent, { steerX: 1, steerY: 0, action: false });
    assert.equal(s.debug.fingers[0].id, 'mouse'); assert.equal(s.debug.fingers[0].touch, false);
    await m.down({ button: 'right' });
    s = await b.snap();
    assert.equal(s.intent.action, true); assert.equal(s.intent.steerX, 1);
    await m.up({ button: 'right' });
    s = await b.snap();
    assert.equal(s.intent.action, false); assert.equal(s.intent.steerX, 1, 'soltar o botão direito soltou a direção');
    await m.move(600, 300);
    assert.ok((await b.snap()).intent.steerY > 0);
    await m.up();
    s = await b.snap();
    assert.ok(isNeutral(s.intent)); assert.equal(s.debug.fingers.length, 0);
    await b.wait(100);
    s = await b.snap();
    assert.equal(s.counters.click + s.counters.clickCapture, 0, 'clique do mouse na superfície chegou ao documento');
    assert.equal(s.counters.contextmenuOpen, 0, 'menu de contexto abriu com o botão direito');
    assert.equal(s.counters.pause, 0);

    const pr = await b.pauseRect();
    // pressiona na superfície, solta no botão: nada
    await m.move(pr.cx - 200, pr.cy + 200); await m.down(); await m.move(pr.cx, pr.cy); await m.up();
    assert.equal((await b.snap()).counters.pause, 0);
    // pressiona no botão, solta fora: nada
    await m.move(pr.cx, pr.cy); await m.down(); await m.move(pr.cx - 200, pr.cy + 200); await m.up();
    s = await b.snap();
    assert.equal(s.counters.pause, 0); assert.equal(s.debug.fingers.length, 0, 'o mouse no botão de pausa dirigiu a prancha');
    // pressiona e solta no botão: uma pausa
    await m.move(pr.cx, pr.cy); await m.down(); await m.up();
    s = await b.snap();
    assert.equal(s.counters.pause, 1); assert.deepEqual(s.pauseSources, ['mouse']);
    await b.wait(100);
    assert.equal((await b.snap()).counters.pause, 1, 'o clique do mouse pausou de novo');
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('gamepad (dublê): analógico esquerdo dirige, A é ação, Start pausa uma vez por aperto', async () => {
  const b = await openBench(null, { scheme: 'direcao', static: 1, side: -1 });
  try {
    await b.page.evaluate(() => {
      const pad = { connected: true, mapping: 'standard', id: 'dublê', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      window.__pad = pad;
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
      window.dispatchEvent(new Event('gamepadconnected'));
    });
    const set = (patch) => b.page.evaluate((p) => {
      if (p.axes) window.__pad.axes = p.axes;
      for (const k of Object.keys(p.buttons || {})) window.__pad.buttons[k] = { pressed: p.buttons[k], value: p.buttons[k] ? 1 : 0 };
    }, patch);
    const read = async () => { await b.wait(60); return b.snap(); };

    let s = await read();
    assert.equal(s.debug.gamepad.connected, true); assert.ok(isNeutral(s.intent));
    assert.equal(s.debug.active, false, 'controle ligado e parado não é comando');
    await set({ axes: [0.1, -0.05, 0, 0] });
    s = await read();
    assert.ok(isNeutral(s.intent), 'zona morta do analógico'); assert.equal(s.debug.active, false, 'analógico na zona morta contou como comando');
    await set({ axes: [1, 0, 0, 0] });
    s = await read();
    assert.deepEqual(s.intent, { steerX: -1, steerY: 0, action: false }, 'direita no analógico numa direita = contra a linha');
    assert.equal(s.debug.active, true, 'analógico no fim do curso e active falso');
    await set({ axes: [0, -1, 0, 0] });
    assert.deepEqual((await read()).intent, { steerX: 0, steerY: 1, action: false }, 'analógico para cima = subir a face');
    await set({ axes: [0.5, 0, 0, 0] });
    s = await read();
    assert.ok(s.intent.steerX < -0.1 && s.intent.steerX > -0.6, 'meio curso = intensidade parcial');
    checkIntent(assert, s.intent);
    await set({ axes: [0.9, -0.9, 0, 0] });
    s = await read();
    checkIntent(assert, s.intent, 'canto do analógico');
    await set({ axes: [0, 0, 0, 0], buttons: { 0: true } });
    s = await read();
    assert.deepEqual(s.intent, { steerX: 0, steerY: 0, action: true }); assert.equal(s.debug.active, true, 'botão de ação apertado e active falso');
    await set({ buttons: { 0: false, 14: true } });          // direcional para a esquerda
    assert.deepEqual((await read()).intent, { steerX: 1, steerY: 0, action: false });
    await set({ buttons: { 14: false, 9: true } });
    s = await read();
    assert.equal(s.counters.pause, 1); assert.deepEqual(s.pauseSources, ['gamepad']);
    await b.wait(200);
    assert.equal((await b.snap()).counters.pause, 1, 'Start segurado repetiu a pausa');
    await set({ buttons: { 9: false } }); await read();
    await set({ buttons: { 9: true } });
    assert.equal((await read()).counters.pause, 2);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
