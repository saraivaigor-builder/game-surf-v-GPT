// Jogador casual pela via de toque real (CDP → InputManager → Intent → simulação), na página real.
// Ele não lê a onda: arrasta o polegar para a crista até chegar perto do topo e para a base até chegar perto
// do pé da onda, com tempo de reação. É o que uma pessoa faz nos primeiros minutos.
//   node tests/e2e/jogo-casual.cjs [porta=5190] [praias=arpoador,maresias] [dificuldade=intermediario] [ondas=4] [--verboso]
// Saída: por onda, duração, pontos, nota, nº de manobras e como acabou; no fim, medianas e as metas da direção.
// Chromium headless com toque emulado: mede as regras do jogo, não a sensação em aparelho.
const { chromium } = require('playwright');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const PORT = +(args[0] || 5190), BEACHES = (args[1] || 'arpoador,maresias').split(','), DIFF = args[2] || 'intermediario', WAVES = +(args[3] || 4);
const VERB = process.argv.includes('--verboso');
const W = 844, H = 390, HI = 0.8, LO = 0.38, R = 72, REACT = 2;     // REACT: nº de leituras (≈ 0,1 s cada) de atraso de reação

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.__game && window.__game.state === 'abertura', null, { timeout: 90000 });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p[0]), y: Math.round(p[1]), id: i + 1 })) });
  await page.evaluate((diff) => { const g = window.__game; g.action('abrir'); g.profile.seen.coach = true; g.action('dificuldade', { id: diff }); }, DIFF);
  const all = [];
  for (const beach of BEACHES) {
    for (let w = 0; w < WAVES; w++) {
      await page.evaluate((beach) => {
        const g = window.__game;
        if (g.run && g.run.kind === 'live' && g.run.ride.done) { for (let k = 0; k < 40 && g.state === 'surf'; k++) { g.advance(30); g.manualFrame(1 / 60); } }
        if (g.state === 'surf' || g.state === 'resultado') { if (g.run && g.run.meta.beachId === beach) g.action('outra-onda'); else { g.action('trocar-praia'); g.action('praia', { id: beach }); g.action('surfar'); } }
        else { g.action('praia', { id: beach }); g.action('surfar'); }
        g.manualFrame(1 / 60);
        const r = g.run.ride; window.__evs = [];
        const orig = r.drainEvents.bind(r);
        r.drainEvents = () => { const e = orig(); for (const x of e) if (['trick', 'wipeout', 'end', 'launch', 'warn'].includes(x.type)) window.__evs.push(x.type === 'trick' ? `${x.t.toFixed(1)}:${x.id}+${Math.round(x.points)}` : `${x.t.toFixed(1)}:${x.type}${x.cause ? '=' + x.cause : ''}${x.reason ? '=' + x.reason : ''}${x.kind ? '=' + x.kind : ''}`); return e; };
      }, beach);
      const st0 = await page.evaluate(() => window.__game.state);
      if (st0 !== 'surf') throw new Error(`não entrou na onda em ${beach}: estado ${st0}`);
      const cx = W * 0.3, cy = H * 0.55; let up = true, want = true, lag = 0, done = false;
      await touch('touchStart', [[cx, cy]]);
      while (!done) {
        const s = await page.evaluate(() => { const g = window.__game, v = g.view.raw || g.view, a = v.faceAxesOnScreen(), st = g.run.ride.state; return { u: st.u, ax: [a.up.x, a.up.y, a.line.x, a.line.y] }; });
        const target = s.u > HI ? false : s.u < LO ? true : want;
        if (target !== want) { want = target; lag = REACT; }
        if (lag > 0) lag--; else up = want;                              // só troca depois do tempo de reação
        const a = s.ax, n = Math.hypot(a[0], a[1]) || 1, ln = Math.hypot(a[2], a[3]) || 1, sgn = up ? 1 : -1;
        await touch('touchMove', [[cx + sgn * a[0] / n * R + a[2] / ln * R * 0.4, cy - (sgn * a[1] / n * R + a[3] / ln * R * 0.4)]]);
        // a câmera acompanha sem desenhar (view.advance): os eixos da face na tela ficam os de uma partida de verdade
        done = await page.evaluate(() => { const g = window.__game, v = g.view.raw || g.view; g.advance(12); if (v.advance) v.advance(0.1); return g.run.kind !== 'live' || g.run.ride.done; });
      }
      await touch('touchEnd', []);
      const res = await page.evaluate(() => { const g = window.__game, sc = g.run.ride.score, e = window.__evs; const last = e[e.length - 1] || ''; return { pts: Math.round(sc.points + (sc.pending || 0)), nota: +sc.nota.toFixed(2), t: +g.run.ride.state.t.toFixed(1), tricks: e.filter((x) => /\+\d+$/.test(x)).length, end: (e.find((x) => /wipeout/.test(x)) || last).split(':')[1] || '?', evs: e, paused: g.state === 'pausa' }; });
      all.push({ beach, ...res });
      console.log(`${beach.padEnd(11)} ${String(res.t).padStart(5)} s  ${String(res.pts).padStart(6)} pts  nota ${res.nota.toFixed(1)}  manobras ${res.tricks}  fim ${res.end}`);
      if (VERB) console.log('   ', res.evs.join(' ').slice(0, 600));
    }
  }
  await browser.close();
  const med = (k) => { const a = all.map((x) => x[k]).sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
  const avg = (k) => all.reduce((s, x) => s + x[k], 0) / all.length;
  const foam = all.filter((x) => /foam|behind/.test(x.end)).length / all.length, wipe = all.filter((x) => /wipeout/.test(x.end)).length / all.length;
  console.log(`\n${DIFF}: duração mediana ${med('t')} s | pontos médios ${Math.round(avg('pts'))} | manobras por onda ${avg('tricks').toFixed(1)} | pego pela espuma ${(foam * 100).toFixed(0)}% | quedas ${(wipe * 100).toFixed(0)}%`);
  const easy = DIFF === 'iniciante';
  const checks = [
    [`duração mediana ≥ ${easy ? 16 : 13} s`, med('t') >= (easy ? 16 : 13)],
    ['pelo menos 3 manobras por onda, em média', avg('tricks') >= 3],
    ['pelo menos 1.200 pontos por onda, em média', avg('pts') >= 1200],
    [`pego pela espuma em no máximo ${easy ? 15 : 25}% das ondas`, foam <= (easy ? 0.15 : 0.25)],
    [`quedas em no máximo ${easy ? 10 : 30}% das ondas`, wipe <= (easy ? 0.10 : 0.30)],
    ['nenhum backflip por acidente (o casual nunca usa o segundo dedo)', all.every((x) => !x.evs.some((e) => /backflip/.test(e)))],
    ['nenhuma onda com nota acima de 7 com menos de 3 manobras', all.every((x) => !(x.nota > 7 && x.tricks < 3))],
    ['nenhum toque abriu a pausa', all.every((x) => !x.paused)],
    ['sem erros de página', errors.length === 0],
  ];
  let ok = true; for (const [label, pass] of checks) { console.log(pass ? '  ok  ' : ' FALHA', label); ok = ok && pass; }
  if (errors.length) console.log(errors.slice(0, 3).join('\n'));
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
