// QA 6 — quedas e recomeço: cair de todo jeito que os robôs conseguem, recomeçar 30 vezes seguidas pelo menu
// de pausa (toque real), reiniciar em bateria, sair no meio da onda em cada modo, abrir os ajustes no meio da
// onda, pausar durante a queda. Procura estado preso: HUD sumido, contagem que não acaba, toque morto,
// cena de áudio errada, onda correndo atrás de uma tela.
//   node tests/e2e/qa-quedas.cjs [porta=5192] [--verboso]
// Chromium headless, toque emulado; não é aparelho físico. Som: o headless não toca nada — só se confere a
// CENA de áudio que o jogo pediu (menu/onda/pausa/resultado), não o que sai do alto-falante.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-quedas');

(async () => {
  const s = await qa.open({ coach: false });
  const health = () => s.ev(() => {
    const g = window.__game, d = g.debug(), ui = document.getElementById('ui');
    const hud = document.querySelector('.hud'), pb = document.querySelector('.hud__pausa');
    const shown = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05;
    let audio = null; try { const a = g.audio.raw.getState(); audio = a && (a.cena || a.scene || a.estado || JSON.stringify(a).slice(0, 80)); } catch { audio = '?'; }
    return { state: d.state, ui: d.ui, counting: d.counting, frozen: d.frozen, simulating: d.simulating, kind: d.run && d.run.kind, t: d.run ? +d.run.t.toFixed(2) : null, done: d.run && d.run.done, sobre: ui.dataset.sobre || '', hud: shown(hud), pauseBtn: shown(pb), enabled: g.input.enabled, fingers: g.input.debug().fingers.length, scale: g.loop.timeScale, audio, pauses: d.pauses };
  });
  const surfOk = (h) => h.state === 'surf' && h.ui === null && !h.frozen && h.simulating && h.kind === 'live' && h.hud && h.pauseBtn && h.enabled && h.scale === 1 && h.sobre !== 'pausa';
  const touchAlive = async () => {
    await s.touch('touchStart', [[300, 260, 1]]); await s.touch('touchMove', [[300, 170, 1]]);
    const m = await s.ev(() => { const g = window.__game; const i = g.input.intent(); return { m: Math.hypot(i.steerX, i.steerY), f: g.input.debug().fingers.length }; });
    await s.touch('touchEnd', []);
    return m.m > 0.2 && m.f === 1;
  };

  // ───────────── A. cair de todo jeito ─────────────
  await t.step('quedas', async () => {
    const r = await s.ev(() => {
      const g = window.__game, falls = {}, ends = {}, bad = [];
      const combos = [];
      for (const beach of ['prainha', 'grumari', 'conceicao', 'itamambuca', 'felix', 'maresias', 'cacimba']) for (const size of ['pequeno', 'grande']) {
        for (let k = 0; k < 4; k++) combos.push([beach, size, 'random', { seed: 100 + k * 17 }]);
        combos.push([beach, size, 'aerial', null], [beach, size, 'tube', null], [beach, size, 'idle', null], [beach, size, 'excelente', { human: { delayMs: 260 } }], [beach, size, 'beginner', null]);
        // mãos desastradas escritas aqui (não são robôs do jogo): comando fixo ou trocado sem olhar a onda
        for (const clumsy of ['@sobe', '@sobe-girando', '@volta', '@tranco', '@aperta', '@sobe-desce']) combos.push([beach, size, clumsy, null]);
      }
      const CLUMSY = {
        '@sobe': () => ({ steerX: 0.15, steerY: 1, action: false }),
        '@sobe-girando': () => ({ steerX: 0.3, steerY: 1, action: true }),
        '@volta': () => ({ steerX: -1, steerY: 0.2, action: false }),
        '@tranco': (st) => ({ steerX: Math.floor(st.t * 6) % 2 ? 1 : -1, steerY: Math.floor(st.t * 3) % 2 ? 0.6 : -0.6, action: false }),
        '@aperta': (st) => ({ steerX: 0.6, steerY: Math.sin(st.t * 3), action: true }),
        '@sobe-desce': (st) => ({ steerX: 0.2, steerY: Math.floor(st.t / 0.9) % 2 ? -1 : 1, action: Math.floor(st.t / 1.8) % 2 === 1 }),
      };
      let n = 0;
      for (const [beach, size, bot, opts] of combos) {
        g.action('ir', { to: 'praias' }); g.action('praia', { id: beach }); g.action('condicao', { key: 'size', value: size }); g.action('surfar');
        if (g.state !== 'surf') { bad.push(`${beach}/${size}: não entrou (${g.state})`); continue; }
        let f; try { f = CLUMSY[bot] || g.bots(bot, opts || undefined); } catch (e) { bad.push(`robô ${bot}: ${e.message}`); g.action('sair'); continue; }
        g.autopilot = (st) => f(st);
        for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60);
        g.autopilot = null; n++;
        const d = g._resultData;
        if (g.state !== 'resultado' || !d) { bad.push(`${beach}/${size}/${bot}: não chegou ao resultado (${g.state})`); g.goHome(); continue; }
        ends[d.wave.endReason] = (ends[d.wave.endReason] || 0) + 1;
        if (d.wave.wipeout) {
          const c = String(d.wave.wipeout); falls[c] = (falls[c] || 0) + 1;
          if (!d.wave.endReason || /undefined|null|NaN/.test(d.wave.endReason + c)) bad.push(`${beach}/${bot}: texto de queda ruim "${d.wave.endReason}" / "${c}"`);
        }
        // recomeço logo depois da queda
        g.action('outra-onda');
        const st = g.run && g.run.ride.state;
        if (g.state !== 'surf' || !st || st.t > 1.5 || g.run.ride.done || g.count || g.loop.timeScale !== 1 || !g.input.enabled) bad.push(`${beach}/${bot}: recomeço ruim (estado ${g.state}, t ${st && st.t}, done ${g.run && g.run.ride.done})`);
        g.action('sair');
        if (g.state !== 'inicio') { bad.push(`${beach}/${bot}: sair → ${g.state}`); g.goHome(); }
      }
      return { n, falls, ends, bad };
    });
    const kinds = Object.keys(r.falls);
    t.check(r.bad.length === 0, `${r.n} ondas com robôs desastrados: toda queda chega ao resultado e o recomeço sai limpo`, { detail: r.bad.slice(0, 5).join('\n') });
    t.check(kinds.length >= 3, `quedas exercitadas: ${kinds.length} causas diferentes (das 15 que o jogo tem)`, { detail: JSON.stringify(r.falls) });
    t.note(`causas de queda vistas: ${JSON.stringify(r.falls)}`);
    t.note(`fins de onda vistos: ${JSON.stringify(r.ends)}`);
  });

  // ───────────── B. 30 recomeços seguidos pelo menu de pausa, por toque real ─────────────
  await t.step('30 recomeços', async () => {
    await s.ev(() => { const g = window.__game; g.goHome(); g.action('praia', { id: 'grumari' }); g.action('condicao', { key: 'size', value: 'grande' }); });
    await s.go('surfar', (g) => g.state === 'surf');
    const rnd = qa.rng(42);
    const bad = [], how = { pausa: 0, resultado: 0 };
    let deadTouch = 0;
    for (let i = 0; i < 30; i++) {
      const secs = 0.3 + rnd() * 11;
      await s.ev(([n, seed]) => { const g = window.__game; const f = g.bots('random', { seed }); g.autopilot = (st) => f(st); g.advance(n); g.autopilot = null; }, [Math.round(secs * 120), 7 + i]);
      const st = await s.state();
      if (st === 'resultado') { how.resultado++; await s.go('outra-onda', (g) => g.state === 'surf', { timeout: 15000 }); }
      else {
        how.pausa++;
        if (i % 2) await s.page.keyboard.press('Escape');
        else { const c = await s.ev(() => { const r = document.querySelector('.hud__pausa').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await s.tapXY(c[0], c[1], 40); }
        // a onda pode acabar sozinha entre o avanço e o toque: aí o recomeço é pela tela de resultado
        try { await s.until((g) => g.state === 'pausa' || g.state === 'resultado', 8000); } catch { bad.push(`#${i + 1}: a pausa não abriu (estado ${await s.state()}, ${JSON.stringify(await health())})`); await s.ev(() => window.__game.pause()); }
        if ((await s.state()) === 'resultado') { how.pausa--; how.resultado++; await s.go('outra-onda', (g) => g.state === 'surf', { timeout: 15000 }); }
        else await s.go('reiniciar', (g) => g.state === 'surf', { timeout: 15000 });
      }
      const h = await health();
      if (!surfOk(h) || h.t > 1.5 || h.done) bad.push(`#${i + 1}: ${JSON.stringify(h)}`);
      if (h.counting) { try { await s.until((g) => !g.count, 20000); } catch { bad.push(`#${i + 1}: contagem não termina`); } }
      if (i % 5 === 0 && !(await touchAlive())) deadTouch++;
    }
    t.check(bad.length === 0, `30 recomeços seguidos (${how.pausa} pelo menu de pausa, ${how.resultado} pela tela de resultado): onda nova, HUD, controle e relógio certos em todos`, { bug: 'QA-28', detail: bad.slice(0, 4).join('\n') });
    t.check(deadTouch === 0, 'depois de recomeçar, o toque comanda (conferido a cada 5 recomeços)', { bug: 'QA-28', detail: `toque morto em ${deadTouch} de 6 conferências` });
    const p = await s.ev(() => { const g = window.__game; return { waves: g.profile.stats.waves, xp: g.profile.xp }; });
    t.note(`depois dos 30 recomeços: ${p.waves} ondas contadas no perfil, ${p.xp} XP`);
    await s.ev(() => window.__game.goHome());
  });

  // ───────────── C. queda + pausa: pausar e retomar durante a queda e durante o fim da onda ─────────────
  await t.step('pausa durante a queda', async () => {
    const found = await s.ev(() => {
      const g = window.__game;
      for (let k = 0; k < 40; k++) {
        g.goHome(); g.action('praia', { id: 'prainha' }); g.action('condicao', { key: 'size', value: 'grande' }); g.action('surfar');
        const f = g.bots('random', { seed: 300 + k }); g.autopilot = (st) => f(st);
        for (let i = 0; i < 3600 && !g.run.ride.done && g.state === 'surf'; i++) { g.advance(1); if (g.run.ride.state.phase === 'wipeout') { g.autopilot = null; return { k, phase: 'wipeout', t: g.run.ride.state.t }; } }
        g.autopilot = null;
      }
      return null;
    });
    if (!found) { t.note('não consegui provocar queda com o robô aleatório em 40 ondas na Prainha grande: caso não coberto'); return; }
    await s.page.keyboard.press('Escape'); await s.sleep(250);
    const h1 = await health();
    t.check(h1.state === 'pausa', 'no meio da queda, a pausa abre', { detail: JSON.stringify(h1) });
    await s.go('continuar', (g) => g.state === 'surf', { timeout: 15000 });
    try { await s.until((g) => !g.count, 25000); } catch { t.check(false, 'depois de retomar no meio da queda, a contagem termina', { bug: 'QA-13', detail: JSON.stringify(await health()) }); }
    // congela e volta no meio da queda
    await s.visibility(true); await s.sleep(200); await s.visibility(false);
    try { await s.until((g) => !g.count && !g.loop.frozen, 25000); } catch { t.check(false, 'sair e voltar no meio da queda: a contagem termina', { bug: 'QA-13', detail: JSON.stringify(await health()) }); }
    try { await s.until((g) => g.state === 'resultado', 40000); t.check(true, 'queda pausada, retomada, congelada e descongelada: a onda chega ao resultado'); }
    catch { t.check(false, 'queda pausada, retomada, congelada e descongelada: a onda chega ao resultado', { bug: 'QA-13', detail: JSON.stringify(await health()) }); await s.shot('13-queda-presa'); }
    await s.ev(() => window.__game.goHome());
  });

  // ───────────── D. reiniciar em bateria gasta a onda; 5 reinícios fecham a bateria ─────────────
  await t.step('reiniciar em bateria', async () => {
    await s.ev(() => { const g = window.__game; g.action('ir', { to: 'bateria' }); g.action('surfar'); g.action('proxima-onda'); });
    const seen = [];
    for (let i = 0; i < 5; i++) {
      if ((await s.state()) !== 'surf') break;
      await s.ev(() => { window.__game.advance(240); });
      await s.page.keyboard.press('Escape'); await s.until((g) => g.state === 'pausa', 8000);
      const txt = (await s.text()).replace(/\n+/g, ' / ');
      if (i === 0) t.check(/nota zero|conta como|gasta|perde/i.test(txt), 'bateria: o menu de pausa avisa que reiniciar gasta a onda', { bug: 'QA-29', detail: txt.slice(0, 220) });
      await s.tapK('reiniciar'); await s.sleep(500);
      const d = await s.ev(() => { const g = window.__game; return { state: g.state, ui: g.debug().ui, waves: g.ctx && g.ctx.heat ? g.ctx.heat.view().me.waves.length : null, finished: g.ctx && g.ctx.heat ? g.ctx.heat.finished : null }; });
      seen.push(d);
    }
    const last = seen[seen.length - 1] || {};
    t.check(seen.length === 5 && seen.every((d, i) => d.waves === i + 1), 'bateria: cada reinício pelo menu de pausa conta como uma onda gasta', { detail: JSON.stringify(seen) });
    t.check(last.state === 'bateria' && last.ui === 'bateria' && last.finished === true, 'bateria: o 5º reinício fecha a bateria e mostra a tela de fim (nada preso)', { detail: JSON.stringify(last) });
    const h = await health();
    t.check(!h.hud || h.sobre === '', 'fim de bateria por reinício: sem menu de pausa nem HUD pendurados', { detail: JSON.stringify(h) });
    await s.ev(() => window.__game.action('sair'));
  });

  // ───────────── E. sair no meio da onda, em cada modo ─────────────
  for (const [mode, enter, expect] of [
    ['surfe livre', (g) => { g.goHome(); g.action('surfar'); }, 'inicio'],
    ['bateria', (g) => { g.goHome(); g.action('ir', { to: 'bateria' }); g.action('surfar'); g.action('proxima-onda'); }, 'inicio'],
    ['campeonato', (g) => { g.goHome(); g.action('ir', { to: 'campeonato' }); g.action('disputar'); g.action('proxima-onda'); }, 'campeonato'],
    ['treino', (g) => { g.goHome(); g.action('licao', { id: 'cavada' }); }, 'inicio'],
    ['desafio', (g) => { g.goHome(); g.action('ir', { to: 'desafio' }); g.action('surfar'); }, 'inicio'],
  ]) {
    await t.step(`sair no meio — ${mode}`, async () => {
      await s.ev(`(${enter.toString()})(window.__game)`);
      const st0 = await s.state();
      if (st0 !== 'surf') { t.check(false, `${mode}: entrou na água`, { detail: st0 }); return; }
      const p0 = await s.ev(() => { const g = window.__game; const f = g.bots('excelente'); g.autopilot = (st) => f(st); g.advance(120 * 9); g.autopilot = null; return { xp: g.profile.xp, waves: g.profile.stats.waves, pts: g.run.ride.score.points }; });
      await s.page.keyboard.press('Escape'); await s.until((g) => g.state === 'pausa', 8000);
      await s.go('sair', (g) => g.state !== 'pausa', { timeout: 15000 });
      await s.sleep(400);
      const h = await health();
      t.check(h.state === expect && h.ui === expect && h.sobre === '' && !h.pauseBtn && !h.counting && !h.frozen && h.simulating, `${mode}: pausa → sair leva a "${expect}" sem HUD, sem sobreposição, sem contagem`, { bug: 'QA-28', detail: JSON.stringify(h) });
      const p1 = await s.ev(() => { const g = window.__game; return { xp: g.profile.xp, waves: g.profile.stats.waves, kind: g.run && g.run.kind }; });
      t.check(p1.xp === p0.xp && p1.waves === p0.waves, `${mode}: sair no meio da onda não rende XP nem conta onda (tinha ${Math.round(p0.pts)} pontos em aberto)`, { detail: JSON.stringify([p0, p1]) });
      // a tela responde a toque de verdade depois de sair
      const k = expect === 'inicio' ? 'ir:praias' : 'voltar';
      let alive = true; try { await s.go(k, (g, exp) => g.state !== exp, { timeout: 10000, arg: expect }); } catch { alive = false; }
      t.check(alive, `${mode}: depois de sair, os botões do menu respondem ao toque`, { bug: 'QA-28', detail: JSON.stringify(await health()) });
      await s.ev(() => window.__game.goHome());
    });
  }

  // ───────────── F. ajustes no meio da onda ─────────────
  await t.step('ajustes no meio da onda', async () => {
    await s.ev(() => { const g = window.__game; g.goHome(); g.action('ajuste', { key: 'scheme', value: 'direcao' }); g.action('ajuste', { key: 'lefty', value: false }); g.action('surfar'); g.advance(600); });
    const tA = (await health()).t;
    await s.page.keyboard.press('Escape'); await s.until((g) => g.state === 'pausa', 8000);
    await s.go('ir:ajustes', (g) => g.debug().ui === 'ajustes', { timeout: 10000 });
    const h1 = await health();
    t.check(h1.state === 'pausa' && h1.ui === 'ajustes', 'pausa → ajustes: a onda continua pausada atrás da tela', { detail: JSON.stringify(h1) });
    // muda esquema e mão por toque real
    const keys = await s.keys();
    const kScheme = keys.find((k) => /umtoque/.test(k)), kLefty = keys.find((k) => /lefty|canhoto/.test(k));
    if (kScheme) await s.tapK(kScheme); await s.sleep(250);
    if (kLefty) await s.tapK(kLefty); await s.sleep(250);
    const set1 = await s.ev(() => { const g = window.__game; return { p: g.profile.settings.scheme, i: g.input.settings.scheme, lefty: g.profile.settings.lefty, il: g.input.settings.leftHanded }; });
    t.check(!!kScheme && set1.p === 'umtoque' && set1.i === 'umtoque', 'ajustes no meio da onda: trocar o esquema por toque vale na hora (perfil e controle)', { detail: `botões: ${keys.filter((k) => /chave|scheme|esquema|umtoque/.test(k)).join(', ')} → ${JSON.stringify(set1)}` });
    await s.go('voltar', (g) => g.debug().ui !== 'ajustes', { timeout: 10000 });
    const h2 = await health();
    t.check(h2.state === 'pausa' && h2.sobre === 'pausa', 'ajustes → voltar: cai de novo no menu de pausa', { detail: JSON.stringify(h2) });
    await s.go('continuar', (g) => g.state === 'surf', { timeout: 10000 });
    await s.until((g) => !g.count, 25000);
    const h3 = await health();
    t.check(surfOk(h3) && h3.t >= tA && h3.t < tA + 3, 'pausa → ajustes → voltar → continuar: a mesma onda segue de onde parou', { detail: `t antes ${tA}; ${JSON.stringify(h3)}` });
    if (kLefty) t.check((await s.ev(() => !!document.querySelector('.hud--canhoto'))) === set1.lefty, 'trocar a mão nos ajustes no meio da onda: o HUD acompanha ao voltar', { detail: JSON.stringify(set1) });

    // o caso do teclado: pausa → ajustes → Esc. A onda NÃO pode voltar a correr atrás da tela de ajustes.
    for (const key of ['Escape', 'KeyP']) {
      await s.ev(() => { const g = window.__game; if (g.state !== 'surf') { g.goHome(); g.action('surfar'); } g.count = null; g.ui.overlay(null); });
      await s.page.keyboard.press('Escape'); await s.until((g) => g.state === 'pausa', 8000);
      await s.go('ir:ajustes', (g) => g.debug().ui === 'ajustes', { timeout: 10000 });
      const tB = (await health()).t;
      await s.page.keyboard.press(key); await s.sleep(2600);
      const h = await health();
      const bad = h.ui === 'ajustes' && h.state === 'surf';
      t.check(!bad, `pausa → ajustes → tecla ${key === 'Escape' ? 'Esc' : 'P'}: a onda não volta a correr escondida atrás dos ajustes`, { bug: 'QA-30', detail: `tela "${h.ui}", estado "${h.state}", onda em t=${h.t} (estava em ${tB}), contagem ${h.counting}, controle ligado ${h.enabled}` });
      if (bad) {
        if (key === 'Escape') await s.shot('30-onda-correndo-atras-dos-ajustes');
        // e a tela de ajustes ainda responde?
        const kk = (await s.keys()).find((k) => k === 'voltar');
        const tapped = kk ? await s.tapK('voltar', { timeout: 3000 }) : false; await s.sleep(700);
        const h4 = await health();
        t.check(h4.ui !== 'ajustes', `depois disso, o botão "voltar" dos ajustes ainda funciona (${key === 'Escape' ? 'Esc' : 'P'})`, { bug: 'QA-30', detail: `toque dado: ${tapped}; tela "${h4.ui}", estado "${h4.state}", t=${h4.t}` });
      }
      await s.ev(() => { const g = window.__game; g.goHome(); });
    }
    await s.ev(() => { const g = window.__game; g.action('ajuste', { key: 'scheme', value: 'direcao' }); g.action('ajuste', { key: 'lefty', value: false }); });
  });

  // ───────────── G. toques duplos e ações repetidas ─────────────
  await t.step('ações repetidas', async () => {
    await s.ev(() => { const g = window.__game; g.goHome(); g.action('surfar'); const f = g.bots('variado'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; });
    await s.until((g) => g.state === 'resultado', 15000);
    const w0 = await s.ev(() => window.__game._waveCount);
    // toque duplo em "mais uma onda"
    const box = await s.ev(() => { const r = document.querySelector('#ui [data-k="outra-onda"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await s.sleep(900);
    await s.tapXY(box[0], box[1], 25); await s.sleep(70); await s.tapXY(box[0], box[1], 25); await s.sleep(900);
    const d = await s.ev(() => { const g = window.__game; return { state: g.state, wc: g._waveCount, pauses: g.debug().pauses, t: g.run.ride.state.t }; });
    t.check(d.state === 'surf' && d.wc === w0 + 1, 'toque duplo em "mais uma onda": começa uma onda só, e o segundo toque não pausa nem reinicia', { detail: JSON.stringify({ antes: w0, ...d }) });
    // ações repetidas em rajada (botões apertados juntos)
    const r = await s.ev(() => {
      const g = window.__game, out = [];
      const tryDo = (label, fn) => { try { fn(); } catch (e) { out.push(`${label}: ${e.message}`); } };
      tryDo('pause×3', () => { g.pause(); g.pause(); g.pause(); });
      tryDo('reiniciar×3', () => { g.action('reiniciar'); g.action('reiniciar'); g.action('reiniciar'); });
      tryDo('continuar fora da pausa', () => { g.action('continuar'); g.action('continuar'); });
      tryDo('pausa + sair + continuar', () => { g.pause(); g.action('sair'); g.action('continuar'); g.action('reiniciar'); });
      tryDo('outra-onda no início', () => { g.action('outra-onda'); g.action('proxima-onda'); g.action('replay-sair'); g.action('voltar'); });
      return { out, state: g.state, ui: g.debug().ui, kind: g.run && g.run.kind };
    });
    await s.sleep(500);
    const h = await health();
    t.check(r.out.length === 0, 'ações fora de hora e repetidas (pausar 3×, reiniciar 3×, continuar sem pausa, sair+continuar…) não lançam erro', { detail: r.out.join('\n') });
    t.check((h.state === 'inicio' && h.ui === 'inicio') || surfOk(h), 'depois da rajada de ações, o jogo está num estado coerente (início com menu, ou onda com HUD)', { bug: 'QA-28', detail: JSON.stringify(h) });
    if (h.state !== 'inicio') await s.ev(() => window.__game.goHome());
  });

  // cena de áudio pedida em cada estado (não é o som: é o pedido do jogo ao motor de áudio)
  await t.step('cena de áudio', async () => {
    const seq = await s.ev(() => {
      const g = window.__game, out = {};
      const scene = () => { try { const a = g.audio.raw.getState(); return a.cena || a.scene || JSON.stringify(a).slice(0, 60); } catch { return '?'; } };
      g.goHome(); out.inicio = scene();
      g.action('surfar'); out.onda = scene();
      g.pause(); out.pausa = scene();
      g.action('sair'); out.saiu = scene();
      g.action('surfar'); const f = g.bots('variado'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; out.resultado = scene();
      g.action('sair'); out.fim = scene();
      return out;
    });
    t.check(seq.inicio === seq.saiu && seq.saiu === seq.fim && seq.onda !== seq.inicio && seq.pausa !== seq.onda, 'cena de áudio: menu no início, onda na água, pausa na pausa, e volta para menu ao sair no meio da onda', { detail: JSON.stringify(seq) });
  });

  const { errors, warnings } = s.drain();
  t.check(errors.length === 0, 'quedas e recomeços: sem erro de página', { detail: errors.slice(0, 4).join('\n') });
  if (warnings.length) t.note(`avisos de console: ${warnings.slice(0, 3).join(' | ')}`);
  await s.close();
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
