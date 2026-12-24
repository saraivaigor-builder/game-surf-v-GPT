'use strict';
// Requisitos 6 e 7: depois de uma bateria de gestos a página não rolou nem deu zoom, e nenhum
// 'click' chegou ao documento a partir de toques na superfície de jogo.
// Cada verificação tem um controle: a mesma sequência numa página SEM as travas rola, amplia e
// gera clique — prova de que o teste enxerga o defeito quando ele existe.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { SCHEMES, DEVICE_NAMES, DEVICES, getBrowser, openBench, closeBrowser, Touches } = require('./input-_lib.cjs');

after(closeBrowser);

const CONTROL_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0"><div style="height:3000px;background:linear-gradient(#fff,#08f)">controle</div>
<script>
window.c = { click: 0, contextmenu: 0, scroll: 0 };
document.addEventListener('click', () => c.click++);
document.addEventListener('contextmenu', () => c.contextmenu++);
window.addEventListener('scroll', () => c.scroll++, true);
window.state = () => ({ x: scrollX, y: scrollY, scale: visualViewport.scale, pageTop: visualViewport.pageTop, c: window.c });
</script></body></html>`;

/** Gestos que o navegador gosta de interpretar por conta própria. */
async function gestures(page, t, w, h) {
  const wait = (ms) => page.waitForTimeout(ms);
  const cx = w * 0.5, cy = h * 0.6;
  // rolagem para cima, para baixo e de lado
  await t.down(1, cx, h * 0.8); for (let i = 1; i <= 10; i++) { await t.move(1, cx, h * 0.8 - i * h * 0.05); await wait(12); } await t.up(1);
  await wait(120);
  await t.down(1, cx, h * 0.35); for (let i = 1; i <= 10; i++) { await t.move(1, cx, h * 0.35 + i * h * 0.05); await wait(12); } await t.up(1);
  await t.down(1, w * 0.8, cy); for (let i = 1; i <= 8; i++) { await t.move(1, w * 0.8 - i * w * 0.07, cy); await wait(12); } await t.up(1);
  // puxar para atualizar: do alto da tela para baixo
  await t.down(1, cx, h * 0.3); for (let i = 1; i <= 10; i++) { await t.move(1, cx, h * 0.3 + i * h * 0.06); await wait(12); } await t.up(1);
  await wait(120);
  // pinça abrindo e fechando
  await t.down(1, cx - 20, cy); await t.down(2, cx + 20, cy);
  for (let i = 1; i <= 10; i++) { await t.moveMany({ 1: [cx - 20 - i * 12, cy], 2: [cx + 20 + i * 12, cy] }); await wait(12); }
  for (let i = 10; i >= 1; i--) { await t.moveMany({ 1: [cx - 20 - i * 6, cy], 2: [cx + 20 + i * 6, cy] }); await wait(12); }
  await t.upAll();
  await t.down(1, cx - 15, cy - 15); await t.down(2, cx + 15, cy + 15);
  for (let i = 1; i <= 10; i++) { await t.moveMany({ 1: [cx - 15 - i * 10, cy - 15 - i * 10], 2: [cx + 15 + i * 10, cy + 15 + i * 10] }); await wait(12); }
  await t.upAll();
  await wait(150);
  // toque duplo (zoom) e toque duplo com arrasto (zoom de um dedo)
  for (let k = 0; k < 2; k++) { await t.down(1, cx, cy); await wait(25); await t.up(1); await wait(70); }
  await wait(350);
  await t.down(1, cx, cy); await wait(25); await t.up(1); await wait(70);
  await t.down(1, cx, cy); for (let i = 1; i <= 6; i++) { await t.move(1, cx, cy + i * 18); await wait(12); } await t.up(1);
  // toque longo (menu de contexto, seleção de texto)
  await t.down(1, cx, cy); await wait(750); await t.up(1);
  // toque simples
  await t.down(1, cx + 30, cy); await wait(30); await t.up(1);
  await wait(400);
}

test('controle: sem as travas, os mesmos gestos rolam, ampliam e geram clique', async () => {
  const browser = await getBrowser();
  const { defaultBrowserType, ...desc } = DEVICES['iPhone 15 retrato'];
  const context = await browser.newContext(desc);
  try {
    const page = await context.newPage();
    await page.setContent(CONTROL_HTML);
    const cdp = await context.newCDPSession(page);
    const t = new Touches(cdp);
    const { w, h } = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    await page.waitForTimeout(200);
    await gestures(page, t, w, h);
    const s = await page.evaluate(() => window.state());
    assert.ok(s.y > 0 || s.pageTop > 0 || s.c.scroll > 0, `a página de controle não rolou (${JSON.stringify(s)})`);
    assert.ok(s.scale > 1.01, `a página de controle não deu zoom (${JSON.stringify(s)})`);
    assert.ok(s.c.click >= 1, `a página de controle não recebeu clique (${JSON.stringify(s)})`);
  } finally { await context.close(); }
});

for (const device of DEVICE_NAMES) {
  for (const scheme of SCHEMES) {
    test(`6+7. sem rolagem, sem zoom, sem clique — ${device} — ${scheme}`, async () => {
      // tall=1 deixa o documento rolável de propósito: quem segura é o módulo de input, não o CSS
      const b = await openBench(device, { scheme, tall: 1 });
      try {
        const { w, h } = await b.size();
        const s0 = await b.snap();
        const scrollable = await b.page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
        assert.ok(scrollable > 1000, 'a bancada deveria estar rolável neste modo');
        await gestures(b.page, b.touch, w, h);
        const s = await b.snap();
        assert.deepEqual(s.scroll, { x: 0, y: 0, top: 0 }, 'a página rolou');
        assert.deepEqual(s.pan, { left: 0, top: 0, pageLeft: 0, pageTop: 0 }, 'o viewport visual se deslocou');
        assert.equal(s.scale, 1, 'a página deu zoom');
        assert.equal(s.counters.scroll, 0, 'houve evento de scroll');
        assert.deepEqual(s.viewport, s0.viewport);
        assert.equal(s.counters.click + s.counters.clickCapture, 0, 'um clique chegou ao documento');
        assert.equal(s.counters.dblclick, 0); assert.equal(s.counters.mousedown, 0, 'eventos de mouse de compatibilidade');
        assert.equal(s.counters.contextmenuOpen, 0, 'menu de contexto abriu');
        assert.equal(s.counters.selectstart, 0);
        assert.equal(s.counters.pause, 0); assert.equal(s.counters.freeze, 0);
        assert.equal(s.debug.fingers.length, 0);
        assert.ok(s.debug.counts.start >= 12, 'os gestos não chegaram à superfície');
        assert.deepEqual(b.errors, []);
      } finally { await b.close(); }
    });
  }
}

test('7b. regra do clique: morto na superfície e no botão de pausa; morto em toda a página durante a onda; vivo nos menus', async () => {
  const b = await openBench('iPhone 15 retrato', { scheme: 'direcao', ctl: 1 });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    const tap = async (x, y) => { await t.down(1, x, y); await b.wait(30); await t.up(1); await b.wait(120); };
    const clicks = async () => { const s = await b.snap(); return s.counters.click + s.counters.clickCapture; };
    const center = (sel) => b.page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);

    // controle positivo: num elemento liberado (data-input-allow-click) o toque vira clique normalmente
    const ctl = await center('#ctl');
    await tap(ctl.x, ctl.y);
    assert.equal(await clicks(), 2, 'o toque no elemento liberado deveria gerar clique (captura + bolha)');

    // um botão qualquer de HUD, sem liberação, criado por cima da superfície
    await b.page.evaluate(() => {
      const el = document.createElement('button');
      el.id = 'probe'; el.textContent = 'HUD';
      el.style.cssText = 'position:fixed;left:8px;top:45%;width:80px;height:44px;z-index:9';
      el.addEventListener('click', () => { window.__probe = (window.__probe || 0) + 1; });
      document.body.appendChild(el);
    });
    const probe = await center('#probe');
    await tap(probe.x, probe.y);
    assert.equal(await clicks(), 2, 'durante a onda um clique de HUD chegou ao documento');
    assert.equal(await b.page.evaluate(() => window.__probe || 0), 0, 'durante a onda um listener de click foi chamado');
    assert.ok((await b.snap()).debug.counts.clicksBlocked >= 1);

    // clique sintético direto na superfície (o que um webview faria depois do gesto): não passa
    await b.page.evaluate(() => {
      const el = document.getElementById('surface');
      el.click();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 100, clientY: 300 }));
      el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    assert.equal(await clicks(), 2, 'clique na superfície chegou ao documento');

    // com a partida parada (menu aberto) os cliques dos menus funcionam
    const pr = await b.pauseRect();
    await t.down(1, pr.cx, pr.cy); await t.up(1);
    // clique fantasma logo depois do toque de pausa, caindo num botão do menu que acabou de abrir
    await b.page.mouse.click(probe.x, probe.y);
    let s = await b.snap();
    assert.equal(s.counters.pause, 1); assert.equal(s.debug.enabled, false);
    assert.equal(await b.page.evaluate(() => window.__probe || 0), 0, 'clique fantasma depois da pausa passou');
    await b.wait(400);                                      // fora da janela de clique fantasma
    await tap(probe.x, probe.y);
    assert.equal(await b.page.evaluate(() => window.__probe || 0), 1, 'com o menu aberto o clique tem de funcionar');
    assert.equal(await clicks(), 4);

    // clique fantasma logo depois de um gesto de jogo que terminou com a partida já parada
    await t.down(1, w * 0.5, h * 0.7); await t.move(1, w * 0.5 + 30, h * 0.7); await t.up(1);
    await b.page.mouse.click(probe.x, probe.y);            // clique real, 0 ms depois do fim do toque
    assert.equal(await b.page.evaluate(() => window.__probe || 0), 1, 'clique fantasma passou');
    s = await b.snap();
    assert.equal(s.counters.pause, 1);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
