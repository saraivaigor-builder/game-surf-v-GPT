'use strict';
// QA-39 no JOGO de verdade: a borda do botão de pausa do HUD (.hud__pausa), pixel a pixel, com a onda
// rodando, das telas de 568×320 ao iPad. Complementa tests/e2e/input-pause-edge.cjs (que varre a bancada,
// por dentro e por fora, e faz parte de input-all.cjs).
//   node tests/e2e/input-pause-jogo.cjs [porta=5192]
// Aqui a varredura é só do lado de FORA do botão: 18 px em volta da caixa mais os cantos da caixa que
// ficam fora do círculo. Todos esses toques, reais (CDP), vão em fila numa onda em câmera lenta; nenhum
// pode abrir a pausa. Depois, o controle: um toque no centro do botão abre a pausa, e o mesmo toque
// começando 4 px fora da forma e entrando não abre.
// "Fora" é o que o navegador diz com document.elementFromPoint (respeita o botão redondo; não tem a
// "correção de alvo" que entrega ao botão o toque nascido a até 10–15 px dele).
// Usa o apoio do QA (qa-_lib.cjs) só para abrir o jogo e chegar à onda. Chromium headless, toque e tela
// emulados: não é Safari nem aparelho físico.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('input-pause-jogo');

const MARGIN = 18;
const VIEWS = [
  ['568×320 deitado', { width: 568, height: 320 }, false, 11],
  ['568×320 deitado, canhoto', { width: 568, height: 320 }, true, 11],
  ['568×320 deitado, polegar largo (contato de 24 px de raio)', { width: 568, height: 320 }, false, 24],
  ['320×568 em pé', { width: 320, height: 568 }, false, 11],
  ['844×390 deitado', { width: 844, height: 390 }, false, 11],
  ['390×844 em pé, canhoto', { width: 390, height: 844 }, true, 11],
  ['810×1080 iPad em pé', { width: 810, height: 1080 }, false, 11],
  ['1194×834 iPad deitado', { width: 1194, height: 834 }, false, 11],
  ['1194×834 iPad deitado, canhoto', { width: 1194, height: 834 }, true, 11],
];

(async () => {
  for (const [name, viewport, lefty, radius] of VIEWS) {
    await t.step(name, async () => {
      const s = await qa.open({ viewport, coach: false });
      try {
        if (lefty) await s.ev(() => window.__game.action('ajuste', { key: 'lefty', value: true }));
        await s.go('surfar', (g) => g.state === 'surf');
        await s.ev(() => { window.__game.loop.timeScale = 0.03; });
        await s.until((g) => !g.count, 20000);
        await s.sleep(300);

        const map = await s.ev((M) => {
          const btn = document.querySelector('.hud__pausa'), r = btn.getBoundingClientRect();
          const x0 = Math.max(0, Math.floor(r.left) - M), x1 = Math.min(innerWidth, Math.ceil(r.right) + M);
          const y0 = Math.max(0, Math.floor(r.top) - M), y1 = Math.min(innerHeight, Math.ceil(r.bottom) + M);
          const out = [];
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const el = document.elementFromPoint(x, y); if (!(el === btn || btn.contains(el))) out.push([x, y]); }
          const log = window.__borda = { cur: '', paused: [], onButton: 0 };
          window.addEventListener('touchstart', (e) => { const c = e.changedTouches[0]; log.cur = `${c.clientX},${c.clientY}`; if (e.target === btn || btn.contains(e.target)) log.onButton++; }, true);
          window.__game.input.on('pause', () => { log.paused.push(log.cur); });
          return { out, total: (x1 - x0) * (y1 - y0), rect: { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } };
        }, MARGIN);
        const R = map.rect;
        t.check(map.out.length > 2000 && map.total - map.out.length > 1500, `${name}: botão de pausa visível e região de fora montada (${map.out.length} px fora, ${map.total - map.out.length} px do botão, caixa ${R.w}×${R.h})`);

        const before = await s.dbg();
        const point = (x, y) => [{ id: 1, x, y, radiusX: radius, radiusY: radius, force: 1 }];
        for (let i = 0; i < map.out.length; i += 200) {
          const sent = [];
          for (const [x, y] of map.out.slice(i, i + 200)) {
            sent.push(s.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(x, y) }));
            sent.push(s.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }));
          }
          await Promise.all(sent);
        }
        await s.sleep(200);
        const after = await s.dbg();
        const log = await s.ev(() => ({ paused: window.__borda.paused, onButton: window.__borda.onButton, strays: window.__game.input.debug().pauseStrays, fingers: window.__game.input.debug().fingers.length }));
        t.check(after.state === 'surf' && after.pauses === before.pauses && log.paused.length === 0,
          `${name}: ${map.out.length} toques reais nascidos FORA do botão de pausa (18 px em volta, pixel a pixel): nenhum abre a pausa`,
          { bug: 'QA-39', detail: `estado ${after.state}, pausas ${before.pauses} → ${after.pauses}; abriram: ${log.paused.slice(0, 12).join(' ')}` });
        t.check(log.onButton > 100, `${name}: a varredura exercita a QA-39 (o navegador entregou ao botão ${log.onButton} toques nascidos fora dele)`);
        t.check(log.strays === log.onButton && log.fingers === 0, `${name}: os ${log.onButton} toques entregues ao botão viraram dedos de jogo e foram soltos`, { detail: JSON.stringify(log) });

        if (after.state === 'surf') {
          // nasce 4 px fora da forma (à esquerda ou à direita do botão, na altura do centro) e solta no centro: não abre
          const cx = Math.round((R.l + R.r) / 2), cy = Math.round((R.t + R.b) / 2);
          const ox = lefty ? Math.round(R.r) + 4 : Math.round(R.l) - 5;
          await s.touch('touchStart', [[ox, cy, 1]]); await s.touch('touchMove', [[cx, cy, 1]]); await s.sleep(40); await s.touch('touchEnd', []);
          await s.sleep(150);
          const mid = await s.dbg();
          t.check(mid.state === 'surf' && mid.pauses === before.pauses, `${name}: toque que nasce 4 px fora do botão, entra e solta no centro não abre a pausa`, { bug: 'QA-39', detail: `estado ${mid.state}` });
          // controle positivo: o toque no centro abre
          await s.touch('touchStart', [[cx, cy, 1]]); await s.sleep(40); await s.touch('touchEnd', []);
          await s.sleep(300);
          t.check((await s.state()) === 'pausa', `${name}: controle positivo, o toque no centro do botão abre a pausa`);
        }
        const e = s.drain();
        t.check(e.errors.length === 0, `${name}: sem erro de página`, { detail: e.errors.slice(0, 3).join('\n') });
      } finally { await s.close(); }
    });
  }
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
