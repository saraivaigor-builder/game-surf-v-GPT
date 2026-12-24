// Regras de ouro da pontuação, na página real e pelo caminho de entrada real (toques por CDP → InputManager →
// Intent → simulação): quem não toca não pontua, e batucada aleatória não chega perto de quem surfa.
//   node tests/e2e/jogo-pontuacao.cjs [porta=5190] [ondas=4]
// Chromium headless com toque emulado. Não é aparelho físico. A simulação anda por game.advance() (sem
// desenhar), então o resultado não depende da velocidade do GL por software.
const { chromium } = require('playwright');
const PORT = +(process.argv[2] || 5190), WAVES = +(process.argv[3] || 4);
const W = 844, H = 390;

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.__game && window.__game.state === 'abertura', null, { timeout: 90000 });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p[0]), y: Math.round(p[1]), id: p[2] ?? i + 1 })) });
  const step = (n) => page.evaluate((n) => { const g = window.__game, v = g.view.raw || g.view; g.advance(n); if (v.advance) v.advance(n / 120); const r = g.run; return { done: !r || r.kind !== 'live' || r.ride.done, state: g.state, t: r ? r.ride.state.t : 0 }; }, n);
  const score = () => page.evaluate(() => { const g = window.__game, r = g.run, sc = r && r.ride.score; return sc ? { points: Math.round(sc.points + (sc.pending || 0)), banked: Math.round(sc.points), nota: +(sc.nota || 0).toFixed(2), tricks: (sc.tricks || []).length, t: +r.ride.state.t.toFixed(1), wipe: r.ride.state.phase === 'wipeout' } : null; });

  // entra no jogo: primeira onda pelo botão, e o laço de quadros para (a simulação passa a andar só pelo teste)
  await page.evaluate(() => { const g = window.__game; g.action('abrir'); g.profile.seen.coach = true; g.action('surfar'); g.manualFrame(1 / 60); });

  const pauses = async () => (await page.evaluate(() => window.__game.state)) === 'pausa';
  const players = {
    // 1) não toca em nada
    parado: async () => { let r; do { r = await step(60); } while (!r.done); },
    // 2) batucada: toques, arrastos e dois dedos ao acaso, sem olhar a onda
    batucada: async (seed) => {
      const rnd = rng(seed); let r, down = [];
      do {
        const k = rnd();
        if (!down.length || k < 0.25) { down = [[40 + rnd() * (W - 80), 60 + rnd() * (H - 80), 1]]; if (rnd() < 0.3) down.push([40 + rnd() * (W - 80), 60 + rnd() * (H - 80), 2]); await touch('touchStart', down); }
        else if (k < 0.8) { down = down.map((p) => [Math.min(W - 10, Math.max(10, p[0] + (rnd() - 0.5) * 260)), Math.min(H - 10, Math.max(50, p[1] + (rnd() - 0.5) * 220)), p[2]]); await touch('touchMove', down); }
        else { await touch('touchEnd', []); down = []; }
        r = await step(2 + Math.floor(rnd() * 22));               // 17 a 200 ms entre gestos
      } while (!r.done);
      if (down.length) await touch('touchEnd', []);
    },
    // 3) iniciante que surfa: sobe e desce a face no ritmo, pelo mesmo caminho de toque
    ritmo: async () => {
      let r, up = true; const cx = W * 0.3, cy = H * 0.55;
      await touch('touchStart', [[cx, cy, 1]]);
      do {
        const axes = await page.evaluate(() => { const g = window.__game, v = g.view.raw || g.view; const a = v.faceAxesOnScreen ? v.faceAxesOnScreen() : null; const s = g.run.ride.state; return { u: s.u, ax: a ? [a.up.x, a.up.y, a.line.x, a.line.y] : null }; });
        if (axes.u > 0.78) up = false; else if (axes.u < 0.22) up = true;
        // arrasta para a crista ou para a base como elas aparecem na tela (y da tela cresce para baixo)
        const a = axes.ax || [0, 1, -1, 0];
        const n = Math.hypot(a[0], a[1]) || 1, sgn = up ? 1 : -1;
        const ln = Math.hypot(a[2], a[3]) || 1;
        const dx = sgn * a[0] / n * 70 + a[2] / ln * 30, dy = -(sgn * a[1] / n * 70 + a[3] / ln * 30);
        await touch('touchMove', [[cx + dx, cy + dy, 1]]);
        r = await step(12);
      } while (!r.done);
      await touch('touchEnd', []);
    },
  };

  const table = {};
  let paused = false;
  for (const name of Object.keys(players)) {
    table[name] = [];
    for (let i = 0; i < WAVES; i++) {
      // fecha a onda anterior (a cauda dura cerca de 1 s) e pede a próxima pelo app
      const st = await page.evaluate(() => {
        const g = window.__game;
        if (g.run && g.run.kind === 'live' && g.run.ride.done) { for (let k = 0; k < 40 && g.state === 'surf'; k++) { g.advance(30); g.manualFrame(1 / 60); } }
        if (g.state !== 'surf') g.action('outra-onda');
        g.manualFrame(1 / 60);
        return g.state;
      });
      if (st !== 'surf') throw new Error(`não entrou na onda: estado ${st}`);
      await players[name](1000 + i * 77);
      paused = paused || await pauses();
      table[name].push(await score());
    }
  }
  await browser.close();

  const mean = (a, k) => a.reduce((s, x) => s + x[k], 0) / a.length;
  const fmt = (a) => a.map((x) => `${x.points} (${x.nota})`).join('  ');
  for (const k of Object.keys(table)) console.log(k.padEnd(9), fmt(table[k]), ' | média', Math.round(mean(table[k], 'points')), 'nota', mean(table[k], 'nota').toFixed(2));
  const checks = [
    ['parado: zero ponto em todas as ondas', table.parado.every((x) => x.points === 0)],
    ['parado: nota ≤ 0,5 em todas as ondas', table.parado.every((x) => x.nota <= 0.5)],
    ['batucada: média de pontos abaixo da metade de quem surfa no ritmo', mean(table.batucada, 'points') < 0.5 * mean(table.ritmo, 'points')],
    ['batucada: nota média abaixo de 2,0', mean(table.batucada, 'nota') < 2.0],
    ['quem surfa no ritmo pontua em pelo menos metade das ondas', table.ritmo.filter((x) => x.points > 0).length >= WAVES / 2],
    ['nenhum toque abriu a pausa', !paused],
    ['sem erros de página', errors.length === 0],
  ];
  let ok = true;
  for (const [label, pass] of checks) { console.log(pass ? '  ok  ' : ' FALHA', label); ok = ok && pass; }
  if (errors.length) console.log(errors.slice(0, 3).join('\n'));
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
