// O jogo inteiro sem navegador (ver _harness.js): progressão, modos, pausa, plano de abertura,
// e o que o app passa para a interface e para o render.
// Defeitos cobertos: QA-29, QA-30, QA-34, QA-35 (e a regra "parado não ganha nada, em modo nenhum"),
// mais os itens de desempenho do app (pausa, segundo plano, tempo real do quadro).
import test from 'node:test';
import assert from 'node:assert/strict';
import { storage } from '../../src/core/storage.js';
import { Loop } from '../../src/app/loop.js';
import { adaptView, adaptAudio } from '../../src/app/adapters.js';
import { endText } from '../../src/app/tracker.js';
import { dailyChallenge, dayKey } from '../../src/app/modes.js';
import { KEY, fakeStorage, installStorage, makeGame, bot, ride, wave } from './_harness.js';

const fresh = (saved) => { installStorage(fakeStorage(saved === undefined ? { seen: { coach: true } } : saved)); return makeGame(); };
/** Mesma "página recarregada": um jogo novo lendo o que o anterior deixou salvo. */
const reload = () => { storage.reload(); return makeGame(); };
const frames = (game, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) game._frame(dt, dt); };

// ───────────── parado não ganha nada ─────────────

test('surfe livre: onda sem tocar na tela não rende XP, recorde nem melhor onda; onda surfada rende', () => {
  const { game, profile } = fresh();
  game.action('surfar');
  for (let i = 0; i < 6; i++) {
    const r = wave(game, null);
    assert.ok(r, 'a onda termina sozinha');
    assert.equal(r.xp.gained, 0, `onda ${i + 1} parada: XP`);
    assert.equal(r.wave.newRecord, false);
    game.action('outra-onda');
  }
  assert.equal(profile.xp, 0); assert.equal(profile.level, 1); assert.deepEqual(profile.bestWaves, []);
  const r = wave(game, 'variado');
  assert.ok(r.wave.points > 0 && r.xp.gained > 0, 'quem surfa ganha');
  assert.equal(profile.bestWaves.length, 1);
});

test('bateria rápida: cinco ondas paradas não rendem XP; surfando, o bônus de fim de bateria aparece', () => {
  const a = fresh();
  a.game.action('ir', { to: 'bateria' }); a.game.action('surfar');
  assert.equal(a.game.state, 'bateria');
  let last = null;
  for (let i = 0; i < 5; i++) { a.game.action('proxima-onda'); assert.equal(a.game.state, 'surf'); last = wave(a.game, null); assert.equal(last.xp.gained, 0, `onda ${i + 1}`); }
  assert.equal(last.heat.finished, true);
  assert.equal(a.profile.xp, 0); assert.equal(a.profile.level, 1);

  const b = fresh();
  b.game.action('ir', { to: 'bateria' }); b.game.action('surfar');
  let total = 0, fin = null;
  for (let i = 0; i < 5; i++) { b.game.action('proxima-onda'); fin = wave(b.game, 'excelente'); total += fin.xp.gained; }
  assert.equal(fin.heat.finished, true);
  const waveOnly = fin.wave.points / 50 + (fin.wave.nota || 0) * 10 + (fin.wave.newRecord ? 80 : 0);
  assert.ok(fin.xp.gained >= Math.round(waveOnly) + 60 - 1, `a última onda soma o bônus de bateria (${fin.xp.gained} contra ${Math.round(waveOnly)} da onda)`);
  assert.ok(total > 300);
});

test('QA-35: campeonato só com reinícios ou sem tocar na tela não rende XP de onda, de bateria nem de etapa', () => {
  // (a) reiniciar cinco vezes em cada bateria: a etapa acaba e não paga nada
  const a = fresh();
  a.game.action('ir', { to: 'campeonato' });
  let stageToasts = 0;
  for (let heat = 0; heat < 3 && a.profile.champ.stage === 0; heat++) {
    a.game.action('disputar');
    a.game.action('proxima-onda');
    for (let i = 0; i < 5 && a.game.state === 'surf'; i++) { a.input.emit('pause'); a.game.action('reiniciar'); }
    assert.equal(a.game.state, 'bateria', 'cinco reinícios fecham a bateria');
    a.game.action('proxima-onda');
  }
  stageToasts = a.log.toasts.filter((t) => /lugar no|Campeão do/.test(t.text)).length;
  assert.equal(stageToasts, 1, 'a etapa terminou');
  assert.equal(a.profile.champ.stage, 1);
  assert.equal(a.profile.xp, 0, 'nenhum XP'); assert.equal(a.profile.level, 1);
  assert.equal(a.profile.champ.xpEarned, 0);

  // (b) surfar parado as cinco ondas: a mesma coisa
  const b = fresh();
  b.game.action('ir', { to: 'campeonato' }); b.game.action('disputar');
  for (let i = 0; i < 5; i++) { b.game.action('proxima-onda'); const r = wave(b.game, null); assert.equal(r.xp.gained, 0); if (i < 4) b.game.action('outra-onda'); }
  assert.equal(b.profile.champ.stage, 1, 'eliminado na primeira fase: a etapa fechou');
  assert.equal(b.profile.xp, 0); assert.equal(b.profile.level, 1);

  // (c) quem surfa de verdade recebe o XP da etapa
  const c = fresh();
  c.game.action('ir', { to: 'campeonato' });
  let guard = 0;
  while (c.profile.champ.stage === 0 && guard++ < 6) {
    c.game.action('disputar');
    while (c.game.state === 'bateria' || c.game.state === 'resultado') {
      if (c.game.ctx.heat.finished) break;
      c.game.action(c.game.state === 'bateria' ? 'proxima-onda' : 'outra-onda');
      wave(c.game, 'excelente');
    }
    if (c.game.state === 'resultado') c.game.action('outra-onda');
    c.game.action('proxima-onda');
  }
  assert.equal(c.profile.champ.stage, 1);
  assert.ok(c.profile.champ.xpEarned >= 120, `XP da temporada: ${c.profile.champ.xpEarned}`);
  assert.ok(c.profile.level > 1 || c.profile.xp > 120);
});

test('desafio do dia: onda parada não paga; cumprir paga uma vez; repetir no mesmo dia não paga de novo (QA-36)', () => {
  const { game, profile, log } = fresh();
  const goal = dailyChallenge().goal;
  game.action('ir', { to: 'desafio' }); game.action('surfar');
  const idle = wave(game, null);
  assert.equal(idle.xp.gained, 0);
  assert.equal(idle.daily.done, false);
  // surfa até cumprir a meta (com um robô forte; se a meta do dia for difícil demais para ele, o teste só confere o resto)
  let done = null;
  for (let i = 0; i < 12 && !done; i++) { game.action('outra-onda'); const r = wave(game, i % 2 ? 'excelente' : 'variado'); if (r.daily.done) done = r; }
  if (!done) { assert.equal(log.toasts.filter((t) => /Desafio do dia cumprido/.test(t.text)).length, 0); return; }
  assert.ok(done.xp.gained >= 350, `cumprir paga o bônus: ${done.xp.gained}`);
  assert.equal(profile.daily.last, dayKey());
  const xpAfter = profile.xp + profile.level * 1e6;
  for (let i = 0; i < 6; i++) {
    game.action('outra-onda');
    const r = wave(game, i % 2 ? 'excelente' : 'variado');
    const waveOnly = r.wave.points / 50 + (r.wave.nota || 0) * 10 + (r.wave.newRecord ? 80 : 0);
    assert.ok(r.xp.gained <= Math.round(waveOnly) + 1, `repetição ${i + 1}: só o XP da onda (${r.xp.gained})`);
  }
  assert.equal(log.toasts.filter((t) => /Desafio do dia cumprido/.test(t.text)).length, 1, `uma vez só (meta: ${goal.text})`);
  assert.ok(profile.xp + profile.level * 1e6 >= xpAfter);
  assert.equal(profile.daily.streak, 1);
});

// ───────────── campeonato: a bateria fica guardada (QA-34) ─────────────

test('QA-34: sair no meio da bateria do campeonato, fechar o jogo ou recarregar não devolve as ondas', () => {
  let g = fresh();
  g.game.action('ir', { to: 'campeonato' }); g.game.action('disputar');
  g.game.action('proxima-onda'); const w1 = wave(g.game, 'variado');
  g.game.action('outra-onda'); wave(g.game, null);
  const notas = g.game.ctx.heat.me.waves.slice();
  assert.equal(notas.length, 2);
  assert.deepEqual(g.profile.champ.heat.waves, notas, 'as notas dadas estão no perfil');
  // terceira onda: pausa e sai no meio
  g.game.action('outra-onda');
  assert.equal(g.profile.champ.heat.open, true, 'com a onda na água, o perfil já sabe que ela foi gasta se o jogo fechar');
  bot(g.game, 'variado'); g.game.advance(360); g.game.autopilot = null;
  g.input.emit('pause'); g.game.action('sair');
  assert.equal(g.game.state, 'campeonato');
  assert.deepEqual(g.profile.champ.heat.waves, [...notas, 0], 'a onda abandonada conta como nota zero');
  assert.ok(g.log.toasts.some((t) => /nota zero/.test(t.text)), 'e o jogador é avisado');
  assert.equal(g.ui.data.champ.heat.wavesDone, 3, 'a tela do campeonato sabe que há uma bateria em andamento');

  // "disputar" de novo na mesma sessão: continua, não recomeça
  g.game.action('disputar');
  assert.deepEqual(g.game.ctx.heat.me.waves, [...notas, 0]);
  assert.equal(g.ui.data.heat.wavesLeft, 2);
  assert.equal(g.ui.data.heat.me.waves[0], w1.wave.nota || 0);

  // recarrega a página com a bateria na tela: continua igual
  g = reload();
  g.game.action('ir', { to: 'campeonato' }); g.game.action('disputar');
  assert.deepEqual(g.game.ctx.heat.me.waves, [...notas, 0], 'depois de recarregar, as três ondas continuam gastas');
  const rivals = g.ui.data.heat.rivals.map((r) => r.waves);
  assert.ok(rivals.every((w) => w.length === 3), 'os rivais também continuam de onde estavam');

  // recarrega com uma onda NA ÁGUA: ela foi gasta
  g.game.action('proxima-onda');
  assert.equal(g.game.state, 'surf');
  assert.equal(JSON.parse(globalThis.localStorage.getItem(KEY)).champ.heat.open, true);
  g = reload();
  g.game.action('ir', { to: 'campeonato' }); g.game.action('disputar');
  assert.deepEqual(g.game.ctx.heat.me.waves, [...notas, 0, 0]);
  assert.ok(g.log.toasts.some((t) => /interrompida contou como nota zero/.test(t.text)));
  assert.equal(g.ui.data.heat.wavesLeft, 1);

  // última onda; a bateria fecha e some do perfil
  g.game.action('proxima-onda'); const fin = wave(g.game, 'variado');
  assert.equal(fin.heat.finished, true);
  assert.equal(g.profile.champ.heat, null);
  assert.equal(fin.heat.me.waves.length, 5);
  // e não dá para "disputar" a mesma bateria outra vez: o campeonato andou
  const stageRound = [g.profile.champ.stage, g.profile.champ.round];
  g = reload();
  assert.deepEqual([g.profile.champ.stage, g.profile.champ.round], stageRound);
  assert.equal(g.profile.champ.heat, null);
});

test('reiniciar em bateria gasta a onda (uma por toque) e o menu de pausa avisa antes (QA-29)', () => {
  const { game, input, ui } = fresh();
  game.action('ir', { to: 'bateria' }); game.action('surfar'); game.action('proxima-onda');
  input.emit('pause');
  assert.equal(game.state, 'pausa'); assert.equal(ui.over, 'pausa');
  assert.equal(ui.overData.costsWave, true);
  assert.match(ui.overData.restartNote, /reiniciar gasta a onda.*nota zero/i);
  assert.match(ui.overData.restartLabel, /gasta a onda/);
  assert.equal(ui.overData.wavesLeft, 5);
  game.action('reiniciar');
  assert.equal(game.state, 'surf');
  assert.deepEqual(game.ctx.heat.me.waves, [0], 'um toque, uma onda gasta');
  input.emit('pause');
  assert.equal(ui.overData.wavesLeft, 4);
  game.action('continuar');
  assert.deepEqual(game.ctx.heat.me.waves, [0], 'continuar não gasta nada');

  // no surfe livre reiniciar é de graça e o menu não assusta ninguém
  const b = fresh();
  b.game.action('surfar'); b.input.emit('pause');
  assert.equal(b.ui.overData.costsWave, false);
  assert.equal(b.ui.overData.restartNote, null); assert.equal(b.ui.overData.quitNote, null);
  assert.equal(b.ui.overData.restartLabel, 'Reiniciar a onda');
  // no campeonato, sair também custa, e o menu diz
  const c = fresh();
  c.game.action('ir', { to: 'campeonato' }); c.game.action('disputar'); c.game.action('proxima-onda'); c.input.emit('pause');
  assert.match(c.ui.overData.quitNote, /Sair agora gasta a onda/);
});

test('bateria: resultado e HUD recebem a situação pronta, e ela bate com o placar (QA-11, QA-12)', () => {
  const { game, ui } = fresh();
  game.action('ir', { to: 'bateria' }); game.action('surfar');
  assert.equal(ui.data.heat.statusText, 'Valem as duas melhores ondas.');
  for (let i = 0; i < 5; i++) {
    game.action('proxima-onda');
    game.advance(2); game._frame(1 / 60, 1 / 60);
    const f = ui.hud.frame, before = game.ctx.heat.view();
    assert.equal(f.heatLabel, before.hudLabel); assert.equal(f.heatValue, before.hudValue);
    assert.equal(f.need, before.need); assert.equal(f.wavesLeft, 5 - i);
    const r = wave(game, null);                                  // nota perto de zero: o jogador fica atrás
    const h = r.heat;
    assert.equal(h.me.waves.length, i + 1);
    assert.doesNotMatch(`${h.statusText} ${h.wavesText}`, /Faltam 0|undefined|NaN/);
    if (h.placing > 1) { assert.equal(h.ahead, false); assert.notEqual(h.need, null); assert.doesNotMatch(h.statusText, /na frente/i); }
    if (h.finished) { assert.equal(h.wavesText, 'Bateria encerrada.'); assert.match(h.statusText, /terminou em 2º lugar|venceu a bateria/); }
  }
  game.action('outra-onda');
  assert.equal(game.state, 'bateria', 'com a bateria encerrada, "mais uma onda" leva ao placar final');
  assert.equal(ui.data.heat.finished, true);
});

// ───────────── pausa ─────────────

test('QA-30: Esc com os Ajustes abertos por cima da pausa volta ao menu de pausa; a onda não anda escondida', () => {
  const { game, input, ui } = fresh();
  game.action('surfar');
  bot(game, 'variado'); game.advance(240);
  input.emit('pause');
  assert.equal(game.state, 'pausa');
  game.action('ir', { to: 'ajustes' });
  assert.equal(ui.current, 'ajustes'); assert.equal(game.state, 'pausa');
  const t = game.run.ride.state.t;
  input.emit('pause');                                           // Esc / P
  assert.equal(game.state, 'pausa', 'continua pausado');
  assert.equal(ui.current, null); assert.equal(ui.over, 'pausa', 'de volta ao menu de pausa');
  game.advance(240); frames(game, 30);
  assert.equal(game.run.ride.state.t, t, 'a onda não andou');
  assert.equal(game.count, null);
  input.emit('pause');                                           // agora sim: retoma, com a contagem
  assert.equal(game.state, 'surf'); assert.ok(game.count);
  // "Continuar" tocado com os Ajustes abertos (não deveria acontecer, mas não pode deixar a tela errada por cima da onda)
  frames(game, 200);
  input.emit('pause'); game.action('ir', { to: 'ajustes' }); game.action('continuar');
  assert.equal(game.state, 'surf'); assert.equal(ui.current, null);
});

test('QA-33: pausar e retomar 25 vezes não muda a onda (mesmo perfil, mesma onda, mesmo robô)', () => {
  const { game, profile } = fresh();
  const runOnce = (cycles) => {
    // o nível do perfil muda o surfista (e a lição paga XP): cada medida parte do mesmo perfil
    profile.level = 1; profile.xp = 0; profile.lessons = {};
    game.goHome(); game.action('licao', { id: 'combo' });
    bot(game, 'excelente');
    let n = 0;
    for (let i = 0; i < 4000 && game.state === 'surf'; i++) {
      game.advance(30);
      if (n < cycles && game.state === 'surf' && !game.run.ride.done) { game.pause(); game.action('continuar'); for (let k = 0; k < 8 && game.count; k++) game.manualFrame(0.5); n++; }
    }
    game.autopilot = null;
    const d = game._resultData;
    return { n, points: d.wave.points, nota: d.wave.nota, duration: d.wave.duration, tricks: d.wave.tricks.length, log: game.lastReplay.replay.log };
  };
  const a = runOnce(0), b = runOnce(25);
  assert.equal(b.n, 25);
  assert.ok(a.points > 1000, 'a onda de referência pontua');
  assert.deepEqual({ ...b, n: 0 }, a, 'mesma pontuação, mesma nota, mesmas manobras e o mesmo registro de comandos');
  // e o que explica uma diferença entre duas medidas seguidas é o nível do perfil, não a pausa
  profile.level = 1; profile.xp = 0; profile.lessons = {};
  const c = runOnce(0);
  assert.deepEqual(c, a);
});

test('pausa de verdade: desenha o quadro parado e para; o áudio dorme depois de alguns segundos e volta ao sair', () => {
  const { game, input, log } = fresh();
  game.action('surfar');
  bot(game, 'variado'); game.advance(120); frames(game, 10);
  log.updates.length = 0; log.audio.length = 0;
  input.emit('pause');
  frames(game, 600);                                             // 10 s de pausa
  assert.ok(log.updates.length >= 1 && log.updates.length <= 2, `quadros desenhados em 10 s de pausa: ${log.updates.length}`);
  assert.ok(log.updates.every((u) => u.dt === 0 && u.raw === 0), 'quadro parado: nem a cena nem o governador de qualidade andam');
  assert.deepEqual(log.audio, ['suspend:pausa']);
  // a tela mudou de tamanho durante a pausa: redesenha
  input.emit('layout'); frames(game, 5);
  assert.ok(log.updates.length >= 2 && log.updates.length <= 4);
  // o navegador devolveu o contexto gráfico (ou o surfista 3D acabou de carregar) com o jogo parado: redesenha
  { const k = log.updates.length; game.redraw(); frames(game, 30); assert.ok(log.updates.length > k && log.updates.length <= k + 2, 'redraw() pede um quadro parado'); }
  // sair da pausa: o áudio volta e o desenho também
  input.emit('pause');
  assert.deepEqual(log.audio, ['suspend:pausa', 'resume:pausa']);
  const n = log.updates.length;
  frames(game, 10);
  assert.equal(log.updates.length, n + 10);
  // pausa curta (menos de 4 s) não mexe no áudio
  frames(game, 200); log.audio.length = 0;
  input.emit('pause'); frames(game, 120); input.emit('pause');
  assert.deepEqual(log.audio, []);
  // mexer nos ajustes durante a pausa acorda o áudio e redesenha
  frames(game, 200); input.emit('pause'); frames(game, 300);
  assert.deepEqual(log.audio, ['suspend:pausa']);
  const m = log.updates.length;
  game.action('ir', { to: 'ajustes' });
  assert.deepEqual(log.audio, ['suspend:pausa', 'resume:pausa']);
  frames(game, 5);
  assert.ok(log.updates.length > m);
});

test('segundo plano: congela em silêncio, sem menu, e volta com contagem; nada disso é pausa', () => {
  const { game, input, ui, log } = fresh();
  game.action('surfar');
  bot(game, 'variado'); game.advance(120);
  log.audio.length = 0;
  input.emit('freeze');
  assert.equal(game.state, 'surf', 'segundo plano não pausa');
  assert.equal(game.loop.frozen, true);
  assert.notEqual(ui.over, 'pausa');
  assert.deepEqual(log.audio, ['suspend:app']);
  input.emit('thaw');
  assert.equal(game.loop.frozen, false);
  assert.equal(game.state, 'surf'); assert.equal(ui.over, 'contagem'); assert.ok(game.count);
  assert.deepEqual(log.audio, ['suspend:app', 'resume:app']);
  const t = game.run.ride.state.t;
  game.advance(60);
  assert.equal(game.run.ride.state.t, t, 'durante a contagem a onda espera');
  frames(game, 120);
  assert.equal(game.count, null);
  game.advance(60);
  assert.ok(game.run.ride.state.t > t);
});

test('laço: congelado não pede quadros (aba oculta não gasta CPU); descongelar volta a pedir; o quadro leva o tempo real', () => {
  let pending = null, asked = 0, cancelled = 0;
  globalThis.requestAnimationFrame = (cb) => { pending = cb; asked++; return asked; };
  globalThis.cancelAnimationFrame = () => { cancelled++; pending = null; };
  const got = [];
  let steps = 0;
  const loop = new Loop({ dt: 1 / 120, step: () => { steps++; }, frame: (dt, alpha, raw) => got.push({ dt, raw }) });
  loop.simulating = true;
  const tick = (now) => { const cb = pending; pending = null; if (cb) cb(now); };
  loop.start(); tick(1000); tick(1016.7); tick(1050);
  assert.equal(got.length, 3);
  assert.ok(Math.abs(got[2].raw - 0.0333) < 1e-3 && got[2].dt === got[2].raw, 'quadro de 33 ms chega como 33 ms');
  assert.ok(pending, 'rodando: sempre há um quadro pedido');
  // quadro de 400 ms (engasgo): o jogo anda 0,1 s, o governador fica sabendo dos 400 ms
  tick(1450);
  assert.ok(Math.abs(got[3].dt - 0.1) < 1e-9 && Math.abs(got[3].raw - 0.4) < 1e-6);
  // buraco de 5 s (aba voltou): o jogo não anda; o tempo real vai inteiro
  tick(6450);
  assert.equal(got[4].dt, 0); assert.ok(Math.abs(got[4].raw - 5) < 1e-6);
  // congelar cancela o quadro pedido e não pede outro
  const before = asked;
  loop.freeze();
  assert.equal(pending, null); assert.ok(cancelled >= 1);
  tick(7000); tick(8000);
  assert.equal(asked, before, 'congelado: nenhum quadro pedido');
  assert.equal(got.length, 5);
  // descongelar pede de novo, e o primeiro quadro não traz o tempo que passou congelado
  loop.thaw();
  assert.ok(pending);
  const s0 = steps;
  tick(60000);
  assert.equal(got[5].dt, 0); assert.equal(got[5].raw, 0); assert.equal(steps, s0, 'voltar não vira salto de simulação');
  tick(60016.7);
  assert.ok(steps > s0);
  // descongelar duas vezes não dobra o laço
  const a2 = asked; loop.thaw(); assert.equal(asked, a2);
  loop.stop();
});

test('governador de qualidade: na câmera lenta do resultado o render recebe o tempo real do quadro, não o tempo de jogo', () => {
  const { game, log } = fresh();
  game.action('surfar'); wave(game, 'variado');
  assert.equal(game.state, 'resultado');
  assert.equal(game.loop.timeScale, 0.45);
  log.updates.length = 0;
  game._frame(1 / 30, 1 / 30);
  const u = log.updates.at(-1);
  assert.ok(Math.abs(u.dt - 0.45 / 30) < 1e-9, 'a cena anda em câmera lenta');
  assert.ok(Math.abs(u.raw - 1 / 30) < 1e-9, 'o governador vê os 33 ms de verdade');
  // adaptador: repassa os dois tempos e as opções de câmera
  const calls = [];
  const v = adaptView({ update: (...a) => calls.push(['update', ...a]), setCamera: (...a) => calls.push(['setCamera', ...a]) }, { hours: {} });
  v.update(0.015, 0.033); v.update(0.02); v.setCamera('jogo', { intro: 2.4 }); v.setCamera('menu');
  assert.deepEqual(calls, [['update', 0.015, 0.033], ['update', 0.02, 0.02], ['setCamera', 'jogo', { intro: 2.4 }], ['setCamera', 'menu', undefined]]);
  const sus = [];
  const a = adaptAudio({ suspend: (r) => sus.push(`s:${r}`), resume: (r) => sus.push(`r:${r}`) }, () => 'rj');
  a.suspend(); a.suspend('pausa'); a.resume('pausa'); a.resume();
  assert.deepEqual(sus, ['s:app', 's:pausa', 'r:pausa', 'r:app']);
});

test('replay de fundo do resultado: chega ao melhor momento em fatias, sem travar o quadro em que o resultado aparece', () => {
  const { game } = fresh();
  game.action('surfar');
  const r = wave(game, 'excelente');
  const run = game.run;
  assert.equal(run.kind, 'replay');
  if (r.wave.bestMomentT > 6) {
    assert.ok(run.skip > 300, 'há mais de uma fatia a avançar');
    assert.equal(run.ride.state.t <= 1.2, true, 'nada foi simulado no quadro do resultado');
    let n = 0;
    while (game.run.skip > 0 && n < 100) { const before = game.run.skip; game._frame(1 / 60, 1 / 60); assert.ok(before - game.run.skip <= 300); n++; }
    assert.ok(n >= 2);
  }
  game.advance(1);
  assert.equal(game.run.skip, 0);
  assert.ok(Math.abs(game.run.ride.state.t - Math.max(0, r.wave.bestMomentT - 2.4)) < 1.3, 'a reprise começa pouco antes do melhor momento');
});

// ───────────── plano de abertura ─────────────

test('plano de abertura: 2,4 s na primeira onda de cada sessão numa praia, 1 s em "mais uma onda" e no reinício; comando vale desde o primeiro passo', () => {
  const { game, input, log, ui } = fresh();
  const intros = () => log.camera.filter((c) => c.mode === 'jogo').map((c) => c.opts && c.opts.intro);
  game.action('surfar');
  assert.deepEqual(intros(), [2.4]);
  assert.equal(ui.hud.opts.intro, 2.4, 'o HUD é avisado na largada');
  assert.equal(input.enabled, true, 'controles ligados durante a abertura');
  bot(game, 'pump'); game.advance(120);
  assert.ok(game.run.cmdSteps === 120 && game.run.log.length === 120, 'os comandos entram na onda desde o primeiro passo');
  assert.ok(game.run.ride.state.t > 0.9);
  wave(game, 'pump');
  game.action('outra-onda');
  assert.deepEqual(intros(), [2.4, 1]);
  input.emit('pause'); game.action('reiniciar');
  assert.deepEqual(intros(), [2.4, 1, 1]);
  // outra praia, outra sessão: abertura longa de novo
  game.action('sair'); game.action('ir', { to: 'praias' }); game.action('praia', { id: 'itauna' }); game.action('surfar');
  assert.deepEqual(intros(), [2.4, 1, 1, 2.4]);
  // bateria: longa na primeira onda, curta nas seguintes
  game.action('sair'); game.action('ir', { to: 'bateria' }); game.action('surfar'); game.action('proxima-onda');
  wave(game, null); game.action('outra-onda');
  assert.deepEqual(intros().slice(-2), [2.4, 1]);
});

// ───────────── o que a física da rodada 3 informa, e o que o app repassa ─────────────

test('teto de 30 s: o HUD recebe o aviso de última seção com o tempo que resta, e o fim diz "onda completa"', () => {
  const { game, log } = fresh({ settings: { difficulty: 'iniciante' }, seen: { coach: true } });
  let found = null;
  for (let i = 0; i < 12 && !found; i++) {
    game.action(i ? 'outra-onda' : 'surfar');
    log.hud.length = 0;
    const r = wave(game, 'pump');
    const fim = log.hud.find((e) => e.type === 'fim');
    if (fim && fim.reason === 'time') found = { r, fim, ultima: log.hud.find((e) => e.type === 'aviso' && e.kind === 'ultima') };
  }
  assert.ok(found, 'em doze ondas do Iniciante, alguma chega aos 30 s');
  assert.equal(found.fim.text, endText('time'));
  assert.match(found.fim.text, /Onda completa/);
  assert.equal(found.r.wave.endReason, endText('time'));
  assert.equal(found.r.wave.endCode, 'time');
  assert.ok(found.ultima, 'o aviso de última seção chegou ao HUD');
  assert.equal(found.ultima.text, 'Última seção'); assert.equal(found.ultima.last, true);
  assert.ok(found.ultima.in > 0 && found.ultima.in <= 3, `faltam ${found.ultima.in} s`);
});

test('a espuma empurra e a onda espera: o HUD recebe o aviso com a janela, e o quadro traz rescue e waveLag', () => {
  const { game, log, ui } = fresh({ settings: { difficulty: 'iniciante' }, seen: { coach: true } });
  let push = null, maxRescue = 0, maxLag = 0;
  for (let i = 0; i < 10 && !(push && maxLag > 0); i++) {
    game.action(i ? 'outra-onda' : 'surfar');
    log.hud.length = 0;
    bot(game, i % 2 ? 'lento' : 'casual', { seed: i + 1 });
    for (let k = 0; k < 60 * 60 && game.state === 'surf'; k++) {
      game.advance(2); game._frame(1 / 60, 1 / 60);
      const f = ui.hud.frame;
      if (game.state === 'surf' && f) { if (f.rescue > maxRescue) maxRescue = f.rescue; if (f.waveLag > maxLag) maxLag = f.waveLag; }
    }
    game.autopilot = null;
    push = push || log.hud.find((e) => e.type === 'aviso' && e.push);
  }
  assert.ok(maxLag > 0, 'o quadro do HUD informa quanto a onda já esperou');
  if (push) {
    assert.equal(push.kind, 'espuma');
    assert.match(push.text, /espuma te empurra/);
    assert.ok(push.window > 0 && push.left >= 0);
    assert.ok(maxRescue > 0, 'e a janela para voltar à face aparece no quadro');
    if (push.left === 0) assert.match(push.text, /última chance/);
  }
  // avisos comuns continuam chegando com texto
  for (const e of log.hud.filter((x) => x.type === 'aviso')) assert.ok(typeof e.text === 'string' && e.text.length > 3);
});
