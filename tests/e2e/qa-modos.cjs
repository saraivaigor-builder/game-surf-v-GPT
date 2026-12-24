// QA 1 — partidas completas em todos os modos, do menu ao resultado e de volta, por TOQUE REAL nos botões
// (CDP Input.dispatchTouchEvent → clique do navegador → interface → app). A onda em si é surfada por um robô
// da simulação (game.autopilot) e adiantada por game.advance(): o que este teste mede é fluxo, estado e texto.
//   node tests/e2e/qa-modos.cjs [porta=5192] [--verboso]
// Chromium headless, toque e tela emulados. Não é aparelho físico.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-modos');

const BAD_TEXT = /\bundefined\b|\bNaN\b|\bnull\b|\[object|Infinity/;

async function surfWave(s, bot = 'variado', opts) {
  await s.bot(bot, opts);
  const st = await s.finishWave();
  await s.bot(null);
  return st;
}

async function checkScreen(s, where) {
  const text = await s.text();
  t.check(!BAD_TEXT.test(text), `${where}: sem "undefined"/"NaN"/"null" na tela`, { bug: 'QA-TXT', detail: (text.match(new RegExp(`.{0,40}(${BAD_TEXT.source}).{0,40}`)) || [''])[0] });
  const { errors } = s.drain();
  t.check(errors.length === 0, `${where}: sem erro de página/console`, { detail: errors.slice(0, 3).join('\n') });
  return text;
}

(async () => {
  const s = await qa.open({ coach: false });

  // ───────────── A. surfe livre ─────────────
  await t.step('surfe livre', async () => {
    await s.go('surfar', (g) => g.state === 'surf');
    t.check((await s.dbg()).mode === 'livre', 'livre: SURFAR do início entra na água em sessão livre');
    t.check((await s.ev(() => document.querySelector('.hud__pausa') && document.querySelector('.hud__pausa').getClientRects().length > 0)), 'livre: HUD com botão de pausa visível');
    t.check(await surfWave(s) === 'resultado', 'livre: a onda termina na tela de resultado');
    const r = await s.result();
    t.check(r && r.wave.points > 0 && r.xp.gained > 0, 'livre: robô "variado" pontua e ganha XP', { detail: JSON.stringify(r && { p: r.wave.points, xp: r.xp }) });
    const text = await checkScreen(s, 'resultado (livre)');
    t.check(/Pontos da onda/i.test(text) && /Mais uma onda/i.test(text), 'livre: resultado mostra pontos e o botão MAIS UMA ONDA');
    await s.go('replay', (g) => g.state === 'replay');
    await s.sleep(300);
    await checkScreen(s, 'replay');
    await s.go('replay-sair', (g) => g.state === 'resultado');
    await s.go('outra-onda', (g) => g.state === 'surf');
    t.check(await surfWave(s, 'bottomLip') === 'resultado', 'livre: segunda onda termina no resultado');
    const r2 = await s.result();
    t.check(r2.session.waves === 2, 'livre: a sessão conta 2 ondas', { detail: JSON.stringify(r2.session) });
    await s.go('trocar-praia', (g) => g.state === 'praias');
    await checkScreen(s, 'praias');
    // troca de pico por toque: aba da região e cartão da praia
    await s.tapK('regiao:sp'); await s.sleep(250);
    await s.go('praia:maresias', (g) => g.profile.beachId === 'maresias');
    await s.go('surfar', (g) => g.state === 'surf');
    const w = await s.wave();
    t.check(w.beach === 'maresias', 'livre: a onda nova é na praia escolhida por toque', { detail: w.beach });
    await surfWave(s, 'pump');
    await s.go('sair', (g) => g.state === 'inicio');
    const d = await s.dbg();
    t.check(d.run && d.run.kind === 'showcase' && d.ui === 'inicio', 'livre: SAIR volta ao início com a vitrine atrás', { detail: JSON.stringify(d) });
    await checkScreen(s, 'início');
  });

  // ───────────── B. bateria rápida ─────────────
  await t.step('bateria', async () => {
    await s.go('ir:bateria', (g) => g.state === 'praias');
    await s.go('surfar', (g) => g.state === 'bateria');
    let text = await checkScreen(s, 'bateria (antes da 1ª onda)');
    t.check(/Restam 5 ondas de 5/i.test(text), 'bateria: abre com 5 ondas', { detail: text.replace(/\n+/g, ' / ').slice(0, 200) });
    const notas = [];
    for (let i = 0; i < 5; i++) {
      await s.go(i === 0 ? 'proxima-onda' : 'outra-onda', (g) => g.state === 'surf');
      const d = await s.dbg();
      t.check(d.mode === 'bateria', `bateria: onda ${i + 1} em modo bateria`);
      // 1ª e 2ª ondas sem tocar em nada (nota perto de zero) para provocar o caso "precisa de mais de 10"
      await surfWave(s, i < 2 ? 'idle' : 'variado');
      const r = await s.result();
      notas.push(r.wave.nota);
      text = await checkScreen(s, `resultado (bateria, onda ${i + 1})`);
      const heat = r.heat;
      t.check(heat && heat.me.waves.length === i + 1, `bateria: onda ${i + 1} registrada no placar`, { detail: JSON.stringify(heat && heat.me) });
      const line = (text.match(/[^\n]*(Precisa de|Você está na frente)[^\n]*/) || [''])[0];
      if (!heat.finished) {
        const behind = heat.placing > 1;
        // atrás no placar, o texto não pode dizer "Você está na frente"
        t.check(!(behind && /Você está na frente/.test(line)), `bateria: onda ${i + 1} — texto do placar coerente com a colocação (${heat.placing}º)`, { bug: 'QA-11', detail: `colocação ${heat.placing}º, need=${heat.need}, texto: "${line}"` });
      } else {
        t.check(!/Faltam 0 ondas/.test(line) && !(heat.advanced === false && /Você está na frente/.test(line)), 'bateria: resultado da última onda não diz "Você está na frente. Faltam 0 ondas."', { bug: 'QA-12', detail: `avançou=${heat.advanced}, colocação ${heat.placing}º, texto: "${line}"` });
      }
    }
    await s.go('outra-onda', (g) => g.state === 'bateria');
    text = await checkScreen(s, 'fim da bateria');
    t.check(/Fim da bateria/i.test(text), 'bateria: tela de fim de bateria', { detail: text.replace(/\n+/g, ' / ').slice(0, 160) });
    await s.go('sair', (g) => g.state === 'inicio');
    t.note(`bateria: notas do jogador ${notas.join(' / ')}`);
  });

  // bateria perdida de ponta a ponta (jogador parado): em nenhum momento o texto pode dizer que ele está na frente
  await t.step('bateria perdida', async () => {
    const rows = await s.ev(() => {
      const g = window.__game, out = [];
      g.goHome(); g.action('ir', { to: 'bateria' }); g.action('surfar'); g.action('proxima-onda');
      const idle = g.bots('idle'); g.autopilot = (st) => idle(st);
      for (let w = 0; w < 5 && g.state === 'surf'; w++) {
        for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60);
        g.manualFrame(1 / 60);
        const v = g._resultData.heat;
        const txt = [...document.querySelectorAll('#ui *')].filter((e) => !e.children.length && /^Na frente$|Você está na frente|Precisa de \d/.test(e.textContent.trim())).map((e) => e.textContent.trim()).join(' ');
        out.push({ onda: w + 1, pos: v.placing, eu: v.me.total, rival: Math.max(...v.rivals.map((x) => x.total)), fim: v.finished, avancou: v.advanced, txt });
        g.action('outra-onda');
      }
      g.autopilot = null; g.goHome();
      return out;
    });
    const wrong = rows.filter((r) => r.pos > 1 && r.rival > r.eu && /Você está na frente/.test(r.txt));
    t.check(wrong.length === 0, 'bateria: quem está atrás no placar nunca lê "Você está na frente"', { bug: 'QA-11', detail: wrong.map((r) => `onda ${r.onda}: ${r.pos}º, soma ${r.eu} × rival ${r.rival}${r.fim ? ', bateria encerrada e perdida' : ''} → "${r.txt}"`).join('\n') });
  });

  // ───────────── C. campeonato ─────────────
  await t.step('campeonato', async () => {
    await s.go('ir:campeonato', (g) => g.state === 'campeonato');
    let text = await checkScreen(s, 'campeonato');
    t.check(/Etapa 1 de 6/i.test(text) && /Primeira fase/i.test(text), 'campeonato: perfil novo começa na etapa 1, primeira fase', { detail: text.replace(/\n+/g, ' / ').slice(0, 200) });
    await s.go('disputar', (g) => g.state === 'bateria');
    await checkScreen(s, 'bateria do campeonato');
    for (let i = 0; i < 5; i++) {
      await s.go(i === 0 ? 'proxima-onda' : 'outra-onda', (g) => g.state === 'surf');
      t.check((await s.dbg()).mode === 'campeonato', `campeonato: onda ${i + 1} em modo campeonato`);
      await surfWave(s, 'excelente');
      await checkScreen(s, `resultado (campeonato, onda ${i + 1})`);
    }
    const r = await s.result();
    t.check(r.heat && r.heat.finished, 'campeonato: bateria encerrada depois de 5 ondas', { detail: JSON.stringify(r.heat && { fin: r.heat.finished, adv: r.heat.advanced, pos: r.heat.placing }) });
    await s.go('outra-onda', (g) => g.state === 'bateria');
    await checkScreen(s, 'fim da bateria (campeonato)');
    await s.go('sair', (g) => g.state === 'inicio');
    const champ = await s.ev(() => JSON.parse(JSON.stringify(window.__game.profile.champ)));
    t.check(r.heat.advanced ? champ.round === 1 && champ.stage === 0 : champ.stage === 1 && champ.round === 0, 'campeonato: o resultado da bateria avança a fase (ou fecha a etapa)', { detail: JSON.stringify(champ) });

    // Resto da temporada pelo app (sem toque, para caber no tempo): robô parado perde cada etapa na primeira fase.
    const end = await s.ev(() => {
      const g = window.__game, p = g.profile; let heats = 0;
      const idle = g.bots('idle'); g.autopilot = (st) => idle(st);
      while (!p.champ.done && heats < 40) {
        g.action('ir', { to: 'campeonato' }); g.action('disputar'); heats++;
        for (let w = 0; w < 5; w++) {
          g.action(w === 0 ? 'proxima-onda' : 'outra-onda');
          for (let i = 0; i < 200 && g.state === 'surf'; i++) g.advance(60);
        }
        g.action('outra-onda'); g.action('sair');
      }
      g.autopilot = null;
      g.action('ir', { to: 'campeonato' });
      return { heats, champ: JSON.parse(JSON.stringify(p.champ)), state: g.state };
    });
    t.check(end.champ.done && end.champ.results.length === 6, 'campeonato: as 6 etapas fecham a temporada', { detail: JSON.stringify(end.champ) });
    await s.sleep(400);
    text = await checkScreen(s, 'campeonato (temporada encerrada)');
    t.check(/Temporada encerrada/i.test(text), 'campeonato: tela mostra a temporada encerrada', { detail: text.replace(/\n+/g, ' / ').slice(0, 200) });
    const keys = await s.keys();
    t.check(keys.includes('disputar') || keys.some((k) => /temporada|nova/i.test(k)), 'campeonato: depois da temporada 1 existe botão para começar a temporada 2', { bug: 'QA-01', detail: `botões visíveis: ${keys.join(', ')}` });
    if (!keys.includes('disputar')) await s.shot('01-campeonato-sem-nova-temporada');
    await s.go('voltar', (g) => g.state === 'inicio');
  });

  // ───────────── D. desafio do dia ─────────────
  await t.step('desafio', async () => {
    await s.go('ir:desafio', (g) => g.state === 'desafio');
    const text = await checkScreen(s, 'desafio');
    t.check(/Meta/i.test(text) && /Surfar/i.test(text), 'desafio: tela mostra a meta e o botão SURFAR', { detail: text.replace(/\n+/g, ' / ').slice(0, 220) });
    await s.go('surfar', (g) => g.state === 'surf');
    const d = await s.dbg();
    t.check(d.mode === 'desafio', 'desafio: entra na água em modo desafio');
    const ch = await s.ev(() => { const c = window.__game.ctx.daily; return { beach: c.beachId, seed: c.seed, goal: c.goal }; });
    const w = await s.wave();
    t.check(w.beach === ch.beach && w.seed === ch.seed, 'desafio: a onda é a do dia (praia e semente fixas)', { detail: JSON.stringify({ w: [w.beach, w.seed], ch }) });
    await surfWave(s, 'excelente');
    const r = await s.result();
    t.check(r.daily && r.daily.goal && typeof r.daily.best === 'number', 'desafio: resultado traz a meta e a melhor marca', { detail: JSON.stringify(r.daily && { best: r.daily.best, done: r.daily.done, goal: r.daily.goal }) });
    await checkScreen(s, 'resultado (desafio)');
    await s.go('sair', (g) => g.state === 'inicio');
  });

  // ───────────── E. treino: as oito lições ─────────────
  // Para cada lição: entra por toque, lê a dica, surfa com o robô da técnica pedida e confere se conclui.
  // Depois, pelo app: um jogador que NÃO toca na tela não pode concluir lição nenhuma.
  const LESSONS = [
    ['linha', 'pump', null], ['velocidade', 'pump', null], ['cavada', 'bottomLip', null], ['cutback', 'cutback', null],
    ['floater', 'floater', null], ['tubo', 'tube', null], ['aereo', 'aerial', null], ['combo', 'excelente', null],
  ];
  const timeline = async (id, bot, opts) => s.ev(([id, bot, opts]) => {
    const g = window.__game;
    if (id) g.action('licao', { id });
    if (g.state !== 'surf') return { err: g.state };
    const f = g.bots(bot, opts || undefined);
    g.autopilot = (st) => f(st);
    const steps = []; let last = -1;
    for (let i = 0; i < 12000 && g.state === 'surf'; i++) {
      g.advance(1);
      const l = g.run && g.run.lesson;
      if (l && l.step !== last) { for (let k = last + 1; k <= l.step; k++) steps.push({ step: k, t: +g.run.ride.state.t.toFixed(2) }); last = l.step; }
    }
    g.autopilot = null;
    const d = g._resultData;
    return { state: g.state, steps, total: d && d.lesson ? undefined : null, stars: d && d.lesson ? d.lesson.stars : null, done: !!(d && d.lesson && d.lesson.done), xp: d ? d.xp.gained : null, dur: d ? d.wave.duration : null, points: d ? d.wave.points : null };
  }, [id, bot, opts]);

  for (const [id, bot, opts] of LESSONS) {
    await t.step(`treino/${id}`, async () => {
      await s.go('ir:treino', (g) => g.state === 'treino');
      await s.go(`licao:${id}`, (g) => g.state === 'surf');
      const d = await s.dbg();
      t.check(d.mode === 'treino', `treino/${id}: entra na água em modo treino`);
      const tip = await s.ev(() => { const el = document.querySelector('.dica'); return el && !el.hidden ? el.innerText.replace(/\n+/g, ' | ') : null; });
      t.check(!!tip && !BAD_TEXT.test(tip), `treino/${id}: a dica aparece na tela ao entrar`, { detail: String(tip) });
      const r = await timeline(null, bot, opts);
      t.check(r.state === 'resultado', `treino/${id}: a onda termina no resultado`, { detail: JSON.stringify(r) });
      t.check(r.done, `treino/${id}: o robô da técnica ("${bot}") conclui a lição`, { bug: id === 'floater' ? 'QA-06' : null, detail: `estrelas ${r.stars}, passos ${JSON.stringify(r.steps)}, onda de ${r.dur} s` });
      // cada dica precisa ficar na tela um instante antes de ser dada como cumprida: dica que nunca aparece não ensina
      const skipped = [];
      for (let i = 1; i < r.steps.length; i++) if (r.steps[i].t - r.steps[i - 1].t < 0.05 && r.steps[i - 1].step > 0) skipped.push(r.steps[i - 1].step);
      if (id === 'velocidade') t.check(skipped.length === 0, 'treino/velocidade: as dicas 2 ("Agora desça") e 3 ("Repita no ritmo") chegam a aparecer', { bug: 'QA-05', detail: `passos cumpridos no mesmo instante: ${JSON.stringify(r.steps)}` });
      const text = await checkScreen(s, `resultado (treino/${id})`);
      t.check(/Lição (cumprida|ainda não cumprida)/i.test(text), `treino/${id}: resultado diz se a lição foi cumprida`);
      await s.go('sair', (g) => g.state === 'inicio');
    });
  }

  // Jogador parado (nunca toca) em cada lição, num perfil limpo de lições.
  await t.step('treino/parado', async () => {
    await s.ev(() => { window.__game.profile.lessons = {}; });
    for (const [id] of LESSONS) {
      const r = await timeline(id, 'idle');
      t.check(!r.done, `treino/${id}: quem não toca na tela não conclui a lição`, { bug: 'QA-04', detail: `sem nenhum toque: ${r.stars} estrela(s), +${r.xp} XP, passos ${JSON.stringify(r.steps)}` });
      await s.ev(() => window.__game.action('sair'));
    }
  });

  // As dicas das lições falam em "arrastar o polegar"; no esquema "Um toque" não se arrasta nada na onda.
  await t.step('treino/esquema', async () => {
    const tips = await s.ev(() => {
      const g = window.__game; const out = {};
      g.action('ajuste', { key: 'scheme', value: 'umtoque' });
      for (const id of ['linha', 'cavada', 'cutback']) {
        g.action('licao', { id });
        const texts = [g.ctx.lessonDef.goalText, ...g.ctx.lessonDef.steps.map((x) => x.text)];
        out[id] = texts.filter((x) => /[Aa]rrast/.test(x));
        g.action('sair');
      }
      g.action('ajuste', { key: 'scheme', value: 'direcao' });
      return out;
    });
    const n = Object.values(tips).reduce((a, x) => a + x.length, 0);
    t.check(n === 0, 'treino: com o esquema "Um toque", as dicas não mandam arrastar o polegar', { bug: 'QA-07', detail: JSON.stringify(tips) });
  });

  await checkScreen(s, 'fim');
  t.check(s.requests.length === 0, 'nenhuma requisição para fora do próprio site', { detail: s.requests.slice(0, 3).join('\n') });
  await s.close();
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
