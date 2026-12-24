'use strict';
// QA-39 — a borda do botão de pausa, pixel a pixel, da tela de 568×320 ao iPad.
//
// O defeito: o Chromium "corrige" o alvo do toque para o elemento clicável mais próximo. Um dedo que
// encosta até 10–15 px FORA do botão de pausa tem o touchstart entregue ao botão, e a pausa abria.
// A regra: a pausa só sai do toque que começa E termina dentro da forma visível do botão, sem andar
// mais que a folga (10 px), e nunca de um dedo que já é dedo de jogo.
//
// Como o teste sabe o que é "dentro" sem perguntar ao código testado: quem responde é o próprio
// navegador, com document.elementFromPoint(x, y) — o teste de acerto dele, que respeita os cantos
// arredondados e não tem "correção de alvo" nenhuma.
//   - regra dura: nenhum pixel em que elementFromPoint NÃO é o botão pode abrir a pausa;
//   - controle: todo pixel a 3 px ou mais para dentro da forma TEM de abrir (um botão morto passaria
//     na regra dura; aqui ele falha);
//   - entre os dois sobra o aro de 1–2 px da borda, onde recusar é permitido (o módulo confere o ponto
//     exato do contato; o navegador, o pixel inteiro) e a contagem sai no diagnóstico.
// A varredura de toques simples (A) é feita com toques reais (CDP Input.dispatchTouchEvent), um dedo
// por vez: é ela que mostra a quais pixels o navegador entrega o toque. Os comandos vão em fila, sem
// esperar a resposta de cada um: a ordem é mantida e a varredura cai de ~65 ms para ~1 ms por toque.
// As varreduras com movimento (B: nasce fora e solta dentro; C: nasce dentro e solta fora) usam, em
// todos os pixels, eventos de toque sintéticos despachados no botão — a mesma entrega que o navegador
// faz na correção de alvo, e mais dura: TODO pixel de fora é entregue ao botão, não só os que o
// Chromium desvia — e, numa amostra espalhada pela borda, toques reais (o touchmove real custa um
// quadro de vídeo cada: não dá para fazer milhares).
// O botão é o da bancada com as medidas, a forma e o estado "apertado" do HUD do jogo (?botao=jogo…):
// redondo, 52 px a 8/10 px do canto; 60 px a 16/20 px em tela grande; à esquerda no modo canhoto.
// Chromium headless com toque e tela emulados: não é Safari nem aparelho físico.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { devices } = require('playwright');
const { openBench, closeBrowser } = require('./input-_lib.cjs');

after(closeBrowser);

const phone = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const SCREENS = [
  { name: '568×320, o menor telefone deitado', desc: phone(568, 320), botao: 'jogo' },
  { name: '568×320 canhoto', desc: phone(568, 320), botao: 'jogo-canhoto' },
  { name: '568×320, polegar largo (contato de 24 px de raio)', desc: phone(568, 320), botao: 'jogo', radius: 24 },
  { name: '320×568, o menor telefone em pé', desc: phone(320, 568), botao: 'jogo' },
  { name: '844×390, iPhone deitado', desc: phone(844, 390), botao: 'jogo' },
  { name: '390×844, iPhone em pé, canhoto', desc: phone(390, 844), botao: 'jogo-canhoto' },
  { name: '810×1080, iPad em pé', desc: devices['iPad (gen 7)'], botao: 'jogo' },
  { name: '1194×834, iPad Pro 11 deitado (botão de 60 px)', desc: devices['iPad Pro 11 landscape'], botao: 'jogo60' },
  { name: '1194×834 canhoto (botão de 60 px)', desc: devices['iPad Pro 11 landscape'], botao: 'jogo60-canhoto' },
  { name: '844×390, botão quadrado da bancada (48 px, cantos de 12 px)', desc: phone(844, 390), botao: '' },
];
const MARGIN = 18;      // px varridos em volta da caixa: passa do alcance da correção de alvo (10 px; 15 px com o polegar largo)
const DEEP = 3;         // px para dentro da forma a partir dos quais o toque TEM de pausar
const SLOP = 10;        // folga de movimento do módulo (pause.js)
const key = (x, y) => `${x},${y}`;

/** Registra, na página, onde nasceu cada toque, quais o navegador entregou ao botão e quais pausaram. */
async function installProbe(page) {
  await page.evaluate(() => {
    const btn = document.getElementById('pause');
    const log = window.__edge = { cur: '', paused: [], onButton: [] };
    window.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      log.cur = `${t.clientX},${t.clientY}`;
      if (e.target === btn || btn.contains(e.target)) log.onButton.push(log.cur);
    }, true);
    window.__input.manager.on('pause', () => { log.paused.push(log.cur); });
  });
}
const takeLog = (page) => page.evaluate(() => { const l = window.__edge, out = { paused: l.paused, onButton: l.onButton }; l.paused = []; l.onButton = []; return out; });

/**
 * Gestos de um dedo. Cada gesto: [[x, y], [x, y], …] = encosta no 1º ponto, passa pelos outros, solta no último.
 * Em fila (padrão) o navegador pode fundir os touchmove de um mesmo gesto num só, com a última posição: serve
 * para "encosta aqui, solta ali". Com `each`, espera a página tratar cada evento antes de mandar o próximo.
 */
async function play(cdp, gestures, radius, each = false) {
  const point = (x, y) => [{ id: 1, x, y, radiusX: radius, radiusY: radius, force: 1 }];
  for (let i = 0; i < gestures.length; i += 200) {
    const sent = [];
    const send = async (type, touchPoints) => { const p = cdp.send('Input.dispatchTouchEvent', { type, touchPoints }); if (each) await p; else sent.push(p); };
    for (const g of gestures.slice(i, i + 200)) {
      await send('touchStart', point(g[0][0], g[0][1]));
      for (let k = 1; k < g.length; k++) await send('touchMove', point(g[k][0], g[k][1]));
      await send('touchEnd', []);
    }
    let timer = null;
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('o navegador parou de responder aos toques (a página navegou ou travou)')), 30000); });
    try { await Promise.race([Promise.all(sent), late]); } finally { clearTimeout(timer); }
  }
}

/**
 * Os mesmos gestos com eventos de toque sintéticos despachados NO BOTÃO (alvo = botão, como na correção de
 * alvo do navegador). Devolve quantos armaram a pausa no touchstart, quantos pausaram e o primeiro que pausou.
 * `moves` false = sem touchmove: o dedo aparece no último ponto só no touchend.
 */
function synthetic(page, gestures, moves = true) {
  return page.evaluate(({ gestures, moves }) => {
    const btn = document.getElementById('pause'), m = window.__input.manager;
    let n = 0, armed = 0, first = '';
    const off = m.on('pause', () => { n++; });
    const fire = (type, x, y, live) => {
      const t = new Touch({ identifier: 31, target: btn, clientX: x, clientY: y });
      btn.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, changedTouches: [t], touches: live ? [t] : [], targetTouches: live ? [t] : [] }));
    };
    for (const g of gestures) {
      const before = n, z = g[g.length - 1];
      fire('touchstart', g[0][0], g[0][1], true);
      if (m.debug().pausePressed) armed++;
      if (moves) for (let k = 1; k < g.length; k++) fire('touchmove', g[k][0], g[k][1], true);
      fire('touchend', z[0], z[1], false);
      if (n > before && !first) first = g.map((p) => p.join(',')).join(' → ');
    }
    off();
    window.__edge.paused = []; window.__edge.onButton = [];
    return { paused: n, armed, first };
  }, { gestures, moves });
}

for (const screen of SCREENS) {
  test(`QA-39 — borda do botão de pausa, pixel a pixel — ${screen.name}`, { timeout: 180000 }, async (t) => {
    const params = { scheme: 'direcao', static: 1 };
    if (screen.botao) params.botao = screen.botao;
    const b = await openBench(screen.desc, params);
    const radius = screen.radius || 11;
    try {
      const { w, h } = await b.size();
      // A forma visível, segundo o navegador, antes de qualquer toque (o estado apertado encolhe o botão).
      const map = await b.page.evaluate((M) => {
        const btn = document.getElementById('pause'), r = btn.getBoundingClientRect();
        const x0 = Math.max(0, Math.floor(r.left) - M), x1 = Math.min(innerWidth, Math.ceil(r.right) + M);
        const y0 = Math.max(0, Math.floor(r.top) - M), y1 = Math.min(innerHeight, Math.ceil(r.bottom) + M);
        const vis = [];
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const el = document.elementFromPoint(x, y); if (el === btn || btn.contains(el)) vis.push(`${x},${y}`); }
        return { x0, x1, y0, y1, vis, rect: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
      }, MARGIN);
      const R = map.rect, vis = new Set(map.vis);
      const inBox = (x, y) => x >= R.l && x < R.r && y >= R.t && y < R.b;
      const deep = (x, y, d = DEEP) => { for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (!vis.has(key(x + dx, y + dy))) return false; return true; };
      assert.ok(vis.size > 1500, `o botão de pausa não está visível na bancada (${vis.size} px)`);
      assert.ok(R.l >= 0 && R.t >= 0 && R.r <= w && R.b <= h, 'o botão de pausa sai da tela');
      await installProbe(b.page);

      // ── A. toque simples em TODOS os pixels da região: a caixa do botão e 18 px em volta ──
      const all = [];
      for (let y = map.y0; y < map.y1; y++) for (let x = map.x0; x < map.x1; x++) all.push([x, y]);
      await play(b.cdp, all.map((p) => [p]), radius);
      const A = await takeLog(b.page);
      const paused = new Set(A.paused), onButton = new Set(A.onButton);
      assert.equal(A.paused.length, paused.size, 'um mesmo toque pausou duas vezes');
      const outside = all.filter(([x, y]) => !vis.has(key(x, y)));
      const wrong = outside.filter(([x, y]) => paused.has(key(x, y)));
      assert.equal(wrong.length, 0, `a pausa abriu com toque que começou FORA do botão em ${wrong.length} pixel(s): ${wrong.slice(0, 12).map((p) => p.join(',')).join(' ')} (caixa ${JSON.stringify(R)})`);
      assert.equal(all.filter(([x, y]) => paused.has(key(x, y)) && !inBox(x, y)).length, 0, 'pausa de toque fora da caixa do botão');
      const must = all.filter(([x, y]) => deep(x, y));
      const dead = must.filter(([x, y]) => !paused.has(key(x, y)));
      assert.ok(must.length > 1000, `controle fraco: só ${must.length} px a ${DEEP} px da borda`);
      assert.equal(dead.length, 0, `toque dentro do botão, a ${DEEP} px ou mais da borda, não pausou em ${dead.length} pixel(s): ${dead.slice(0, 12).map((p) => p.join(',')).join(' ')}`);
      // O navegador entregou ao botão toques que nasceram fora dele: é exatamente a condição da QA-39.
      const strays = outside.filter(([x, y]) => onButton.has(key(x, y)));
      assert.ok(strays.length > 100, `o navegador entregou ao botão só ${strays.length} toque(s) nascidos fora dele: a correção de alvo mudou e este teste deixou de exercitar a QA-39 — rever`);
      const reach = Math.max(...strays.map(([x, y]) => Math.max(R.l - x, x - (R.r - 1), R.t - y, y - (R.b - 1))));
      // Nenhum toque morre: o que não pausou virou dedo de jogo (inclusive os entregues ao botão), e todos foram soltos.
      let s = await b.snap();
      assert.equal(s.counters.pause, paused.size);
      assert.equal(s.debug.counts.start, all.length - paused.size, 'algum toque não pausou nem virou dedo de jogo');
      assert.equal(s.debug.counts.end, s.debug.counts.start, 'dedo de jogo não foi solto');
      assert.equal(s.debug.pauseStrays, onButton.size - paused.size, 'toque entregue ao botão que não pausou nem foi devolvido ao jogo');
      assert.equal(s.debug.fingers.length, 0, 'sobrou dedo preso'); assert.equal(s.debug.pausePressed, false);
      const rim = all.filter(([x, y]) => vis.has(key(x, y)) && !paused.has(key(x, y))).length;
      assert.ok(rim <= 0.12 * vis.size, `o aro da borda que recusa a pausa ficou largo demais: ${rim} de ${vis.size} px`);

      // ── B. nasce fora (e o navegador entrega ao botão), entra no botão e solta lá dentro: nunca pausa ──
      const cx = Math.round((R.l + R.r) / 2), cy = Math.round((R.t + R.b) / 2);
      const spread = (list, n) => list.filter((_, i) => i % Math.max(1, Math.floor(list.length / n)) === 0).slice(0, n);
      const enter = outside.map((p) => [p, [cx, cy]]);
      const SB = await synthetic(b.page, enter);
      assert.equal(SB.paused, 0, `toque entregue ao botão que nasceu fora, entrou e soltou dentro dele pausou (${SB.paused} de ${enter.length}; 1º: ${SB.first})`);
      assert.equal(SB.armed, 0, `toque que nasceu fora do botão armou a pausa (${SB.armed} de ${enter.length}; 1º: ${SB.first})`);
      await play(b.cdp, spread(strays, 24).map((p) => [p, [cx, cy]]), radius);
      const B = await takeLog(b.page);
      assert.equal(B.paused.length, 0, `toque real que nasceu fora, entrou e soltou dentro do botão pausou: ${B.paused.slice(0, 12).join(' ')}`);
      assert.ok(B.onButton.length >= 12, 'a amostra de toques reais não foi entregue ao botão');

      // ── C. nasce dentro, a até 3 px da borda, e solta 3 px adiante, do lado de fora: nunca pausa ──
      const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      const leave = [];
      for (const [x, y] of all) {
        if (!paused.has(key(x, y))) continue;
        for (const [dx, dy] of DIRS) {
          const qx = x + 3 * dx, qy = y + 3 * dy;
          if (qx < 0 || qy < 0 || qx >= w || qy >= h || vis.has(key(qx, qy))) continue;
          leave.push([[x, y], [qx, qy]]);
          break;
        }
      }
      assert.ok(leave.length > 100, `só ${leave.length} gestos de saída pela borda`);
      const SC = await synthetic(b.page, leave);
      assert.equal(SC.armed, leave.length, 'toque que começou dentro do botão não armou (o controle da saída ficou sem sentido)');
      assert.equal(SC.paused, 0, `toque que começou dentro e terminou fora do botão pausou (${SC.paused} de ${leave.length}; 1º: ${SC.first})`);
      // o fim decide sozinho: o mesmo gesto sem nenhum touchmove no caminho (o sistema pode engolir o movimento)
      const SC0 = await synthetic(b.page, leave, false);
      assert.equal(SC0.paused, 0, `toque que terminou fora do botão sem touchmove no caminho pausou (${SC0.paused} de ${leave.length}; 1º: ${SC0.first})`);
      await play(b.cdp, spread(leave, 24), radius);
      const C = await takeLog(b.page);
      assert.equal(C.paused.length, 0, `toque real que começou dentro e terminou fora do botão pausou: ${C.paused.slice(0, 12).join(' ')}`);
      // controle: o mesmo tamanho de movimento (3 px), mas terminando dentro, pausa
      const stay = must.filter(([x, y], i) => i % 7 === 0 && deep(x + 2, y + 2)).map(([x, y]) => [[x, y], [x + 2, y + 2]]);
      const SS = await synthetic(b.page, stay);
      assert.equal(SS.paused, stay.length, 'mexer 3 px dentro do botão e soltar deveria pausar (controle, eventos sintéticos)');
      await play(b.cdp, spread(stay, 12), radius);
      const C2 = await takeLog(b.page);
      assert.equal(C2.paused.length, Math.min(12, stay.length), 'mexer 3 px dentro do botão e soltar deveria pausar (controle, toques reais)');

      // ── D. a folga de movimento: até 10 px vale; passou, o toque é descartado de vez, mesmo que volte ──
      const from = [cx, cy];
      const D = [
        { g: [from, [cx + 8, cy]], pause: true, what: 'andou 8 px dentro do botão' },
        { g: [from, [cx + 7, cy + 7]], pause: true, what: 'andou 9,9 px dentro do botão' },
        { g: [from, [cx, cy + 12]], pause: false, what: 'andou 12 px, ainda dentro do botão' },
        { g: [from, [cx + 8, cy + 8]], pause: false, what: 'andou 11,3 px, ainda dentro do botão' },
        { g: [from, [cx + 12, cy], from], pause: false, what: 'andou 12 px e voltou ao ponto de partida' },
        { g: [from, [cx - 40, cy + 40], from], pause: false, what: 'saiu do botão e voltou' },
      ];
      assert.ok(deep(cx + 12, cy, 1) && deep(cx, cy + 12, 1) && SLOP === 10, 'o botão é pequeno demais para o teste da folga');
      for (const d of D) {
        await play(b.cdp, [d.g], radius, true);   // um evento por vez: em fila, o navegador funde os touchmove e o desvio some
        const got = (await takeLog(b.page)).paused.length;
        assert.equal(got, d.pause ? 1 : 0, `${d.what}: ${got ? 'pausou' : 'não pausou'}`);
      }

      // ── E. o toque entregue ao botão mas nascido fora é dedo de jogo: dirige a prancha e não pausa ──
      await b.page.evaluate(() => { window.__input.manager.setEnabled(true); });
      const far = strays.reduce((a, p) => (Math.abs(p[0] - cx) + Math.abs(p[1] - cy) > Math.abs(a[0] - cx) + Math.abs(a[1] - cy) ? p : a), strays[0]);
      const before = (await b.snap()).counters.pause;
      const one = (type, x, y) => b.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y, radiusX: radius, radiusY: radius, force: 1 }] });
      await one('touchStart', far[0], far[1]);
      s = await b.snap();
      assert.equal(s.debug.fingers.length, 1, `o toque em ${far} (fora do botão, entregue a ele) não virou dedo de jogo`);
      assert.equal(s.debug.fingers[0].role, 'steer'); assert.equal(s.debug.pausePressed, false);
      const toX = far[0] < w / 2 ? far[0] + 70 : far[0] - 70;
      await one('touchMove', toX, far[1] + 30);
      s = await b.snap();
      assert.notEqual(s.intent.steerX, 0, 'o dedo devolvido ao jogo não dirige a prancha');
      await one('touchEnd');
      s = await b.snap();
      assert.equal(s.debug.fingers.length, 0); assert.equal(s.counters.pause, before, 'o dedo de jogo pausou ao soltar');
      assert.deepEqual(s.intent, { steerX: 0, steerY: 0, action: false });

      // ── F. um identificador que já é dedo de jogo nunca arma a pausa, nem com touchstart em cima do botão ──
      await b.touch.down(7, far[0] < w / 2 ? w * 0.7 : w * 0.3, h * 0.75);
      const armed = await b.page.evaluate(([x, y]) => {
        const btn = document.getElementById('pause');
        const a = new Touch({ identifier: 7, target: btn, clientX: x, clientY: y });
        btn.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, changedTouches: [a], touches: [a], targetTouches: [a] }));
        const pressed = window.__input.manager.debug().pausePressed;
        btn.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, changedTouches: [a], touches: [], targetTouches: [] }));
        return pressed;
      }, [cx, cy]);
      assert.equal(armed, false, 'um dedo de jogo armou a pausa');
      await b.touch.upAll();
      s = await b.snap();
      assert.equal(s.counters.pause, before, 'um dedo de jogo abriu a pausa');
      assert.equal(s.debug.fingers.length, 0);
      assert.equal(s.counters.freeze, 0); assert.equal(s.counters.click + s.counters.clickCapture, 0, 'um clique chegou ao documento');
      assert.deepEqual(b.errors, []);

      t.diagnostic(`${all.length} px varridos; forma visível ${vis.size} px; pausaram ${paused.size}; aro que recusa ${rim} px; ` +
        `${strays.length} toques reais nascidos fora e entregues ao botão (até ${reach} px da caixa), 0 pausas; ` +
        `${enter.length} entradas e ${leave.length} saídas pela borda, 0 pausas`);
    } finally { await b.close(); }
  });
}
