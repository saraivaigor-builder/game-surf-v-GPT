// QA 4a — caça à pausa. O defeito mais grave da versão anterior era tocar nos controles e a pausa abrir.
// Aqui se tenta abrir a pausa de todo jeito SEM tocar no botão de pausa: toques reais (CDP) em grade pela tela
// inteira, colados no botão, duplos, longos, arrastos que passam por cima do botão, multitoque, pinça, mouse,
// teclado, foco, blur, resize, rotação, visibilidade, eventos soltos do ciclo de vida, sobreposições na tela.
// A onda fica em câmera lenta (loop.timeScale) só para não acabar no meio do teste; a entrada é a real.
//   node tests/e2e/qa-pausa.cjs [porta=5192] [--verboso]
// Chromium headless, toque e tela emulados. Não é aparelho físico nem Safari: gestos do sistema do iOS
// (barra de endereço, central de notificações, zoom por toque duplo) NÃO existem aqui; são imitados por eventos.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-pausa');

let s = null;

async function enterSurf(opts = {}) {
  const st = await s.state();
  if (st !== 'surf') {
    await s.ev(() => { const g = window.__game; if (g.state === 'pausa') g.action('sair'); if (g.state === 'resultado' || g.state === 'bateria') g.action('sair'); if (g.state !== 'inicio') g.goHome(); });
    await s.go('surfar', (g) => g.state === 'surf');
  }
  await s.ev((slow) => { const g = window.__game; g.loop.timeScale = slow; g.autopilot = null; }, opts.slow ?? 0.03);
  await s.until((g) => !g.count, 20000);
}

async function recover() {
  await s.touch('touchCancel', []).catch(() => {});
  const d = await s.dbg();
  if (d.state === 'pausa') { await s.ev(() => window.__game.action('continuar')); await s.until((g) => !g.count, 20000); }
  else if (d.state !== 'surf') await enterSurf();
  else if (d.counting) await s.until((g) => !g.count, 20000);
  if ((await s.dbg()).frozen) { await s.visibility(false); await s.visibility(true); await s.until((g) => !g.count, 20000); }
}

/** Roda `fn` e exige: nenhuma pausa, nenhum congelamento, nenhuma contagem, estado "surf". */
async function noPause(label, fn, o = {}) {
  const a = await s.dbg();
  if (a.state !== 'surf' || a.counting || a.frozen) { await recover(); }
  const a2 = await s.dbg();
  try { await fn(); } catch (e) { t.check(false, `${label}: exceção do teste`, { detail: e.message.split('\n')[0] }); await recover(); return false; }
  await s.sleep(o.wait ?? 150);
  const b = await s.dbg();
  const sobre = await s.ev(() => document.getElementById('ui').dataset.sobre || '');
  const ok = b.state === 'surf' && b.pauses === a2.pauses && (o.allowFreeze || b.freezes === a2.freezes) && (o.allowCount || !b.counting) && !b.frozen && sobre !== 'pausa';
  t.check(ok, label, { bug: o.bug || 'QA-PAUSA', detail: `antes ${JSON.stringify({ e: a2.state, p: a2.pauses, f: a2.freezes })} depois ${JSON.stringify({ e: b.state, p: b.pauses, f: b.freezes, contagem: b.counting, congelado: b.frozen, sobre })}` });
  if (!ok) { if (o.shot) await s.shot(o.shot); await recover(); }
  return ok;
}

/** Bateria de gestos; se a pausa abrir, repete um por um para apontar os culpados. */
async function battery(label, items, gesture, o = {}) {
  const ok = await noPause(`${label} (${items.length} gestos)`, async () => { for (const it of items) await gesture(it); }, { ...o, quiet: true });
  if (ok) return;
  const bad = [];
  for (const it of items) {
    const a = await s.dbg();
    await gesture(it); await s.sleep(120);
    const b = await s.dbg();
    if (b.state !== 'surf' || b.pauses !== a.pauses) { bad.push(JSON.stringify(it)); await recover(); }
    if (bad.length >= 16) break;
  }
  t.note(`${label}: gestos que abriram a pausa → ${bad.join(' ') || '(não reproduziu um a um)'}`);
}

const tap = async (p, hold = 35) => { await s.touch('touchStart', [[p[0], p[1], 1]]); await s.sleep(hold); await s.touch('touchEnd', []); };
const pauseRect = () => s.ev(() => { const r = document.querySelector('.hud__pausa').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
const inside = (R, p, m = 0) => p[0] >= R.l - m && p[0] <= R.r + m && p[1] >= R.t - m && p[1] <= R.b + m;

/** Varre a tela com elementFromPoint: quem recebe o toque em cada ponto? */
const hitMap = () => s.ev(() => {
  const W = innerWidth, H = innerHeight, step = 4;
  const btn = document.querySelector('.hud__pausa'), touch = document.getElementById('touch');
  const box = { l: 1e9, t: 1e9, r: -1, b: -1, n: 0 }, other = {};
  let total = 0, onTouch = 0;
  for (let y = 1; y < H; y += step) for (let x = 1; x < W; x += step) {
    total++;
    const el = document.elementFromPoint(x, y);
    if (!el) { other['(nada)'] = (other['(nada)'] || 0) + 1; continue; }
    if (btn && (el === btn || btn.contains(el))) { box.n++; box.l = Math.min(box.l, x); box.t = Math.min(box.t, y); box.r = Math.max(box.r, x); box.b = Math.max(box.b, y); continue; }
    if (el === touch || touch.contains(el)) { onTouch++; continue; }
    const name = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
    other[name] = (other[name] || 0) + 1;
  }
  const r = btn ? btn.getBoundingClientRect() : null;
  return { W, H, total, onTouch, box, other, rect: r && { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }, cell: step * step, sobre: document.getElementById('ui').dataset.sobre || '' };
});

async function checkHitMap(label) {
  const m = await hitMap();
  const R = m.rect;
  t.check(!!R && R.w >= 44 && R.w <= 64 && R.h >= 44 && R.h <= 64, `${label}: botão de pausa entre 44 e 64 px (${R ? `${R.w}×${R.h}` : 'ausente'})`);
  const inCorner = R && R.t < m.H * 0.25 && (R.l > m.W * 0.75 || R.r < m.W * 0.25);
  t.check(inCorner, `${label}: botão de pausa num canto de cima, longe dos polegares`, { detail: JSON.stringify(R) });
  const spill = m.box.n ? Math.max(R.l - m.box.l, R.t - m.box.t, m.box.r - R.r, m.box.b - R.b) : 0;
  t.check(m.box.n > 0 && spill <= 4, `${label}: a área que o navegador entrega ao botão de pausa não passa da caixa do botão`, { bug: 'QA-PAUSA', detail: `caixa ${JSON.stringify(R)} área tocável ${JSON.stringify(m.box)}` });
  const stolen = Object.entries(m.other).sort((a, b) => b[1] - a[1]);
  const stolenPct = stolen.reduce((a, x) => a + x[1], 0) / m.total * 100;
  t.check(stolen.length === 0, `${label}: fora do botão de pausa, todo ponto da tela entrega o toque ao controle (HUD não rouba toque)`, { bug: 'QA-08', detail: `${stolenPct.toFixed(1)}% da tela vai para: ${stolen.slice(0, 5).map(([k, n]) => `${k} (${(n / m.total * 100).toFixed(1)}%)`).join(', ')}` });
  return m;
}

(async () => {
  s = await qa.open({ coach: false });
  const W = 844, H = 390;
  await enterSurf();
  const R = await pauseRect();

  // ───────────── 1. quem recebe o toque em cada ponto da tela ─────────────
  await t.step('mapa de toque', async () => { await checkHitMap('844×390 destro'); });

  // ───────────── 2. toques reais pela tela inteira ─────────────
  await t.step('toques reais', async () => {
    const grid = [];
    for (let iy = 0; iy < 7; iy++) for (let ix = 0; ix < 12; ix++) {
      const p = [Math.round(2 + ix * (W - 4) / 11), Math.round(2 + iy * (H - 4) / 6)];
      if (!inside(R, p, 1)) grid.push(p);
    }
    await battery('toque simples em grade pela tela inteira, bordas incluídas', grid, (p) => tap(p));
    // colado no botão: começa FORA da caixa, a 2, 6 e 12 px
    const ring = [];
    for (const d of [2, 6, 12]) {
      const xs = [R.l - d, (R.l + R.r) / 2, R.r + d], ys = [R.t - d, (R.t + R.b) / 2, R.b + d];
      for (const x of xs) for (const y of ys) { const p = [Math.round(x), Math.round(y)]; if (!inside(R, p, 0.5) && p[0] >= 0 && p[0] < W && p[1] >= 0 && p[1] < H) ring.push(p); }
    }
    await battery('toque colado no botão de pausa, começando fora da caixa (2, 6 e 12 px)', ring, (p) => tap(p), { bug: 'QA-39' });
    const some = grid.filter((_, i) => i % 6 === 0).concat(ring.filter((p) => !inside(R, p, 13)).slice(0, 6));
    await battery('toque duplo (60 ms entre os dois)', some, async (p) => { await tap(p, 25); await s.sleep(60); await tap(p, 25); });
    await battery('toque longo (800 ms)', [[120, 300], [700, 300], [422, 195], [Math.round(R.l - 8), Math.round(R.b + 8)], [W - 3, 3], [3, 3]].filter((p) => !inside(R, p, 0.5)), (p) => tap(p, 800));
    await battery('rajada: 40 toques em 1,2 s no mesmo canto do botão de pausa (fora da caixa)', [[Math.round(R.l - 6), Math.round(R.b + 6)]], async (p) => { for (let i = 0; i < 40; i++) await tap(p, 12); });
  });

  // ───────────── 3. arrastos que passam por cima do botão ─────────────
  const drag = async (pts, ms = 12, end = true) => {
    await s.touch('touchStart', [[pts[0][0], pts[0][1], 1]]);
    for (const p of pts.slice(1)) { await s.touch('touchMove', [[p[0], p[1], 1]]); if (ms) await s.sleep(ms); }
    if (end) await s.touch('touchEnd', []);
  };
  const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
  const C = [(R.l + R.r) / 2, (R.t + R.b) / 2];
  await t.step('arrastos', async () => {
    await noPause('arrasto rápido do canto de baixo até soltar EM CIMA do botão de pausa', () => drag(line([140, 320], C, 3), 6));
    await noPause('arrasto longo (40 passos) da esquerda até soltar em cima do botão de pausa', () => drag(line([60, 200], C, 40), 8));
    await noPause('arrasto que cruza o botão de pausa de baixo para cima e sai pela borda', () => drag(line([C[0], R.b + 90], [C[0], 0], 10), 8));
    await noPause('dedo entrando pela borda direita e cruzando o botão de pausa', () => drag(line([W - 1, C[1]], [R.l - 80, C[1]], 10), 8));
    await noPause('dedo entrando pela borda de cima, ao lado do botão, e parando em cima dele', () => drag([[R.l - 6, 0], [R.l - 6, 10], [R.l + 6, 16], C], 10));
    await noPause('vai e volta brusco (zigue-zague de 300 px, 30 inversões) terminando em cima do botão', () => drag(Array.from({ length: 30 }, (_, i) => [i % 2 ? 250 : 550, 200 + (i % 3) * 30]).concat([C]), 4));
    // começa no botão e desiste
    await noPause('começa no botão de pausa, arrasta 60 px para fora e solta (desistência)', () => drag([C, [C[0] - 30, C[1] + 20], [C[0] - 60, C[1] + 40]], 15));
    await noPause('começa no botão, sai 60 px, volta e solta em cima (já tinha desistido)', () => drag([C, [C[0] - 60, C[1] + 40], [C[0] - 30, C[1] + 20], C], 15), { bug: 'QA-PAUSA-B' });
    await noPause('começa no botão e o sistema cancela o toque (touchcancel)', async () => { await s.touch('touchStart', [[C[0], C[1], 1]]); await s.sleep(60); await s.touch('touchCancel', []); });
  });

  // ───────────── 4. multitoque ─────────────
  await t.step('multitoque', async () => {
    const steer = [150, 300, 1];
    await noPause('dedo de direção parado + segundo dedo tocando em grade e colado no botão', async () => {
      await s.touch('touchStart', [steer]);
      for (const p of [[700, 300], [600, 120], [422, 60], [Math.round(R.l - 5), Math.round(C[1])], [Math.round(C[0]), Math.round(R.b + 5)], [W - 2, H - 2], [300, 20]]) {
        await s.touch('touchStart', [steer, [p[0], p[1], 2]]); await s.sleep(30); await s.touch('touchEnd', [steer]);
      }
      await s.touch('touchEnd', []);
    });
    await noPause('3, 4 e 5 dedos ao mesmo tempo (o iOS usa 3 dedos para desfazer)', async () => {
      for (const n of [3, 4, 5]) {
        const pts = Array.from({ length: n }, (_, i) => [200 + i * 110, 150 + (i % 2) * 120, i + 1]);
        await s.touch('touchStart', pts); await s.sleep(80);
        await s.touch('touchMove', pts.map((p) => [p[0] + 20, p[1] - 15, p[2]])); await s.sleep(40);
        await s.touch('touchEnd', []);
      }
    });
    await noPause('pinça abrindo e fechando no meio da tela', async () => {
      for (const k of [1, -1]) {
        const a0 = k > 0 ? 40 : 180, a1 = k > 0 ? 180 : 40;
        await s.touch('touchStart', [[422 - a0, 195, 1], [422 + a0, 195, 2]]);
        for (let i = 1; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; await s.touch('touchMove', [[422 - a, 195, 1], [422 + a, 195, 2]]); }
        await s.touch('touchEnd', []);
      }
    });
    await noPause('pinça com um dos dedos passando por cima do botão de pausa', async () => {
      await s.touch('touchStart', [[R.l - 120, C[1] + 60, 1], [R.l - 40, C[1] + 30, 2]]);
      for (let i = 1; i <= 8; i++) await s.touch('touchMove', [[R.l - 120 - i * 10, C[1] + 60 + i * 4, 1], [R.l - 40 + i * 9, C[1] + 30 - i * 4, 2]]);
      await s.touch('touchEnd', []);
    });
    await noPause('dedos saindo fora de ordem (o primeiro sai antes do segundo, depois entra um terceiro)', async () => {
      await s.touch('touchStart', [[150, 300, 1]]); await s.touch('touchStart', [[150, 300, 1], [650, 280, 2]]);
      await s.touch('touchEnd', [[650, 280, 2]]); await s.touch('touchStart', [[650, 280, 2], [400, 100, 3]]);
      await s.touch('touchMove', [[C[0], C[1], 2], [400, 100, 3]]); await s.touch('touchEnd', [[400, 100, 3]]); await s.touch('touchEnd', []);
    });
    await noPause('touchcancel no meio de um arrasto de dois dedos', async () => {
      await s.touch('touchStart', [[150, 300, 1], [650, 280, 2]]); await s.touch('touchMove', [[180, 250, 1], [650, 280, 2]]); await s.touch('touchCancel', []);
    });
    const f = await s.ev(() => window.__game.input.debug().fingers.length);
    t.check(f === 0, 'depois de tudo isso, nenhum dedo ficou "preso" no controle', { bug: 'QA-09', detail: `dedos registrados: ${f}` });
  });

  // ───────────── 5. mouse e teclado ─────────────
  await t.step('mouse e teclado', async () => {
    const m = s.page.mouse;
    await noPause('clique de mouse em 12 pontos fora do botão', async () => { for (let i = 0; i < 12; i++) await m.click(60 + i * 60, 80 + (i % 4) * 80); });
    await noPause('botão direito e botão do meio do mouse em cima do botão de pausa', async () => { await m.click(C[0], C[1], { button: 'right' }); await m.click(C[0], C[1], { button: 'middle' }); });
    await noPause('mouse: aperta no botão de pausa, arrasta para fora e solta', async () => { await m.move(C[0], C[1]); await m.down(); await m.move(C[0] - 120, C[1] + 100, { steps: 4 }); await m.up(); });
    await noPause('mouse: aperta fora, arrasta e solta em cima do botão de pausa', async () => { await m.move(300, 250); await m.down(); await m.move(C[0], C[1], { steps: 4 }); await m.up(); });
    await noPause('mouse só passando por cima do botão (hover) e rolando a roda com Ctrl (zoom)', async () => { await m.move(C[0], C[1]); await m.wheel(0, 120); await s.page.keyboard.down('Control'); await m.wheel(0, -240); await s.page.keyboard.up('Control'); await m.move(300, 300); });
    const keys = ['Space', 'Enter', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyO', 'KeyQ', 'KeyM', 'Digit1', 'Backspace', 'F1', 'F5x', 'Home', 'End', 'PageDown', 'Minus', 'Equal', 'KeyR', 'KeyC'].filter((k) => k !== 'F5x');
    await noPause(`teclas que não são de pausa (${keys.length}: espaço, enter, tab, setas, WASD, letras, F1…)`, async () => { for (const k of keys) await s.page.keyboard.press(k); });
    await noPause('Ctrl+P, Alt+P e Cmd+P (atalhos do navegador, não do jogo)', async () => { for (const mod of ['Control', 'Alt', 'Meta']) { await s.page.keyboard.down(mod); await s.page.keyboard.press('KeyP'); await s.page.keyboard.up(mod); } }, { bug: 'QA-PAUSA-B' });
    // foco no botão de pausa (Tab de teclado externo) + espaço, que é tecla de AÇÃO do jogo
    await noPause('botão de pausa com foco de teclado + Espaço (tecla de ação do jogo)', async () => { await s.ev(() => document.querySelector('.hud__pausa').focus()); await s.page.keyboard.press('Space'); await s.page.keyboard.press('Space'); await s.ev(() => document.activeElement && document.activeElement.blur()); });
  });

  // ───────────── 6. janela, foco e ciclo de vida ─────────────
  await t.step('janela e ciclo de vida', async () => {
    await noPause('window.blur e window.focus (central de notificações, troca rápida de app)', async () => { await s.ev(() => { window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('blur')); }); await s.sleep(200); await s.ev(() => window.dispatchEvent(new Event('focus'))); });
    await noPause('barra de endereço: altura da janela muda 6 vezes (390 → 330 → 390…)', async () => { for (let i = 0; i < 6; i++) { await s.page.setViewportSize({ width: W, height: i % 2 ? H : H - 60 }); await s.sleep(120); } await s.page.setViewportSize({ width: W, height: H }); }, { wait: 700 });
    await noPause('eventos resize, scroll e visualViewport.resize soltos', async () => { await s.ev(() => { for (let i = 0; i < 5; i++) { window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('scroll')); if (window.visualViewport) { window.visualViewport.dispatchEvent(new Event('resize')); window.visualViewport.dispatchEvent(new Event('scroll')); } } }); }, { wait: 600 });
    await noPause('rotação no meio da onda: deitado → em pé → deitado', async () => {
      await s.page.setViewportSize({ width: H, height: W }); await s.ev(() => window.dispatchEvent(new Event('orientationchange'))); await s.sleep(700);
      await s.page.setViewportSize({ width: W, height: H }); await s.ev(() => window.dispatchEvent(new Event('orientationchange')));
    }, { wait: 900 });
    await noPause('pageshow, resume e focus sem ter havido saída (eventos órfãos)', async () => { await s.ev(() => { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); document.dispatchEvent(new Event('resume')); window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); }); });
    await noPause('gesturestart/gesturechange/gestureend (pinça do Safari), dblclick, contextmenu, selectstart, fullscreenchange, online/offline', async () => {
      await s.ev(() => {
        const tgt = document.getElementById('touch');
        for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart']) tgt.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
        for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.dispatchEvent(new Event(type));
        for (const type of ['online', 'offline', 'languagechange', 'storage', 'devicemotion', 'deviceorientation']) window.dispatchEvent(new Event(type));
      });
    });
    // sair e voltar: o jogo congela em silêncio e retoma com contagem — NUNCA com o menu de pausa
    for (const [name, hide, show] of [
      ['visibilitychange (trocar de aba/app e voltar)', () => s.visibility(true), () => s.visibility(false)],
      ['pagehide → pageshow', () => s.ev(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))), () => s.ev(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))],
      ['freeze → resume', () => s.ev(() => document.dispatchEvent(new Event('freeze'))), () => s.ev(() => document.dispatchEvent(new Event('resume')))],
    ]) {
      const a = await s.dbg();
      await hide(); await s.sleep(250);
      const mid = await s.dbg();
      await show(); await s.sleep(250);
      const b = await s.dbg();
      const sobre = await s.ev(() => document.getElementById('ui').dataset.sobre || '');
      t.check(mid.frozen && mid.state === 'surf' && mid.pauses === a.pauses, `${name}: ao sair, o jogo congela sem abrir a pausa`, { bug: 'QA-PAUSA', detail: JSON.stringify(mid) });
      t.check(b.state === 'surf' && b.pauses === a.pauses && !b.frozen && sobre !== 'pausa', `${name}: ao voltar, retoma sem menu de pausa`, { bug: 'QA-PAUSA', detail: JSON.stringify({ ...b, sobre }) });
      t.check(b.counting, `${name}: ao voltar, há contagem antes de a onda continuar`, { detail: JSON.stringify(b) });
      try { await s.until((g) => !g.count && g.state === 'surf', 25000); } catch { t.check(false, `${name}: a contagem termina e a onda continua`, { bug: 'QA-13', detail: JSON.stringify(await s.dbg()) }); await recover(); }
    }
    await noPause('sair e voltar 12 vezes seguidas, rápido', async () => { for (let i = 0; i < 12; i++) { await s.visibility(true); await s.visibility(false); } await s.until((g) => !g.count, 25000); }, { allowFreeze: true, wait: 300 });
    // a onda segue viva depois de tudo
    const t0 = (await s.dbg()).run.t;
    await s.ev(() => { window.__game.loop.timeScale = 1; }); await s.sleep(1800);
    const t1 = (await s.dbg()).run.t;
    await s.ev(() => { window.__game.loop.timeScale = 0.03; });
    t.check(t1 > t0, 'depois de tudo, a onda continua correndo', { bug: 'QA-13', detail: `t ${t0.toFixed(2)} → ${t1.toFixed(2)}` });
  });

  // saída sem volta: se o evento de volta se perder, um toque na tela devolve o jogo?
  await t.step('congelamento órfão', async () => {
    await enterSurf();
    await s.ev(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
    await s.sleep(300);
    await tap([300, 250]); await tap([500, 200]); await s.sleep(1500);
    const d = await s.dbg();
    t.check(!d.frozen, 'pagehide sem pageshow (página continua visível): um toque na tela devolve o jogo', { bug: 'QA-14', detail: `visibilityState=${await s.ev(() => document.visibilityState)}; ${JSON.stringify({ congelado: d.frozen, estado: d.state, tela: d.ui })}` });
    if (d.frozen) { await s.shot('14-congelado-sem-volta'); await s.ev(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await s.until((g) => !g.count, 25000).catch(() => {}); }
  });

  // ───────────── 7. controle positivo, contagem e toque duplo no botão ─────────────
  await t.step('botão de pausa', async () => {
    await enterSurf();
    const a = await s.dbg();
    await tap(C, 40); await s.sleep(250);
    const b = await s.dbg();
    t.check(b.state === 'pausa' && b.pauses === a.pauses + 1, 'controle positivo: o toque real no botão de pausa abre a pausa', { detail: JSON.stringify(b) });
    const under = await s.ev(([x, y]) => { const el = document.elementFromPoint(x, y); const k = el && el.closest('[data-k]'); return k ? k.dataset.k : (el ? el.className || el.tagName : null); }, C);
    t.note(`com a pausa aberta, embaixo de onde ficava o botão de pausa há: ${JSON.stringify(under)}`);
    // toque duplo no botão: a pausa abre e o segundo toque não pode fechar/sair/reiniciar
    await s.ev(() => window.__game.action('continuar')); await s.until((g) => !g.count && g.state === 'surf', 25000);
    for (const gap of [90, 250, 420, 800]) {
      await tap(C, 30); await s.sleep(gap); await tap(C, 30); await s.sleep(350);
      const d = await s.dbg();
      t.check(d.state === 'pausa', `toque duplo no botão de pausa (${gap} ms): a pausa abre e fica aberta`, { bug: 'QA-17', detail: JSON.stringify({ estado: d.state, tela: d.ui, contagem: d.counting }) });
      await s.ev(() => { const g = window.__game; if (g.state === 'pausa') g.action('continuar'); });
      if ((await s.state()) !== 'surf') await enterSurf(); else await s.until((g) => !g.count, 25000);
    }
    // durante a contagem 3-2-1 o botão está na tela: ele responde?
    await tap(C, 40); await s.until((g) => g.state === 'pausa', 8000);
    await s.ev(() => window.__game.action('continuar')); await s.sleep(150);
    const vis = await s.ev(() => { const el = document.querySelector('.hud__pausa'); const cs = getComputedStyle(el); return el.getClientRects().length > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.1; });
    const p0 = (await s.dbg()).pauses;
    await tap(C, 40); await s.sleep(200);
    const d = await s.dbg();
    if (vis) t.check(d.state === 'pausa' || d.pauses > p0, 'durante a contagem 3-2-1, o botão de pausa visível responde ao toque', { bug: 'QA-18', detail: `botão visível: ${vis}; depois do toque: ${JSON.stringify({ estado: d.state, pausas: d.pauses, contagem: d.counting })}` });
    await recover();
    // Esc e P pausam (teclado), Esc de novo retoma
    await enterSurf();
    await s.page.keyboard.press('Escape'); await s.sleep(200);
    t.check((await s.state()) === 'pausa', 'teclado: Esc abre a pausa');
    await s.page.keyboard.press('Escape'); await s.sleep(200);
    const e2 = await s.dbg();
    t.check(e2.state === 'surf' && e2.counting, 'teclado: Esc de novo retoma com contagem', { detail: JSON.stringify(e2) });
    await s.until((g) => !g.count, 25000);
  });

  // ───────────── 8. dedo no lugar errado na hora errada (toque fantasma) ─────────────
  await t.step('toque fantasma', async () => {
    // dedo parado onde vai nascer o botão "Sair" do menu de pausa; a pausa abre pelo teclado; o dedo solta
    await enterSurf();
    await s.page.keyboard.press('Escape'); await s.until((g) => g.state === 'pausa', 8000); await s.sleep(500);
    const btns = await s.ev(() => [...document.querySelectorAll('#ui .pausa [data-k]')].map((e) => { const r = e.getBoundingClientRect(); return { k: e.dataset.k, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
    await s.page.keyboard.press('Escape'); await s.until((g) => g.state === 'surf' && !g.count, 25000);
    for (const b of btns.filter((x) => ['sair', 'reiniciar', 'ir:ajustes'].includes(x.k))) {
      await s.touch('touchStart', [[b.x, b.y, 1]]); await s.sleep(80);
      await s.page.keyboard.press('Escape'); await s.sleep(500);
      await s.touch('touchEnd', []); await s.sleep(400);
      const d = await s.dbg();
      t.check(d.state === 'pausa' && d.ui !== 'ajustes', `dedo parado onde nasce "${b.k}" quando a pausa abre: soltar não aciona o botão`, { bug: 'QA-19', detail: JSON.stringify({ estado: d.state, tela: d.ui }) });
      if (d.state !== 'pausa') { await enterSurf(); } else { await s.page.keyboard.press('Escape'); await s.until((g) => g.state === 'surf' && !g.count, 25000).catch(() => {}); if ((await s.state()) !== 'surf') await enterSurf(); }
    }
    // fim de onda com o dedo na tela: a tela de resultado nasce sob o dedo
    await enterSurf();
    await s.ev(() => { const g = window.__game; g.loop.timeScale = 1; const f = g.bots('variado'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; });
    await s.until((g) => g.state === 'resultado', 15000); await s.sleep(900);
    const rb = await s.ev(() => [...document.querySelectorAll('#ui [data-k]')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { k: e.dataset.k, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
    for (const b of rb.filter((x) => ['outra-onda', 'sair'].includes(x.k))) {
      await s.ev(() => window.__game.action('outra-onda')); await s.until((g) => g.state === 'surf', 15000);
      await s.touch('touchStart', [[b.x, b.y, 1]]); await s.sleep(60);
      await s.ev(() => { const g = window.__game; const f = g.bots('variado'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; });
      await s.sleep(250);
      await s.touch('touchEnd', []); await s.sleep(500);
      const d1 = await s.dbg();
      t.check(d1.state === 'resultado', `onda acaba com o dedo parado onde nasce "${b.k}": soltar o dedo não aciona o botão`, { bug: 'QA-19', detail: JSON.stringify({ estado: d1.state, tela: d1.ui }) });
      if (d1.state !== 'resultado') { if (d1.state === 'surf') { await s.ev(() => { const g = window.__game; const f = g.bots('idle'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; }); } else { await enterSurf(); await s.ev(() => { const g = window.__game; for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); }); } await s.until((g) => g.state === 'resultado', 15000); continue; }
      // jogador que está batucando: toques a cada 110 ms no mesmo ponto logo que o resultado aparece
      let flipped = null; const t0 = Date.now();
      for (let i = 0; i < 4 && flipped === null; i++) { await tap([b.x, b.y], 20); await s.sleep(70); if ((await s.state()) !== 'resultado') flipped = Date.now() - t0; }
      t.note(`resultado sob batucada em "${b.k}": ${flipped === null ? 'os 4 primeiros toques (≈0,5 s) não acionaram nada' : `o botão foi acionado ${flipped} ms depois do primeiro toque`}`);
      if ((await s.state()) !== 'resultado') { await enterSurf(); await s.ev(() => { const g = window.__game; for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); }); await s.until((g) => g.state === 'resultado', 15000); }
    }
    await s.ev(() => window.__game.action('sair'));
  });

  const e1 = s.drain();
  t.check(e1.errors.length === 0, 'caça à pausa em 844×390: sem erro de página', { detail: e1.errors.slice(0, 3).join('\n') });
  await s.close();

  // ───────────── 9. outros formatos, canhoto e sobreposições: mapa de toque + grade de toques ─────────────
  const VIEWS = [
    ['iPhone em pé 390×844', { width: 390, height: 844 }, false, false],
    ['iPhone SE deitado 568×320, canhoto', { width: 568, height: 320 }, true, false],
    ['iPad deitado 1194×834', { width: 1194, height: 834 }, false, false],
    ['iPhone deitado 844×390 com o treinador da primeira onda (dica na tela)', { width: 844, height: 390 }, false, true],
    ['iPhone em pé 390×844, canhoto, com a dica na tela', { width: 390, height: 844 }, true, true],
  ];
  for (const [name, viewport, lefty, coach] of VIEWS) {
    await t.step(name, async () => {
      s = await qa.open({ viewport, coach: coach ? undefined : false });
      if (lefty) await s.ev(() => window.__game.action('ajuste', { key: 'lefty', value: true }));
      await s.go('surfar', (g) => g.state === 'surf');
      // o treinador segura a primeira dica até o plano de abertura acabar: espera em tempo normal antes de frear o relógio
      if (coach) await s.until((g) => !(g.run && g.run.intro > 0), 20000);
      await s.ev(() => { window.__game.loop.timeScale = 0.03; });
      await s.until((g) => !g.count, 20000);
      await s.sleep(coach ? 1500 : 300);
      const m = await checkHitMap(name);
      if (coach) t.check(m.sobre === 'dica' || (await s.ev(() => !!document.querySelector('.dica') && !document.querySelector('.dica').hidden)), `${name}: a dica do treinador está na tela durante o teste`, { detail: `data-sobre="${m.sobre}"` });
      if (lefty) t.check(m.rect && m.rect.r < viewport.width * 0.3, `${name}: no modo canhoto o botão de pausa vai para a esquerda`, { detail: JSON.stringify(m.rect) });
      const Rr = m.rect, grid = [];
      for (let iy = 0; iy < 8; iy++) for (let ix = 0; ix < 8; ix++) { const p = [Math.round(2 + ix * (viewport.width - 4) / 7), Math.round(2 + iy * (viewport.height - 4) / 7)]; if (!inside(Rr, p, 1)) grid.push(p); }
      const ring = [];
      for (const d of [2, 8]) for (const p of [[Rr.l - d, (Rr.t + Rr.b) / 2], [Rr.r + d, (Rr.t + Rr.b) / 2], [(Rr.l + Rr.r) / 2, Rr.b + d], [(Rr.l + Rr.r) / 2, Rr.t - d]]) if (p[0] >= 0 && p[1] >= 0 && p[0] < viewport.width) ring.push([Math.round(p[0]), Math.round(p[1])]);
      await battery(`${name}: toque em grade pela tela inteira`, grid, (p) => tap(p, 30));
      await battery(`${name}: toque colado no botão de pausa, começando fora da caixa (2 e 8 px)`, ring, (p) => tap(p, 30), { bug: 'QA-39' });
      const Cc = [(Rr.l + Rr.r) / 2, (Rr.t + Rr.b) / 2];
      await noPause(`${name}: arrasto de baixo até soltar em cima do botão de pausa`, async () => { await s.touch('touchStart', [[viewport.width / 2, viewport.height - 80, 1]]); for (let i = 1; i <= 6; i++) await s.touch('touchMove', [[viewport.width / 2 + (Cc[0] - viewport.width / 2) * i / 6, viewport.height - 80 + (Cc[1] - viewport.height + 80) * i / 6, 1]]); await s.touch('touchEnd', []); });
      await tap(Cc, 40); await s.sleep(300);
      t.check((await s.state()) === 'pausa', `${name}: controle positivo, o toque no botão abre a pausa`);
      const e = s.drain();
      t.check(e.errors.length === 0, `${name}: sem erro de página`, { detail: e.errors.slice(0, 3).join('\n') });
      await s.close();
    });
  }

  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
