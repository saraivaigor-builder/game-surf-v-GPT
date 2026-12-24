// QA 9 — textos: recolhe o texto de todas as telas, sobreposições, dicas, HUD e avisos em vários estados do
// perfil (novo, com progresso, bateria com 1 onda restante, temporada encerrada, desafio cumprido…) e procura:
// "undefined"/"NaN"/"null", chave crua (id interno aparecendo na tela), inglês, número fora do padrão pt-BR
// (1.234 e 7,5), plural errado ("1 ondas"), data ISO, palavra sem acento.
//   node tests/e2e/qa-textos.cjs [porta=5192] [--verboso] [--despejo]   (--despejo imprime todo o texto recolhido)
// Chromium headless; não é aparelho físico. A leitura é automática: tom, clareza e erro de digitação fora da
// lista de palavras NÃO são julgados aqui.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-textos');

const GRAB = `window.__qaGrab = (label) => {
  const ui = document.getElementById('ui'), parts = [];
  const shown = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) { if (p.hidden || p.hasAttribute('inert')) return false; const cs = getComputedStyle(p); if (cs.display === 'none' || cs.visibility === 'hidden') return false; } return true; };
  const w = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const v = n.nodeValue.replace(/\\s+/g, ' ').trim(); if (v && shown(n.parentElement)) parts.push(v); }
  for (const e of ui.querySelectorAll('[aria-label], [title], [alt]')) if (shown(e)) for (const a of ['aria-label', 'title', 'alt']) if (e.getAttribute(a)) parts.push(e.getAttribute(a));
  const T = (window.__qaTexts = window.__qaTexts || {});
  const set = (T[label] = T[label] || []);
  for (const p of parts) if (!set.includes(p)) set.push(p);
};`;

// Palavras de inglês comuns em interface. Ficam de fora as que também são português (no, final, total, normal,
// time, auto) e o vocabulário de surfe que o brasileiro usa em inglês (ver ALLOW).
const EN = ['the', 'and', 'you', 'your', 'play', 'start', 'settings', 'score', 'scores', 'best', 'wave', 'waves', 'level', 'loading', 'error', 'back', 'next', 'retry', 'pause', 'paused', 'resume', 'quit', 'exit', 'restart', 'points', 'daily', 'challenge', 'training', 'heat', 'board', 'boards', 'beach', 'beaches', 'wind', 'tide', 'record', 'records', 'new', 'game', 'over', 'skip', 'done', 'ready', 'tap', 'hold', 'swipe', 'left', 'right', 'up', 'down', 'speed', 'good', 'great', 'perfect', 'clean', 'nice', 'ride', 'rider', 'surfer', 'unlock', 'unlocked', 'locked', 'yes', 'cancel', 'continue', 'save', 'delete', 'reset', 'music', 'sound', 'volume', 'quality', 'low', 'high', 'medium', 'on', 'off', 'small', 'big', 'large', 'easy', 'hard', 'free', 'mode', 'select', 'choose', 'championship', 'stage', 'round', 'rank', 'position', 'air', 'tube', 'barrel', 'wipeout', 'landing', 'takeoff', 'foam', 'of', 'in', 'to', 'with', 'is', 'are', 'not', 'press', 'key', 'keys', 'mouse', 'touch', 'finger', 'fingers', 'drag', 'release', 'tutorial', 'hint', 'tip', 'by', 'from', 'at', 'this', 'that', 'all', 'none', 'close', 'open', 'menu', 'home', 'more', 'less', 'show', 'hide', 'true', 'false', 'day', 'days', 'streak', 'goal', 'target', 'lesson', 'star', 'stars', 'left-handed', 'invert', 'sensitivity', 'scheme', 'edge', 'direction'];
// Aceitos: nomes de manobra e termos de surfe correntes no Brasil ("beach break"), nomes de etapa ("Maresias Open"),
// e "menu", que é português.
const ALLOW = new Set(['beach', 'air', 'open', 'menu', 'off', 'the', 'lip', 'grab', 'reverse', 'snap', 'cutback', 'floater', 'roundhouse', 'replay', 'combo', 'drop', 'pro', 'tube', 'on', 'point', 'break', 'backside', 'frontside', 'layback', 'tail', 'slide', 'backflip', 'rodeo', 'full', 'rotation', 'alley', 'oop']);
const NO_ACCENT = ['nao', 'voce', 'voces', 'tambem', 'pontuacao', 'direcao', 'licao', 'licoes', 'proxima', 'proximo', 'maximo', 'maxima', 'minimo', 'nivel', 'niveis', 'facil', 'dificil', 'aereo', 'aerea', 'aereos', 'numero', 'unico', 'tecnica', 'espaco', 'comeco', 'cabeca', 'atras', 'mare', 'manha', 'ate', 'sao', 'entao', 'secao', 'secoes', 'posicao', 'classificacao', 'opcoes', 'opcao', 'acao', 'medio', 'crepusculo', 'intermediario', 'avancado', 'labio', 'historico', 'automatico', 'musica', 'video', 'camera', 'sequencia', 'agua', 'ultima', 'ultimo', 'pratica', 'rapido', 'rapida', 'equilibrio', 'por do sol', 'ja', 'so', 'esta na', 'sera', 'mao', 'botao', 'area'];
const RAW_KEYS = /\b(umtoque|por-do-sol|sem-vento|praia-grande|[a-z]{2,}:[a-z][a-z-]*|[a-z]{2,}_[a-z]{2,}|[a-z]{3,}[A-Z][a-z]{2,})\b/;

(async () => {
  const s = await qa.open({ coach: false, at: 'abertura', initScript: GRAB });
  const grab = (label) => s.ev((label) => window.__qaGrab(label), label);
  const act = (name, payload) => s.ev(([name, payload]) => window.__game.action(name, payload || undefined), [name, payload || null]);
  /** Surfa a onda atual com um robô, amostrando o HUD; pega o resultado. */
  const wave = (bot, label, opts) => s.ev(([bot, label, opts]) => {
    const g = window.__game;
    if (g.state !== 'surf') return { err: g.state };
    const f = g.bots(bot, opts || undefined); g.autopilot = (st) => f(st);
    for (let i = 0; i < 2400 && g.state === 'surf'; i++) { g.advance(20); if (i % 3 === 0) window.__qaGrab('HUD'); if (i % 24 === 0 && g.state === 'surf') { g.manualFrame(1 / 60); window.__qaGrab('HUD'); } }
    g.autopilot = null;
    if (g.state === 'resultado') { g.manualFrame(1 / 60); window.__qaGrab(label); }
    const d = g._resultData;
    return { state: g.state, level: g.profile.level, tricks: d ? d.wave.order.length : null, wipe: d ? d.wave.wipeout : null };
  }, [bot, label, opts || null]);

  await t.step('recolher', async () => {
    await grab('abertura');
    const meta = await s.ev(() => ({ lang: document.documentElement.lang, title: document.title, desc: (document.querySelector('meta[name="description"]') || {}).content || '', app: (document.querySelector('meta[name="apple-mobile-web-app-title"]') || {}).content || '' }));
    t.check(/^pt(-BR)?$/i.test(meta.lang), `<html lang> é pt-BR`, { detail: JSON.stringify(meta) });
    await s.ev((m) => { (window.__qaTexts = window.__qaTexts || {}).documento = [m.title, m.desc, m.app].filter(Boolean); }, meta);
    await s.tapK('abrir'); await s.until((g) => g.state === 'inicio');
    await s.ev(() => { const g = window.__game; g.profile.seen.coach = true; g.manualFrame(1 / 60); });
    await grab('início (perfil novo)');
    for (const to of ['recordes', 'desafio', 'campeonato', 'treino', 'quiver', 'ajustes']) { await act('ir', { to }); await grab(`${to} (perfil novo)`); await act('voltar'); }
    // praias: as 14, nos dois modos de entrada
    await act('ir', { to: 'praias' });
    for (const id of qa.BEACH_IDS) { await act('praia', { id }); await grab('praias'); }
    for (const d of ['iniciante', 'intermediario', 'avancado', 'profissional']) { await act('dificuldade', { id: d }); await grab('praias'); }
    for (const [key, vals] of [['size', ['pequeno', 'medio', 'grande']], ['wind', ['terral', 'sem-vento', 'lateral', 'maral']], ['tide', ['seca', 'meia', 'cheia']], ['hour', ['amanhecer', 'manha', 'meio-dia', 'tarde', 'por-do-sol', 'crepusculo', 'noite']], ['side', ['auto', 'esquerda', 'direita']]]) for (const v of vals) { await act('condicao', { key, value: v }); await grab('praias'); }
    await act('dificuldade', { id: 'intermediario' }); await act('voltar');
    // quiver: cada surfista e cada prancha
    await act('ir', { to: 'quiver' });
    for (const id of ['iara', 'caique', 'dandara', 'ravi', 'nalu', 'bento']) { await act('surfista', { id }); await grab('quiver'); }
    for (const id of ['pranchinha', 'fish', 'funboard', 'long', 'gun', 'aerea']) { await act('prancha', { id }); await grab('quiver'); }
    await act('surfista', { id: 'ravi' }); await act('voltar');
    // ajustes em cada esquema/pegada
    await act('ir', { to: 'ajustes' });
    for (const sc of ['direcao', 'borda', 'umtoque']) for (const grip of ['livre', 'lados']) { await act('ajuste', { key: 'scheme', value: sc }); await act('ajuste', { key: 'grip', value: grip }); await act('ajuste', { key: 'lefty', value: grip === 'lados' }); await grab('ajustes'); }
    for (const q of ['auto', 'baixa', 'media', 'alta']) { await act('ajuste', { key: 'quality', value: q }); await grab('ajustes'); }
    await act('ajuste', { key: 'quality', value: 'auto' }); await act('ajuste', { key: 'lefty', value: false }); await act('ajuste', { key: 'grip', value: 'livre' });
    await act('voltar');

    // treinador da primeira onda, nos três esquemas (dicas na tela)
    for (const sc of ['direcao', 'borda', 'umtoque']) {
      await s.ev((sc) => { const g = window.__game; g.action('ajuste', { key: 'scheme', value: sc }); g.profile.seen = {}; g.goHome(); g.action('surfar'); g.manualFrame(1 / 60); window.__qaGrab(`treinador (${sc})`); const f = g.bots('variado'); g.autopilot = (st) => f(st); for (let i = 0; i < 300 && g.state === 'surf'; i++) { g.advance(12); window.__qaGrab(`treinador (${sc})`); } g.autopilot = null; g.manualFrame(1 / 60); window.__qaGrab(`treinador (${sc})`); if (g.state !== 'inicio') g.action('sair'); if (g.state !== 'inicio') g.goHome(); }, sc);
    }
    await s.ev(() => { const g = window.__game; g.action('ajuste', { key: 'scheme', value: 'direcao' }); g.profile.seen.coach = true; });

    // lições: dica de cada passo + resultado cumprida/não cumprida
    for (const [id, bot] of [['linha', 'pump'], ['velocidade', 'pump'], ['cavada', 'bottomLip'], ['cutback', 'cutback'], ['floater', 'variado'], ['tubo', 'tube'], ['aereo', 'aerial'], ['combo', 'excelente']]) {
      await act('licao', { id }); await s.ev((id) => { window.__game.manualFrame(1 / 60); window.__qaGrab(`lição ${id}`); }, id);
      await s.ev(([id, bot]) => { const g = window.__game; const f = g.bots(bot); g.autopilot = (st) => f(st); for (let i = 0; i < 2400 && g.state === 'surf'; i++) { g.advance(12); if (i % 4 === 0) window.__qaGrab(`lição ${id}`); } g.autopilot = null; g.manualFrame(1 / 60); window.__qaGrab('resultado (lição)'); g.action('sair'); }, [id, bot]);
    }
    await s.ev(() => { const g = window.__game; g.action('licao', { id: 'tubo' }); const f = g.bots('idle'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; g.manualFrame(1 / 60); window.__qaGrab('resultado (lição não cumprida)'); g.action('sair'); });
    await act('ir', { to: 'treino' }); await grab('treino (com estrelas)'); await act('voltar');

    // surfe livre: resultados variados (0 manobra, 1 manobra, queda, recorde, subida de nível) + pausa + contagem + replay
    await act('praia', { id: 'prainha' });
    for (const [bot, opts] of [['idle', null], ['straight', null], ['cutback', null], ['random', { seed: 3 }], ['random', { seed: 9 }], ['aerial', null], ['tube', null]]) { await act('surfar'); const r = await wave(bot, 'resultado (livre)', opts); if (r.err) throw new Error(`livre/${bot}: ${r.err}`); await act('sair'); }
    await act('praia', { id: 'arpoador' });
    let lv = 1;
    for (let i = 0; i < 9 && lv < 3; i++) { await act('surfar'); const r = await wave('excelente', 'resultado (livre, subida de nível)', { seed: 20 + i }); lv = r.level; if (i === 0) { await act('replay'); await s.ev(() => { const g = window.__game; g.manualFrame(1 / 60); window.__qaGrab('replay'); g.action('replay-velocidade', { value: 0.5 }); g.action('replay-camera'); g.manualFrame(1 / 60); window.__qaGrab('replay'); g.action('replay-sair'); }); } await act('sair'); }
    await act('surfar');
    await s.ev(() => { const g = window.__game; g.advance(240); g.pause(); window.__qaGrab('pausa (livre)'); g.action('ir', { to: 'ajustes' }); window.__qaGrab('ajustes (na pausa)'); g.action('voltar'); g.action('continuar'); window.__qaGrab('contagem'); for (let k = 0; k < 6 && g.count; k++) { g.manualFrame(0.5); window.__qaGrab('contagem'); } g.pause(); g.action('sair'); });

    // bateria rápida: antes, cada resultado (inclui "falta 1 onda"), fim
    await s.ev(() => { const g = window.__game; g.goHome(); g.action('ir', { to: 'bateria' }); window.__qaGrab('praias (bateria)'); g.action('surfar'); window.__qaGrab('bateria'); g.action('proxima-onda'); g.advance(120); g.pause(); window.__qaGrab('pausa (bateria)'); g.action('continuar'); g.count = null; g.ui.overlay(null); });
    for (let i = 0; i < 5; i++) { await wave(i < 2 ? 'idle' : 'excelente', 'resultado (bateria)'); await act('outra-onda'); await grab('bateria'); }
    await act('sair');
    await s.ev(() => { const g = window.__game; g.goHome(); g.action('ir', { to: 'bateria' }); g.action('surfar'); g.action('proxima-onda'); });
    for (let i = 0; i < 5; i++) { await wave('idle', 'resultado (bateria perdida)'); await act('outra-onda'); await grab('bateria (perdida)'); }
    await act('sair');

    // desafio do dia: antes, pausa, resultado, depois
    await s.ev(() => { const g = window.__game; g.goHome(); g.action('ir', { to: 'desafio' }); window.__qaGrab('desafio'); g.action('surfar'); g.advance(120); g.pause(); window.__qaGrab('pausa (desafio)'); g.action('continuar'); g.count = null; g.ui.overlay(null); });
    await wave('idle', 'resultado (desafio não cumprido)'); await act('sair');
    await s.ev(() => { const g = window.__game; g.action('ir', { to: 'desafio' }); g.action('surfar'); });
    await wave('excelente', 'resultado (desafio)'); await grab('avisos'); await act('sair');
    await act('ir', { to: 'desafio' }); await grab('desafio (depois)'); await act('voltar');

    // campeonato: início, bateria, pausa, vitória de fase, derrota, temporada encerrada
    await s.ev(() => { const g = window.__game; g.goHome(); g.action('ir', { to: 'campeonato' }); window.__qaGrab('campeonato'); g.action('disputar'); window.__qaGrab('bateria (campeonato)'); g.action('proxima-onda'); g.advance(120); g.pause(); window.__qaGrab('pausa (campeonato)'); g.action('continuar'); g.count = null; g.ui.overlay(null); });
    for (let i = 0; i < 5; i++) { await wave('excelente', 'resultado (campeonato)'); await act('outra-onda'); await grab('bateria (campeonato)'); }
    await act('sair'); await act('ir', { to: 'campeonato' }); await grab('campeonato (em andamento)');
    await s.ev(() => {
      const g = window.__game, p = g.profile; const idle = g.bots('idle'); g.autopilot = (st) => idle(st); let n = 0;
      while (!(p.champ && p.champ.done) && n++ < 40) { g.action('ir', { to: 'campeonato' }); window.__qaGrab('campeonato (em andamento)'); g.action('disputar'); window.__qaGrab('bateria (campeonato)'); for (let w = 0; w < 5; w++) { g.action(w === 0 ? 'proxima-onda' : 'outra-onda'); for (let i = 0; i < 200 && g.state === 'surf'; i++) g.advance(60); } g.action('outra-onda'); window.__qaGrab('bateria (campeonato, eliminado)'); g.action('sair'); }
      g.autopilot = null; g.action('ir', { to: 'campeonato' }); window.__qaGrab('campeonato (temporada encerrada)'); g.action('voltar');
    });
    // perfil com progresso: início, recordes, quiver; apagar progresso
    await grab('início (com progresso)');
    await act('ir', { to: 'recordes' }); await grab('recordes'); await act('voltar');
    await act('ir', { to: 'quiver' }); await grab('quiver (com progresso)'); await act('voltar');
    await act('apagar-progresso'); await grab('avisos');
  });

  const texts = await s.ev(() => window.__qaTexts || {});
  const labels = Object.keys(texts);
  const nStr = labels.reduce((a, k) => a + texts[k].length, 0);
  t.check(labels.length >= 40 && nStr > 600, `texto recolhido de ${labels.length} telas/estados (${nStr} trechos distintos)`);
  if (qa.FLAGS.has('--despejo')) for (const k of labels) console.log(`\n== ${k}\n${texts[k].join(' ¦ ')}`);

  const hits = (fn) => { const out = []; for (const k of labels) for (const str of texts[k]) { const m = fn(str, k); if (m) out.push(`${k}: «${str.slice(0, 90)}»${typeof m === 'string' ? ` → ${m}` : ''}`); } return [...new Set(out)]; };
  const report = (label, list, bug) => t.check(list.length === 0, label, { bug, detail: `${list.length} ocorrência(s):\n        ${list.slice(0, qa.FLAGS.has('--verboso') ? 200 : 8).join('\n        ')}` });

  report('nenhum "undefined", "NaN", "null", "[object", "Infinity" ou molde sem preencher em nenhuma tela', hits((x) => /\bundefined\b|\bNaN\b|\bnull\b|\[object|Infinity|\$\{|\{\{/.test(x)), 'QA-44');
  report('nenhuma chave crua (id interno) aparece como texto', hits((x) => { const m = x.match(RAW_KEYS); return m ? m[0] : null; }), 'QA-45');
  report('nenhuma palavra sem acento da lista (nao, voce, medio, aereo, maximo…)', hits((x) => { const low = ` ${x.toLowerCase()} `; const m = NO_ACCENT.find((w) => new RegExp(`(^|[^a-zà-ÿ])${w}([^a-zà-ÿ]|$)`).test(low)); return m || null; }), 'QA-46');
  report('nada em inglês (fora nomes de manobra e de etapa)', hits((x) => { const words = x.toLowerCase().split(/[^a-zà-ÿ'-]+/).filter(Boolean); const m = words.filter((w) => EN.includes(w) && !ALLOW.has(w)); return m.length ? m.join(', ') : null; }), 'QA-47');
  report('números no padrão pt-BR: milhar com ponto (1.234), decimal com vírgula (7,5)', hits((x) => { const m = x.replace(/Versão \d+(\.\d+)+/g, '').match(/\b\d{1,3},\d{3}\b|\b\d+\.\d{1,2}\b(?![.\d])|(?<![\d.,-])(?!(?:19|20)\d\d\b)\d{4,}(?![\d.,]*\d)/); return m ? m[0] : null; }), 'QA-48');
  report('plural certo: nada de "1 ondas", "1 pontos", "2 onda"…', hits((x) => { const m = x.match(/(^|[^\d.,])1 (ondas|pontos|manobras|estrelas|dias|segundos|etapas|vezes|toques|quedas|surfistas)\b|(^|[^\d.,])(0|[2-9]|\d{2,}) (onda|ponto|manobra|estrela|dia|segundo|etapa|vez|toque|queda)\b(?! (de|do|da|a|para)\b)/i); return m ? m[0].trim() : null; }), 'QA-49');
  report('nenhuma data crua (2026-12-24) na tela', hits((x) => { const m = x.match(/\b\d{4}-\d{2}-\d{2}\b/); return m ? m[0] : null; }), 'QA-50');
  report('nenhum resto de rascunho (TODO, lorem, ???)', hits((x) => /\bTODO\b|FIXME|\?\?\?/.test(x) || /lorem ipsum|\bxxx\b/i.test(x)), 'QA-44');

  // frases montadas com número: confere as contagens singulares que o jogo produz de fato
  const all = labels.flatMap((k) => texts[k].map((x) => `${k}: ${x}`));
  const sing = all.filter((x) => /(^|[^\d.,])1 (onda|ponto|manobra|estrela|dia|etapa|vez)\b/i.test(x) || /\b(Resta|Falta) 1\b/i.test(x)).slice(0, 6);
  t.note(`frases com singular vistas: ${sing.length ? sing.map((x) => `«${x.slice(0, 70)}»`).join(' ') : 'nenhuma (o jogo não chegou a montar frase com "1 …" neste passeio)'}`);
  t.note(`"Restam/Faltam N": ${[...new Set(all.filter((x) => /\b(Restam?|Faltam?) \d/i.test(x)).map((x) => x.replace(/^[^:]+: /, '').slice(0, 60)))].slice(0, 8).join(' | ')}`);
  const hud = (texts.HUD || []);
  t.note(`HUD: ${hud.length} textos distintos, p.ex. ${hud.filter((x) => /[a-zà-ÿ]{4,}/i.test(x)).slice(0, 14).join(' | ')}`);

  const { errors } = s.drain();
  t.check(errors.length === 0, 'passeio de textos: sem erro de página', { detail: errors.slice(0, 3).join('\n') });
  await s.close();

  // sem WebGL: a tela de carregamento explica em português, em vez de ficar em branco
  await t.step('sem WebGL', async () => {
    const browser = await qa.chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { if (/webgl/i.test(type)) return null; return orig.call(this, type, ...a); }; });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(qa.BASE, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(5000);
    const txt = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
    t.check(/WebGL|navegador|aparelho|não (foi|conseguiu|suporta|dá)|atualiz/i.test(txt) && txt.length > 20 && !/undefined|Cannot|TypeError|null/.test(txt), 'sem WebGL2: a página mostra uma explicação em português (não fica em branco nem mostra erro técnico)', { bug: 'QA-51', detail: `texto na tela: «${txt.slice(0, 200)}» · erros de página: ${errs.slice(0, 2).join(' | ') || 'nenhum'}` });
    await browser.close();
  });

  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
