// QA 4b — entrada integrada ao jogo: os três esquemas (Direção, Borda, Um toque), canhoto, inverter Y,
// sensibilidade nos extremos, gestos rápidos/longos/bruscos, dedo entrando pela borda, 3+ dedos, touchcancel,
// troca de esquema no meio da onda, teclado e mouse. O que se mede é o caminho inteiro: toque real (CDP) →
// módulo de entrada → intenção → surfista na onda (a lição "A linha" dá sempre a mesma onda).
//   node tests/e2e/qa-entrada.cjs [porta=5192] [--verboso]
// Chromium headless, toque emulado. Não é aparelho físico: nada aqui mede conforto, alcance do polegar ou atraso.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-entrada');
const W = 844, H = 390;

(async () => {
  const s = await qa.open({ coach: false });
  await s.ev(() => { const g = window.__game; g.action('licao', { id: 'linha' }); g.manualFrame(1 / 60); });   // para o laço: o teste adianta a onda

  const set = (key, value) => s.ev(([key, value]) => window.__game.action('ajuste', { key, value }), [key, value]);
  const restart = () => s.ev(() => { const g = window.__game; g.action('licao', { id: 'linha' }); g.advance(150); g.manualFrame(1 / 60); return g.state; });
  const read = () => s.ev(() => { const g = window.__game; const i = g.input.intent(); const st = g.run.ride.state; return { x: i.steerX, y: i.steerY, a: i.action, u: st.u, heading: st.heading, phase: st.phase, fingers: g.input.debug().fingers.map((f) => f.role) }; });
  const adv = (n) => s.ev((n) => { const g = window.__game; g.advance(n); const st = g.run.ride.state; return { u: st.u, s: st.s, t: st.t, phase: st.phase, speed: st.speed, heading: st.heading }; }, n);
  const down = (pts) => s.touch('touchStart', pts);
  const move = (pts) => s.touch('touchMove', pts);
  const up = (pts = []) => s.touch('touchEnd', pts);
  /** Dedo em `a`, arrasta até `b` em n passos, segura; adianta a onda `steps`; devolve intenção e estado. */
  async function held(a, b, steps = 200, n = 6) {
    await restart();
    await down([[a[0], a[1], 1]]);
    if (b) for (let i = 1; i <= n; i++) await move([[a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, 1]]);
    const i0 = await read();
    const st = await adv(steps);
    const i1 = await read();
    await up();
    return { i0, i1, st };
  }
  const finite = (i) => [i.x, i.y].every((v) => Number.isFinite(v) && Math.abs(v) <= 1.0001) && Math.hypot(i.x, i.y) <= 1.01;

  // ───────────── esquemas ─────────────
  await t.step('Direção', async () => {
    await set('scheme', 'direcao'); await set('invertY', false); await set('grip', 'livre'); await set('lefty', false); await set('sensitivity', 1);
    const none = await (async () => { await restart(); return adv(200); })();
    const upG = await held([420, 240], [420, 130]);
    const dnG = await held([420, 160], [420, 270]);
    t.check(finite(upG.i0) && Math.hypot(upG.i0.x, upG.i0.y) > 0.5, 'Direção: arrastar 110 px gera comando forte', { detail: JSON.stringify(upG.i0) });
    t.check(upG.st.u - dnG.st.u > 0.08, 'Direção: arrastar para cima sobe a face, para baixo desce', { detail: `u(cima) ${upG.st.u.toFixed(2)} · u(baixo) ${dnG.st.u.toFixed(2)} · u(sem toque) ${none.u.toFixed(2)}` });
    await set('invertY', true);
    const upI = await held([420, 240], [420, 130]);
    const dnI = await held([420, 160], [420, 270]);
    t.check(dnI.st.u - upI.st.u > 0.08, 'Direção + inverter Y: arrastar para baixo sobe a face', { detail: `u(cima) ${upI.st.u.toFixed(2)} · u(baixo) ${dnI.st.u.toFixed(2)}` });
    await set('invertY', false);
    // sensibilidade: o mesmo arrasto curto rende mais comando com a sensibilidade alta
    const mag = {};
    for (const v of [0.4, 1, 2.5]) { await set('sensitivity', v); const g = await held([420, 220], [420, 195], 1, 3); mag[v] = +Math.hypot(g.i0.x, g.i0.y).toFixed(3); }
    t.check(mag[0.4] < mag[1] && mag[1] < mag[2.5], 'sensibilidade: arrasto de 25 px rende mais comando quanto maior a sensibilidade (0,4 < 1 < 2,5)', { detail: JSON.stringify(mag) });
    // valores absurdos não quebram o controle
    const weird = [];
    for (const v of [0, -3, 99, null, 'alta', NaN]) { await set('sensitivity', v); const st = await s.ev(() => window.__game.input.settings.sensitivity); const g = await held([420, 220], [420, 150], 1, 3); weird.push([String(v), st, +Math.hypot(g.i0.x, g.i0.y).toFixed(2)]); if (!finite(g.i0) || !(st >= 0.4 && st <= 2.5)) t.check(false, `sensibilidade ${String(v)}: o controle continua válido`, { bug: 'QA-22', detail: JSON.stringify([st, g.i0]) }); }
    t.check(true, 'sensibilidade fora da faixa (0, −3, 99, nulo, texto, NaN): o controle mantém um valor entre 0,4 e 2,5');
    t.note(`sensibilidade absurda → valor no controle → comando: ${JSON.stringify(weird)}`);
    // (o perfil guarda o valor cru; a interface só oferece valores da faixa, então isto não chega ao jogador)
    t.note(`o perfil guardou sensitivity = ${JSON.stringify(await s.ev(() => window.__game.profile.settings.sensitivity))} depois do valor absurdo: o controle sanea, o perfil não`);
    await set('sensitivity', 1);
  });

  await t.step('Um toque', async () => {
    await set('scheme', 'umtoque');
    await restart(); const none = await adv(260);
    const hold = await held([600, 250], null, 260);
    t.check(hold.st.u - none.u > 0.08, 'Um toque: segurar o dedo sobe a face; sem toque a prancha desce/descansa', { detail: `u(segurando) ${hold.st.u.toFixed(2)} · u(sem toque) ${none.u.toFixed(2)}` });
    const inv = await (async () => { await set('invertY', true); const r = await held([600, 250], null, 260); await set('invertY', false); return r; })();
    t.note(`Um toque + inverter Y: u(segurando) ${inv.st.u.toFixed(2)} (sem inverter ${hold.st.u.toFixed(2)})`);
    await set('scheme', 'direcao');
  });

  await t.step('Borda', async () => {
    await set('scheme', 'borda');
    const r = await held([420, 220], [520, 220]);
    const l = await held([420, 220], [320, 220]);
    t.check(finite(r.i0) && finite(l.i0) && Math.hypot(r.i0.x, r.i0.y) > 0.4 && Math.hypot(l.i0.x, l.i0.y) > 0.4, 'Borda: arrastar para os lados gera comando', { detail: JSON.stringify([r.i0, l.i0]) });
    t.check(Math.abs(r.st.u - l.st.u) > 0.08, 'Borda: arrastar para a direita e para a esquerda levam a prancha para lados opostos da face', { detail: `u(direita) ${r.st.u.toFixed(2)} · u(esquerda) ${l.st.u.toFixed(2)}` });
    await set('scheme', 'direcao');
  });

  // ───────────── pegada: livre × lados, destro × canhoto ─────────────
  await t.step('papéis dos dedos', async () => {
    const roles = async (pts) => { await restart(); await down(pts); const r = await read(); await up(); return r; };
    await set('grip', 'livre');
    const two = await roles([[200, 250, 1], [650, 250, 2]]);
    t.check(two.fingers[0] === 'steer' && two.fingers[1] === 'action' && two.a === true, 'pegada livre: 1º dedo dirige, 2º dedo é ação', { detail: JSON.stringify(two.fingers) });
    await set('grip', 'lados'); await set('lefty', false);
    const L = await roles([[200, 250, 1]]), R = await roles([[650, 250, 1]]);
    t.check(L.fingers[0] !== R.fingers[0] && R.fingers[0] === 'steer', 'pegada lados (destro): metade direita dirige, metade esquerda é ação', { detail: JSON.stringify([L.fingers, R.fingers]) });
    await set('lefty', true);
    const L2 = await roles([[200, 250, 1]]), R2 = await roles([[650, 250, 1]]);
    t.check(L2.fingers[0] === 'steer' && R2.fingers[0] === 'action', 'pegada lados (canhoto): os lados trocam', { detail: JSON.stringify([L2.fingers, R2.fingers]) });
    const hud = await s.ev(() => { const el = document.querySelector('.hud__pausa'); const r = el.getBoundingClientRect(); return { left: r.left, canhoto: !!document.querySelector('.hud--canhoto') }; });
    t.check(hud.canhoto && hud.left < 100, 'canhoto: o botão de pausa troca de canto', { detail: JSON.stringify(hud) });
    await set('lefty', false); await set('grip', 'livre');
  });

  // ───────────── gestos difíceis ─────────────
  await t.step('gestos', async () => {
    await restart();
    const log = [];
    const probe = async (label) => { const r = await read(); log.push([label, r.x, r.y, r.fingers.length]); if (!finite(r)) t.check(false, `${label}: comando válido`, { bug: 'QA-22', detail: JSON.stringify(r) }); return r; };
    // rápido: 320 px em dois eventos
    await down([[300, 300, 1]]); await move([[300, 140, 1]]); await move([[300, -20 + 0, 1]]); await probe('gesto rápido'); await up();
    // longo: atravessa a tela inteira em 60 passos e continua além da borda
    await down([[20, 370, 1]]); for (let i = 1; i <= 60; i++) await move([[20 + i * 14, 370 - i * 6, 1]]); const far = await probe('gesto longo'); await up();
    t.check(Math.hypot(far.x, far.y) > 0.9, 'gesto longo até fora da tela: o comando satura em vez de se perder', { detail: JSON.stringify(far) });
    // inversões bruscas: a última direção vence
    await down([[420, 200, 1]]);
    let last = null;
    for (let i = 0; i < 24; i++) { await move([[420, i % 2 ? 110 : 290, 1]]); last = i % 2 ? 'cima' : 'baixo'; }
    const zig = await probe('inversão brusca');
    await move([[420, 110, 1]]); const upZ = await probe('inversão: cima');
    await move([[420, 290, 1]]); const dnZ = await probe('inversão: baixo');
    await up();
    t.check(Math.sign(upZ.y) !== Math.sign(dnZ.y) && upZ.y !== 0 && dnZ.y !== 0, 'inversões bruscas (24 em sequência): a direção do comando acompanha o último movimento', { detail: JSON.stringify([zig, upZ, dnZ, last]) });
    // dedo entrando pelas bordas e nos cantos
    for (const p of [[0, 200], [W - 1, 200], [300, 0], [300, H - 1], [0, 0], [0, H - 1]]) {
      await down([[p[0], p[1], 1]]); await move([[Math.min(W - 1, Math.max(0, p[0] + (p[0] < 400 ? 80 : -80))), Math.min(H - 1, Math.max(0, p[1] + (p[1] < 200 ? 60 : -60))), 1]]);
      const r = await probe(`borda ${p}`); await up();
      if (r.fingers.length !== 1 || Math.hypot(r.x, r.y) < 0.2) t.check(false, `dedo entrando pela borda em ${p}: vira dedo de direção`, { bug: 'QA-23', detail: JSON.stringify(r) });
    }
    t.check(true, 'dedo entrando pelas quatro bordas e pelos cantos esquerdos: lido como dedo de direção');
    // em cima do HUD (placar no alto à esquerda, combo, aviso): o dedo é do jogo
    const hudPts = await s.ev(() => [...document.querySelectorAll('.hud__placar, .hud__centro, .hud__combo, .hud__onda')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left + Math.max(4, r.width / 2)), Math.round(r.top + Math.max(4, r.height / 2))]; }).filter((p) => p[0] > 0 && p[1] > 0));
    let hudOk = true;
    for (const p of hudPts) { await down([[p[0], p[1], 1]]); await move([[p[0] + 60, p[1] + 50, 1]]); const r = await probe(`HUD ${p}`); await up(); if (r.fingers.length !== 1) hudOk = false; }
    t.check(hudOk && hudPts.length > 0, `toque em cima do HUD (${hudPts.length} elementos): chega ao controle`, { bug: 'QA-08', detail: JSON.stringify(log.filter((x) => String(x[0]).startsWith('HUD'))) });
    // 3, 4, 5 dedos
    for (const n of [3, 4, 5]) {
      const pts = Array.from({ length: n }, (_, i) => [150 + i * 130, 120 + (i % 2) * 150, i + 1]);
      await down(pts); await move(pts.map((p) => [p[0] + 30, p[1] - 30, p[2]])); const r = await probe(`${n} dedos`); await up();
      const after = await read();
      if (after.fingers.length !== 0 || after.x !== 0 || after.y !== 0 || after.a) t.check(false, `${n} dedos: ao soltar tudo, o controle volta ao neutro`, { bug: 'QA-09', detail: JSON.stringify(after) });
      if (!finite(r)) t.check(false, `${n} dedos: comando válido`, { detail: JSON.stringify(r) });
    }
    t.check(true, '3, 4 e 5 dedos: comando válido e neutro ao soltar');
    // touchcancel no meio do gesto
    await down([[300, 250, 1]]); await move([[300, 150, 1]]); const before = await probe('antes do cancel');
    await s.touch('touchCancel', []);
    const after = await read();
    t.check(Math.hypot(before.x, before.y) > 0.3 && after.fingers.length === 0 && after.x === 0 && after.y === 0 && !after.a, 'touchcancel no meio do arrasto: o dedo some e o comando volta ao neutro', { bug: 'QA-09', detail: JSON.stringify([before, after]) });
    await down([[300, 250, 1]]); await move([[300, 150, 1]]); const again = await probe('depois do cancel'); await up();
    t.check(Math.hypot(again.x, again.y) > 0.3, 'depois do touchcancel, o toque seguinte funciona', { detail: JSON.stringify(again) });
    // troca de esquema e de ajustes com o dedo na tela
    await down([[300, 250, 1]]); await move([[300, 160, 1]]);
    for (const sc of ['borda', 'umtoque', 'direcao']) { await set('scheme', sc); await probe(`troca para ${sc} com dedo na tela`); }
    await set('lefty', true); await set('invertY', true); await set('grip', 'lados'); await probe('ajustes trocados com dedo na tela');
    await up(); await set('lefty', false); await set('invertY', false); await set('grip', 'livre');
    const clean = await read();
    t.check(clean.fingers.length === 0 && clean.x === 0 && clean.y === 0, 'troca de esquema/ajustes com o dedo na tela: sem erro e neutro ao soltar', { detail: JSON.stringify(clean) });
  });

  // ───────────── teclado e mouse ─────────────
  await t.step('teclado e mouse', async () => {
    await restart();
    const kb = s.page.keyboard;
    await kb.down('ArrowUp'); const kUp = await read(); await kb.up('ArrowUp');
    await kb.down('ArrowDown'); const kDn = await read(); await kb.up('ArrowDown');
    await kb.down('KeyA'); const kA = await read(); await kb.up('KeyA');
    await kb.down('KeyD'); const kD = await read(); await kb.up('KeyD');
    await kb.down('Space'); const kSp = await read(); await kb.up('Space');
    const kNone = await read();
    t.check(kUp.y !== 0 && Math.sign(kUp.y) === -Math.sign(kDn.y) && kA.x !== 0 && Math.sign(kA.x) === -Math.sign(kD.x), 'teclado: setas/WASD comandam nos quatro sentidos', { detail: JSON.stringify([kUp, kDn, kA, kD]) });
    t.check(kSp.a === true && kNone.a === false && kNone.x === 0 && kNone.y === 0, 'teclado: Espaço é a ação; ao soltar tudo, neutro', { detail: JSON.stringify([kSp, kNone]) });
    // teclado no ar: subir e descer de verdade
    await restart(); await kb.down('ArrowUp'); const a = await adv(200); await kb.up('ArrowUp');
    await restart(); await kb.down('ArrowDown'); const b = await adv(200); await kb.up('ArrowDown');
    t.check(Math.abs(a.u - b.u) > 0.08, 'teclado: seta para cima e seta para baixo levam a lados opostos da face', { detail: `u ${a.u.toFixed(2)} × ${b.u.toFixed(2)}` });
    // tecla presa quando a janela perde o foco
    await restart(); await kb.down('ArrowUp'); await s.ev(() => window.dispatchEvent(new Event('blur'))); const blurred = await read(); await kb.up('ArrowUp');
    t.check(blurred.x === 0 && blurred.y === 0, 'teclado: perder o foco da janela solta as teclas (nada de tecla presa)', { bug: 'QA-09', detail: JSON.stringify(blurred) });
    // dedo tem prioridade sobre o teclado
    await kb.down('ArrowDown'); await down([[400, 250, 1]]); await move([[400, 150, 1]]); const both = await read(); await up(); await kb.up('ArrowDown');
    t.check(Math.sign(both.y) === Math.sign(kUp.y), 'dedo na tela tem prioridade sobre o teclado', { detail: JSON.stringify(both) });
    // mouse
    const m = s.page.mouse;
    await restart(); await m.move(400, 250); await m.down(); await m.move(400, 150, { steps: 5 }); const mUp = await read(); await m.up();
    const mNone = await read();
    t.check(Math.hypot(mUp.x, mUp.y) > 0.3 && mNone.x === 0 && mNone.y === 0, 'mouse: arrastar com o botão apertado comanda; soltar volta ao neutro', { detail: JSON.stringify([mUp, mNone]) });
    await m.move(400, 250); await m.down(); await m.move(400, 150, { steps: 3 }); await s.ev(() => window.dispatchEvent(new Event('blur'))); const mBlur = await read(); await m.up();
    t.check(mBlur.x === 0 && mBlur.y === 0, 'mouse: perder o foco com o botão apertado solta o comando', { bug: 'QA-09', detail: JSON.stringify(mBlur) });
  });

  // ───────────── entrada fora da onda não vaza para a onda ─────────────
  await t.step('pausa e retorno', async () => {
    await restart();
    await down([[300, 250, 1]]); await move([[300, 150, 1]]);
    await s.page.keyboard.press('Escape'); await s.sleep(100);
    const paused = await s.ev(() => { const g = window.__game; const i = g.input.intent(); return { state: g.state, x: i.steerX, y: i.steerY }; });
    await up();
    t.check(paused.state === 'pausa' && paused.x === 0 && paused.y === 0, 'com a pausa aberta, o controle fica neutro mesmo com o dedo na tela', { detail: JSON.stringify(paused) });
    await s.ev(() => window.__game.action('continuar'));
    const back = await read();
    t.check(back.x === 0 && back.y === 0 && back.fingers.length === 0, 'ao retomar, o gesto antigo não volta (controle limpo)', { detail: JSON.stringify(back) });
  });

  const { errors } = s.drain();
  t.check(errors.length === 0, 'entrada: sem erro de página', { detail: errors.slice(0, 3).join('\n') });
  await s.close();
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
