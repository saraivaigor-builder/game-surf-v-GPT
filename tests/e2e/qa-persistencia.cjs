// QA 2 — progressão e persistência: perfil novo, XP/nível, pranchas, recordes, replay das melhores ondas,
// recarga da página, localStorage corrompido, cheio e indisponível, e "apagar progresso".
//   node tests/e2e/qa-persistencia.cjs [porta=5192] [--verboso]
// Chromium headless, toque e tela emulados. Não é aparelho físico. As ondas são surfadas por robôs da simulação.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-persistencia');

/** Surfa a onda atual com um robô e devolve o resumo do resultado (roda dentro da página). */
const surf = (s, bot = 'variado', opts = null) => s.ev(([bot, opts]) => {
  const g = window.__game;
  if (g.state !== 'surf') return { err: `estado ${g.state}` };
  const f = g.bots(bot, opts || undefined); g.autopilot = (st) => f(st);
  for (let i = 0; i < 240 && g.state === 'surf'; i++) g.advance(60);
  g.autopilot = null;
  const d = g._resultData;
  return { state: g.state, points: d ? d.wave.points : null, nota: d ? d.wave.nota : null, xp: d ? d.xp.gained : null, level: g.profile.level, newRecord: d ? d.wave.newRecord : null };
}, [bot, opts]);

const snapshot = (s) => s.ev(() => {
  const p = window.__game.profile;
  return JSON.parse(JSON.stringify({ settings: p.settings, xp: p.xp, level: p.level, surferId: p.surferId, boardId: p.boardId, beachId: p.beachId, conditions: p.conditions, records: p.records, best: p.bestWaves.map((e) => [e.id, e.points]), lessons: p.lessons, champ: p.champ, daily: p.daily, stats: p.stats }));
});

(async () => {
  const browser = await qa.chromium.launch();

  // ───────────── A. perfil novo ─────────────
  let s = await qa.open({ browser, coach: false });
  await t.step('perfil novo', async () => {
    const p = await snapshot(s);
    t.check(p.level === 1 && p.xp === 0, 'perfil novo: nível 1, 0 XP', { detail: JSON.stringify([p.level, p.xp]) });
    t.check(p.surferId === 'ravi' && p.boardId === 'pranchinha' && p.beachId === 'arpoador', 'perfil novo: Ravi, pranchinha, Arpoador', { detail: JSON.stringify([p.surferId, p.boardId, p.beachId]) });
    t.check(Object.keys(p.records).length === 0 && p.best.length === 0 && Object.keys(p.lessons).length === 0, 'perfil novo: sem recordes, sem melhores ondas, sem lições');
    t.check(p.settings.scheme === 'direcao' && p.settings.lefty === false && p.settings.invertY === false && p.settings.sensitivity === 1 && p.settings.difficulty === 'intermediario', 'perfil novo: ajustes de fábrica (Direção, destro, sem inverter, sensibilidade 1, intermediário)', { detail: JSON.stringify(p.settings) });
    const locked = await s.ev(() => { const g = window.__game; const out = {}; for (const id of ['pranchinha', 'fish', 'funboard', 'long', 'gun', 'aerea']) out[id] = g.profile.boardUnlocked(id); return out; });
    t.check(locked.pranchinha && locked.fish && locked.funboard && !locked.long && !locked.gun && !locked.aerea, 'perfil novo: 3 pranchas liberadas, long/gun/aérea trancadas', { detail: JSON.stringify(locked) });
    // prancha trancada não pode ser escolhida nem por toque
    await s.go('ir:quiver', (g) => g.state === 'quiver');
    const tapped = await s.tapK('prancha:gun', { timeout: 2500 });
    await s.sleep(200);
    t.check((await s.ev(() => window.__game.profile.boardId)) === 'pranchinha', 'perfil novo: tocar numa prancha trancada não a escolhe', { detail: `botão tocável: ${tapped}` });
    const text = await s.text();
    t.check(/Nível 6/.test(text) || /nível 6/.test(text), 'quiver: a prancha trancada diz em que nível libera', { detail: text.replace(/\n+/g, ' / ').slice(0, 300) });
    await s.go('voltar', (g) => g.state === 'inicio');
  });

  // ───────────── B. progresso → recarga ─────────────
  let before = null;
  await t.step('progresso e recarga', async () => {
    // ajustes, surfista, praia e condições
    await s.ev(() => {
      const g = window.__game;
      g.action('ajuste', { key: 'scheme', value: 'borda' }); g.action('ajuste', { key: 'lefty', value: true });
      g.action('ajuste', { key: 'invertY', value: true }); g.action('ajuste', { key: 'sensitivity', value: 1.4 });
      g.action('ajuste', { key: 'volMusic', value: 0.2 });
      g.action('surfista', { id: 'dandara' }); g.action('prancha', { id: 'fish' });
      g.action('praia', { id: 'itauna' });
      g.action('condicao', { key: 'size', value: 'grande' }); g.action('condicao', { key: 'wind', value: 'lateral' });
      g.action('condicao', { key: 'hour', value: 'amanhecer' });
    });
    // ondas até o nível 3 (libera o longboard): XP de onda de verdade, não injetado
    let lv = 1, waves = 0, firstXp = null, unlockedSeen = [];
    while (lv < 3 && waves < 14) {
      await s.ev(() => { const g = window.__game; if (g.state === 'resultado') g.action('outra-onda'); else g.action('surfar'); });
      const r = await surf(s, 'excelente', { seed: 11 + waves });
      if (r.err) throw new Error(r.err);
      if (firstXp === null) firstXp = r.xp;
      const un = await s.ev(() => window.__game._resultData.xp.unlocked.map((u) => `${u.kind}:${u.name}`));
      unlockedSeen.push(...un);
      lv = r.level; waves++;
    }
    t.check(lv >= 3, `progressão: robô excelente chega ao nível 3 em ${waves} ondas`, { detail: `primeira onda +${firstXp} XP` });
    t.check(unlockedSeen.some((u) => /^prancha:/.test(u)), 'progressão: a tela de resultado anuncia a prancha liberada no nível 3', { detail: unlockedSeen.join(', ') });
    const text = await s.text();
    t.check(!/undefined|NaN|null/.test(text), 'resultado com subida de nível: sem "undefined"/"NaN"', { detail: text.replace(/\n+/g, ' / ').slice(0, 200) });
    await s.ev(() => window.__game.action('sair'));
    const okLong = await s.ev(() => { const g = window.__game; g.action('prancha', { id: 'long' }); return g.profile.boardId; });
    t.check(okLong === 'long', 'progressão: no nível 3 o longboard pode ser escolhido', { detail: okLong });
    // uma lição e o desafio do dia
    await s.ev(() => window.__game.action('licao', { id: 'cavada' }));
    await surf(s, 'bottomLip'); await s.ev(() => window.__game.action('sair'));
    await s.ev(() => { const g = window.__game; g.action('ir', { to: 'desafio' }); g.action('surfar'); });
    await surf(s, 'excelente'); await s.ev(() => window.__game.action('sair'));
    before = await snapshot(s);
    t.check(before.lessons.cavada > 0, 'progressão: lição "cavada" registrada', { detail: JSON.stringify(before.lessons) });
    t.check(before.records.itauna && before.records.itauna.arcade > 0 && before.best.length > 0, 'progressão: recorde de Itaúna e melhores ondas registrados', { detail: JSON.stringify([before.records.itauna, before.best.length]) });

    await s.reload();
    const after = await snapshot(s);
    for (const k of Object.keys(before)) {
      t.check(JSON.stringify(after[k]) === JSON.stringify(before[k]), `recarga preserva "${k}"`, { detail: `antes ${JSON.stringify(before[k]).slice(0, 160)}\n        depois ${JSON.stringify(after[k]).slice(0, 160)}` });
    }
    const home = await s.text();
    t.check(/ITAÚNA/i.test(home) && /Grande/.test(home) && /Lateral/i.test(home) && /Amanhecer/i.test(home), 'recarga: o início mostra a praia e as condições salvas', { detail: home.replace(/\n+/g, ' / ').slice(0, 200) });
    const applied = await s.ev(() => { const st = window.__game.input.settings || {}; return { scheme: st.scheme, lefty: st.leftHanded, invertY: st.invertY, sens: st.sensitivity }; });
    t.check(applied.scheme === 'borda' && applied.lefty === true && applied.invertY === true && applied.sens === 1.4, 'recarga: os ajustes salvos chegam ao controle (esquema, canhoto, inverter Y)', { detail: JSON.stringify(applied) });
  });

  // replay das melhores ondas depois da recarga: abre por toque, roda até o fim e reproduz a mesma pontuação
  await t.step('replay das melhores ondas', async () => {
    await s.go('ir:recordes', (g) => g.state === 'recordes');
    const text = await s.text();
    t.check(!/undefined|NaN|null/.test(text), 'recordes: sem "undefined"/"NaN"', { detail: text.replace(/\n+/g, ' / ').slice(0, 300) });
    const ids = (await s.keys()).filter((k) => k.startsWith('replay:'));
    t.check(ids.length > 0, 'recordes: lista as melhores ondas com botão de replay', { detail: (await s.keys()).join(', ') });
    t.check(new Set(ids).size === ids.length, 'recordes: cada melhor onda tem identificador próprio', { bug: 'QA-15', detail: ids.join(', ') });
    const xp0 = await s.ev(() => [window.__game.profile.xp, window.__game.profile.level, window.__game.profile.stats.waves]);
    await s.go(ids[0], (g) => g.state === 'replay');
    const rep = await s.ev(() => {
      const g = window.__game, id = g.run.meta && g.run.meta.beachId;
      const want = g.profile.bestWaves[0].points;
      g.loop.simulating = true;
      for (let i = 0; i < 400 && !g.run.ride.done; i++) g.advance(60);
      const sc = g.run.ride.score || {};
      return { beach: id, want, got: Math.round(sc.points || 0), done: g.run.ride.done, state: g.state };
    });
    t.check(rep.done && rep.got === rep.want, 'replay: reproduz a onda gravada com a mesma pontuação', { bug: 'QA-16', detail: JSON.stringify(rep) });
    await s.sleep(300);
    const keys = await s.keys();
    t.check(keys.includes('replay-sair'), 'replay: controles visíveis (sair, câmera, velocidade)', { detail: keys.join(', ') });
    await s.go('replay-sair', (g) => g.state === 'recordes');
    const xp1 = await s.ev(() => [window.__game.profile.xp, window.__game.profile.level, window.__game.profile.stats.waves]);
    t.check(JSON.stringify(xp0) === JSON.stringify(xp1), 'replay: assistir não rende XP nem conta onda', { detail: `${xp0} → ${xp1}` });
    await s.go('voltar', (g) => g.state === 'inicio');
    const { errors } = s.drain();
    t.check(errors.length === 0, 'progresso/recarga/replay: sem erro de página', { detail: errors.slice(0, 3).join('\n') });
  });

  // recarregar no meio da onda: nada de XP pela metade, perfil igual
  await t.step('recarga no meio da onda', async () => {
    const p0 = await snapshot(s);
    await s.ev(() => { const g = window.__game; g.action('surfar'); const f = g.bots('excelente'); g.autopilot = (st) => f(st); g.advance(120 * 12); });
    await s.reload();
    const p1 = await snapshot(s);
    t.check(p1.xp === p0.xp && p1.level === p0.level && p1.stats.waves === p0.stats.waves, 'recarga no meio da onda: XP, nível e contagem de ondas não mudam', { detail: JSON.stringify([[p0.xp, p0.level, p0.stats.waves], [p1.xp, p1.level, p1.stats.waves]]) });
  });

  // apagar progresso por toque
  await t.step('apagar progresso', async () => {
    await s.go('ir:ajustes', (g) => g.state === 'ajustes');
    const k = (await s.keys());
    t.check(k.includes('apagar'), 'ajustes: botão de apagar progresso existe', { detail: k.join(', ') });
    await s.tapK('apagar'); await s.sleep(300);
    const k2 = await s.keys();
    t.check(k2.includes('apagar:sim') && k2.includes('apagar:nao'), 'apagar progresso pede confirmação', { detail: k2.join(', ') });
    await s.tapK('apagar:nao'); await s.sleep(300);
    t.check((await s.ev(() => window.__game.profile.level)) >= 3, 'apagar progresso: "não" mantém o perfil');
    await s.tapK('apagar'); await s.sleep(300);
    await s.go('apagar:sim', (g) => g.state === 'inicio');
    const p = await snapshot(s);
    t.check(p.level === 1 && p.xp === 0 && p.best.length === 0 && Object.keys(p.records).length === 0 && p.boardId === 'pranchinha', 'apagar progresso: perfil volta ao zero', { detail: JSON.stringify([p.level, p.xp, p.best.length, p.boardId]) });
    t.check(p.settings.scheme === 'direcao' && p.settings.lefty === false, 'apagar progresso: ajustes voltam ao padrão (e o controle também)', { detail: JSON.stringify(p.settings) });
    await s.reload();
    const p2 = await snapshot(s);
    t.check(p2.level === 1 && p2.xp === 0 && p2.best.length === 0, 'apagar progresso: continua zerado depois de recarregar');
  });
  await s.close();

  // ───────────── C. localStorage corrompido ─────────────
  // Cada caso: abre a página com o valor dado, entra por toque, surfa uma onda, abre as telas que leem o perfil.
  const CASES = [
    ['JSON inválido', '{{{ isto não é json', null],
    ['texto JSON ("abc")', '"abc"', 'QA-10'],
    ['lista vazia ([])', '[]', 'QA-10'],
    ['número (123)', '123', 'QA-10'],
    ['null', 'null', null],
    ['daily sem campos ({"daily":{}})', { daily: {} }, 'QA-02'],
    ['champ sem campos ({"champ":{}})', { champ: {} }, 'QA-02'],
    ['bestWaves com nulo', { bestWaves: [null] }, 'QA-02'],
    ['stats sem campos ({"stats":{}})', { stats: {} }, 'QA-02'],
    ['seen numérico ({"seen":5})', { seen: 5 }, 'QA-02'],
    ['settings texto', { settings: 'x' }, 'QA-02'],
    ['records/lessons/conditions de tipo errado', { records: [], lessons: 7, conditions: 'x' }, 'QA-02'],
    ['xp/level absurdos', { xp: 'muito', level: -3 }, 'QA-02'],
    ['xp/level enormes', { xp: 1e308, level: 999 }, 'QA-02'],
    ['ids inexistentes', { beachId: 'nao-existe', boardId: 'x', surferId: 'y', settings: { difficulty: 'deus', scheme: 'telepatia', quality: 'ultra', sensitivity: 'alta' } }, 'QA-02'],
    ['condições inválidas', { beachId: 'boldro', conditions: { boldro: { size: 'gigante', wind: 'furacao', tide: 'cheia', hour: 'noite', side: 'cima' } } }, 'QA-02'],
    ['recorde com replay quebrado', { bestWaves: [{ id: 'x', beachId: 'arpoador', points: 5000, nota: 5, date: '2026-01-01', tricks: [], replay: { meta: null, log: 'x' } }], records: { arpoador: { arcade: 5000, nota: 5, tube: 0, speed: 30, date: '2026-01-01' } } }, 'QA-02'],
  ];
  for (const [name, value, bug] of CASES) {
    let c = null;
    const fail = [];
    try {
      c = await qa.open({ browser, storage: value, coach: false, at: 'abertura' });
      const opened = await c.tapK('abrir');
      try { await c.until((g) => g.state === 'inicio' && g.debug().ui === 'inicio', 12000); } catch { const d = await c.dbg(); fail.push(`preso na tela de abertura: o toque em "abrir" ${opened ? 'foi dado' : 'não foi possível'} e a tela não muda (estado ${d.state}, tela ${d.ui})`); }
      if (!fail.length) {
        const r = await c.ev(() => {
          const g = window.__game, out = [];
          const tryDo = (label, fn) => { try { fn(); } catch (e) { out.push(`${label}: ${e.message}`); } };
          tryDo('surfar', () => g.action('surfar'));
          if (g.state !== 'surf') out.push(`surfar não entra na água (estado ${g.state})`);
          tryDo('onda', () => { const f = g.bots('variado'); g.autopilot = (st) => f(st); for (let i = 0; i < 240 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; });
          if (g.state !== 'resultado') out.push(`a onda não chega ao resultado (estado ${g.state})`);
          tryDo('sair', () => g.action('sair'));
          for (const to of ['recordes', 'desafio', 'campeonato', 'treino', 'quiver', 'praias', 'ajustes']) {
            tryDo(`ir ${to}`, () => g.action('ir', { to }));
            if (g.state !== to && !(to === 'bateria')) out.push(`tela ${to} não abre (estado ${g.state})`);
            tryDo(`voltar de ${to}`, () => g.action('voltar'));
          }
          let stored = null; try { stored = JSON.parse(localStorage.getItem('mare-alta:v3')); } catch { stored = '__invalido__'; }
          const saved = stored && typeof stored === 'object' && !Array.isArray(stored) && typeof stored.xp === 'number';
          return { out, saved, xp: g.profile.xp, level: g.profile.level, storedType: Array.isArray(stored) ? 'lista' : typeof stored };
        });
        fail.push(...r.out);
        await c.sleep(250);
        const text = await c.text();
        if (/undefined|NaN|\bnull\b/.test(text)) fail.push(`texto com undefined/NaN: ${(text.match(/.{0,30}(undefined|NaN|null).{0,30}/) || [''])[0].replace(/\n/g, ' ')}`);
        if (!r.saved) fail.push(`o progresso desta sessão NÃO é gravado (localStorage ficou como ${r.storedType}; XP em memória ${r.xp})`);
      }
      const { errors } = c.drain();
      if (errors.length) fail.push(...errors.slice(0, 2));
    } catch (e) { fail.push(`exceção do teste: ${String(e.message).split('\n')[0]}`); }
    const ok = t.check(fail.length === 0, `localStorage corrompido — ${name}: o jogo abre, surfa, abre as telas e volta a gravar`, { bug, detail: fail.slice(0, 5).join('\n') });
    if (!ok && c && /preso na tela de abertura/.test(fail[0] || '') && name.startsWith('daily')) await c.shot('02-perfil-corrompido-preso-na-abertura');
    if (c) await c.close();
  }

  // ───────────── D. localStorage cheio / indisponível ─────────────
  const BROKEN = [
    ['cheio (setItem lança QuotaExceededError)', `Storage.prototype.setItem = function () { throw new DOMException('cota', 'QuotaExceededError'); };`],
    ['indisponível (acesso lança SecurityError, como em modo privado/navegador interno)', `Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('negado', 'SecurityError'); } });`],
    ['ausente (localStorage undefined)', `Object.defineProperty(window, 'localStorage', { configurable: true, get() { return undefined; } });`],
  ];
  for (const [name, script] of BROKEN) {
    let c = null; const fail = [];
    try {
      c = await qa.open({ browser, initScript: script, coach: false });
      const r = await c.ev(() => {
        const g = window.__game, out = [];
        try { g.action('surfar'); const f = g.bots('variado'); g.autopilot = (st) => f(st); for (let i = 0; i < 240 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; } catch (e) { out.push(e.message); }
        if (g.state !== 'resultado') out.push(`estado ${g.state}`);
        try { g.action('ajuste', { key: 'lefty', value: true }); g.action('sair'); g.action('ir', { to: 'recordes' }); } catch (e) { out.push(e.message); }
        return { out, xp: g.profile.xp };
      });
      fail.push(...r.out);
      if (!(r.xp > 0)) fail.push('XP em memória não subiu');
      const { errors } = c.drain(); fail.push(...errors.slice(0, 2));
      const text = await c.text();
      t.check(true, `storage ${name}: lido`, {});
      if (!/não (foi|está|estão|será|serão)|sem salvar|não salv/i.test(text)) t.note(`storage ${name}: o jogo roda só em memória e NÃO avisa o jogador de que o progresso não será salvo`);
    } catch (e) { fail.push(`exceção do teste: ${String(e.message).split('\n')[0]}`); }
    t.check(fail.length === 0, `localStorage ${name}: o jogo roda inteiro em memória, sem erro`, { bug: 'QA-03', detail: fail.slice(0, 4).join('\n') });
    if (c) await c.close();
  }

  // perfil gigante: 6 melhores ondas com replay cabem e o limite é respeitado
  await t.step('limite de melhores ondas', async () => {
    const c = await qa.open({ browser, coach: false });
    const r = await c.ev((ids) => {
      const g = window.__game;
      const f = g.bots('excelente'); g.autopilot = (st) => f(st);
      for (const id of ids) { g.action('praia', { id }); for (let w = 0; w < 3; w++) { if (g.state === 'resultado') g.action('outra-onda'); else g.action('surfar'); for (let i = 0; i < 240 && g.state === 'surf'; i++) g.advance(60); } g.action('sair'); }
      g.autopilot = null;
      const per = {}; for (const e of g.profile.bestWaves) per[e.beachId] = (per[e.beachId] || 0) + 1;
      return { n: g.profile.bestWaves.length, per, bytes: (localStorage.getItem('mare-alta:v3') || '').length, ids: g.profile.bestWaves.map((e) => e.id) };
    }, ['arpoador', 'maresias', 'cacimba', 'itauna']);
    t.check(r.n <= 6 && Object.values(r.per).every((n) => n <= 2), 'melhores ondas: no máximo 6 no total e 2 por praia', { detail: JSON.stringify(r) });
    t.check(r.bytes < 200000, `perfil com 12 ondas surfadas ocupa ${r.bytes} bytes no localStorage (limite típico: 5 MB)`);
    await c.close();
  });

  await browser.close();
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
