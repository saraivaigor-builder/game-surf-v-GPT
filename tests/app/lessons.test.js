// Treino (QA-04, QA-05, QA-06, QA-07): lição só conta com comando do jogador, as dicas não piscam,
// os textos seguem o esquema de controle, e as oito lições são concluíveis pelo robô da técnica.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, lessonFor, lessonViews, firstWave, FIRST_WAVE, ENGAGE, ENGAGE_EVENT, MIN_STEP } from '../../src/app/lessons.js';
import { buildRide, newWaveMeta } from '../../src/app/setup.js';
import { makeBot } from '../../src/sim/bots.js';
import { DT } from '../../src/sim/ride.js';
import { fakeStorage, installStorage, makeGame, bot, wave } from './_harness.js';

/** O robô que faz a técnica de cada lição (os mesmos de tests/e2e/qa-modos.cjs). */
const ROBOT = { linha: 'pump', velocidade: 'pump', cavada: 'bottomLip', cutback: 'cutback', floater: 'floater', tubo: 'tube', aereo: 'aerial', combo: 'excelente' };
const SCHEMES = ['direcao', 'borda', 'umtoque'];

/** Joga a lição `id` no jogo de verdade (sem navegador) e devolve o resultado e os instantes em que cada passo mudou. */
function playLesson(id, who, scheme = 'direcao') {
  installStorage(fakeStorage({ settings: { scheme } }));
  const g = makeGame();
  g.game.action('licao', { id });
  assert.equal(g.game.state, 'surf');
  bot(g.game, who);
  const changes = [];
  let last = 0;
  for (let i = 0; i < 90 * 120 && g.game.state === 'surf'; i++) {
    g.game.advance(1);
    const l = g.game.run && g.game.run.lesson;
    if (l && l.step !== last) { last = l.step; changes.push({ step: l.step, clock: l.stepAt }); }   // stepAt: o instante em que a lição trocou a dica
  }
  g.game.autopilot = null;
  return { ...g, result: g.game._resultData, changes };
}

test('as oito lições existem, cada uma com passos e textos nos três esquemas', () => {
  assert.deepEqual(LESSONS.map((l) => l.id), Object.keys(ROBOT));
  for (const l of LESSONS) {
    for (const scheme of SCHEMES) {
      const def = lessonFor(l.id, scheme);
      assert.equal(def.scheme, scheme);
      assert.ok(typeof def.goalText === 'string' && def.goalText.length > 10, `${l.id}/${scheme}: objetivo`);
      assert.ok(def.steps.length >= 2);
      for (const s of [...def.steps, ...def.extras]) {
        assert.ok(typeof s.text === 'string' && s.text.length > 10, `${l.id}/${scheme}: texto da dica`);
        assert.ok(!/undefined|\[object/.test(s.text));
        assert.equal(typeof s.done, 'function');
      }
    }
  }
  assert.equal(lessonFor('nao-existe'), null);
  assert.equal(lessonFor('linha', 'telepatia').scheme, 'direcao', 'esquema desconhecido cai no padrão');
  const views = lessonViews({ linha: 2 }, 'umtoque');
  assert.equal(views.length, 8);
  assert.equal(views[0].stars, 2);
  assert.equal(lessonViews('lixo').length, 8, 'perfil estragado não quebra a tela de treino');
});

test('QA-07: no esquema "Um toque" nenhuma dica manda arrastar na onda', () => {
  for (const id of ['linha', 'velocidade', 'cavada', 'cutback', 'floater', 'tubo', 'combo']) {
    const def = lessonFor(id, 'umtoque');
    for (const text of [def.goalText, ...def.steps.map((s) => s.text)]) assert.doesNotMatch(text, /[Aa]rrast/, `${id}: "${text}"`);
  }
  // a primeira onda do surfe livre também
  for (const s of firstWave('umtoque').steps) assert.doesNotMatch(s.text, /[Aa]rrast/);
  // e quem joga no Direção continua lendo o gesto do Direção
  assert.match(lessonFor('linha', 'direcao').steps[0].text, /Arraste o polegar/);
  assert.match(lessonFor('linha', 'umtoque').steps[0].text, /Toque e segure/);
  assert.match(lessonFor('cutback', 'umtoque').steps[1].text, /Dois toques rápidos e segure/);
});

test('aéreo: grab e flip pedem o segundo dedo; o giro sai com o primeiro', () => {
  for (const scheme of SCHEMES) {
    const def = lessonFor('aereo', scheme);
    assert.match(def.goalText, /segundo dedo/);
    const [giro, grab, flip] = def.extras;
    assert.match(giro.text, /giro/i); assert.doesNotMatch(giro.text, /segundo dedo/);
    assert.match(grab.text, /Grab/); assert.match(grab.text, /segundo dedo/);
    assert.match(flip.text, /Flip/); assert.match(flip.text, /segundo dedo/); assert.match(flip.text, /para baixo/);
  }
});

for (const [id, robot] of Object.entries(ROBOT)) {
  test(`lição "${id}": o robô ${robot} conclui; quem não toca na tela não conclui nem ganha nada (QA-04, QA-06)`, () => {
    const a = playLesson(id, robot);
    assert.ok(a.result, 'a onda chega ao resultado');
    assert.equal(a.result.lesson.done, true, `o robô ${robot} conclui a lição`);
    assert.ok(a.result.lesson.stars >= 1 && a.result.lesson.stars <= 3);
    assert.ok(a.result.xp.gained >= 60, 'concluir rende XP');
    assert.equal(a.profile.lessons[id], a.result.lesson.stars);
    // QA-05: nenhuma dica fica menos que MIN_STEP na tela (a primeira conta do fim do plano de abertura)
    const def = lessonFor(id);
    assert.equal(a.changes.length, def.steps.length);
    let prev = 0;
    for (const c of a.changes) { assert.ok(c.clock - prev >= MIN_STEP - 1e-6, `passo ${c.step} em ${c.clock.toFixed(2)} s, ${(c.clock - prev).toFixed(2)} s depois do anterior`); prev = c.clock; }

    const b = playLesson(id, null);          // ninguém toca na tela
    assert.ok(b.result);
    assert.equal(b.result.lesson.done, false);
    assert.equal(b.result.lesson.stars, 0);
    assert.equal(b.result.xp.gained, 0, 'onda parada não rende XP');
    assert.equal(b.changes.length, 0, 'nenhum passo avança sem comando');
    assert.equal(b.profile.lessons[id], undefined);
    assert.equal(b.profile.xp, 0); assert.equal(b.profile.level, 1);

    const c = playLesson(id, 'idle');        // robô parado: a mesma coisa
    assert.equal(c.result.lesson.stars, 0); assert.equal(c.result.xp.gained, 0);
  });
}

test('QA-06: a onda da lição do floater tem seção fechando cedo, e o replay refaz a mesma onda', () => {
  const def = lessonFor('floater');
  assert.ok(Array.isArray(def.script) && def.script[1] === 'fechada', 'o roteiro põe uma fechadeira logo depois da largada');
  installStorage(fakeStorage());
  const { profile } = makeGame({ start: false });
  const meta = newWaveMeta({ beachId: def.beachId, cond: def.cond, seed: def.seed, profile, rules: 'arcade', difficulty: 'iniciante', boardId: def.boardId, script: def.script });
  assert.deepEqual(meta.script, def.script, 'o roteiro faz parte da descrição da onda (vai para o replay)');
  const ride = buildRide(meta);
  const kinds = ride.wave.spec.sections.map((s) => s.kind);
  assert.equal(kinds[1], 'fechada', `seções: ${kinds.join(' ')}`);
  // o robô do floater recebe o aviso antes dos 5 s e completa a manobra
  const f = makeBot('floater');
  const evs = [];
  for (let i = 0; i < 40 * 120 && !ride.done; i++) { ride.step(f(ride.state, ride)); for (const e of ride.drainEvents()) evs.push(e); }
  const warn = evs.find((e) => e.type === 'warn' && e.kind === 'fechando');
  assert.ok(warn && warn.t < 5, `aviso de seção fechando em ${warn && warn.t.toFixed(1)} s`);
  assert.ok(evs.some((e) => e.type === 'floaterIn'), 'entra no floater');
  assert.ok(evs.some((e) => e.type === 'trick' && (e.family === 'floater' || e.id === 'floater')), 'a manobra é reconhecida');
  // sem o roteiro (como era), a mesma praia e semente não fecham seção nenhuma no começo
  const plain = buildRide({ ...meta, script: undefined });
  assert.notEqual(plain.wave.spec.sections[1].kind, 'fechada');
  // a mesma descrição refaz a mesma onda
  assert.deepEqual(buildRide(JSON.parse(JSON.stringify(meta))).wave.spec.sections.map((s) => [s.kind, s.len]), ride.wave.spec.sections.map((s) => [s.kind, s.len]));
});

// ───────────── a regra do comando, medida direto na lição ─────────────

const face = (u, over = {}) => ({ t: 0, phase: 'face', u, vel: { x: 5 }, inFoam: false, speed: 6, tubeDepth: 0, ...over });
const feed = (run, st, seconds, cmd, action = false) => { for (let i = 0; i < Math.round(seconds / DT); i++) run.sample(st, DT, cmd, action); };

test('lição só conta com comando: a mesma onda, sem dedo na tela, não cumpre passo nenhum', () => {
  const hands = lessonFor('linha').start();
  feed(hands, face(0.5), 20, false);                 // 20 s na parede, a assistência segurando a linha
  feed(hands, face(0.9), 2, false); feed(hands, face(0.1), 2, false);
  assert.equal(hands.step, 0);
  assert.equal(hands.stars(), 0);
  assert.equal(hands.m.line, 0, 'tempo de parede sem comando não entra na conta');

  const cmd = lessonFor('linha').start();
  feed(cmd, face(0.5), 1.5, true);
  assert.equal(cmd.step, 1, 'com comando, 1,2 s de parede cumprem o primeiro passo');
});

test('quem solta a tela para de pontuar depois de ENGAGE segundos; eventos valem até ENGAGE_EVENT', () => {
  const run = lessonFor('linha').start();
  feed(run, face(0.5), 0.5, true);
  const before = run.m.line;
  feed(run, face(0.5), ENGAGE + 3, false);
  assert.ok(run.m.line - before <= ENGAGE + 0.02, `só o resto da janela conta: ${(run.m.line - before).toFixed(2)} s`);

  const combo = lessonFor('combo').start();
  feed(combo, face(0.5), 1, true);
  feed(combo, face(0.5), ENGAGE_EVENT - 0.5, false);
  combo.onEvent({ type: 'trick', id: 'batida', family: 'batida' });
  assert.equal(combo.m.tricks, 1, 'manobra logo depois do comando vale (o pouso de um aéreo chega atrasado)');
  feed(combo, face(0.5), ENGAGE_EVENT + 0.5, false);
  combo.onEvent({ type: 'trick', id: 'batida', family: 'batida' });
  assert.equal(combo.m.tricks, 1, 'manobra que a onda fez sozinha não vale');
});

test('QA-05: cada dica fica pelo menos MIN_STEP na tela e mede só o que acontece depois que ela aparece', () => {
  const run = lessonFor('velocidade').start();
  // em cima desde o começo: o primeiro passo é cumprido, mas não antes de a dica ter aparecido de verdade
  feed(run, face(0.9), MIN_STEP - 0.1, true);
  assert.equal(run.step, 0);
  feed(run, face(0.9), 0.2, true);
  assert.equal(run.step, 1);
  // o tempo que já tinha passado na base ANTES da dica 2 não conta para ela; nem o topo de antes para a dica 3
  feed(run, face(0.9), 2, true);
  assert.equal(run.step, 1, 'continuar em cima não cumpre "agora desça"');
  feed(run, face(0.1, { speed: 12 }), 0.15, true);
  assert.equal(run.step, 1, 'ainda não desceu o bastante');
  feed(run, face(0.1, { speed: 12 }), 0.1, true);
  assert.equal(run.step, 2);
  const at = run.clock;
  feed(run, face(0.1, { speed: 12 }), 3, true);
  assert.equal(run.step, 2, 'a terceira dica pede subir E descer de novo, depois dela');
  feed(run, face(0.9, { speed: 12 }), 0.5, true);
  assert.equal(run.complete, true);
  assert.ok(run.clock - at >= MIN_STEP);
  // e uma dica cumprida "na hora" (a manobra sai no mesmo instante em que a dica aparece) espera MIN_STEP
  const combo = lessonFor('combo').start();
  feed(combo, face(0.5), 0.2, true);
  combo.onEvent({ type: 'trick', id: 'batida', family: 'batida' });
  assert.equal(combo.step, 0, 'a dica acabou de aparecer');
  feed(combo, face(0.5), MIN_STEP, true);
  assert.equal(combo.step, 1, 'a manobra feita com a dica na tela vale assim que o tempo mínimo passa');
  combo.onEvent({ type: 'trick', id: 'batida', family: 'batida' });
  assert.equal(combo.step, 1, 'duas dicas nunca trocam no mesmo instante');
  assert.equal(run.stars() >= 1, true);
});

test('treinador da primeira onda: as dicas avançam em sequência, só com comando e só com o que acontece depois de cada uma', () => {
  const run = FIRST_WAVE.start();
  // subir sem tocar na tela (a assistência levou) não cumpre
  feed(run, face(0.9), 3, false);
  assert.equal(run.hintIndex(), 0);
  // ficar na base, mesmo comandando, não cumpre a primeira dica (subir)
  feed(run, face(0.1), 1.5, true);
  assert.equal(run.hintIndex(), 0);
  feed(run, face(0.9), 0.3, true);                   // subiu, no comando
  assert.equal(run.hintIndex(), 1);
  // a base de antes não conta para a segunda dica: precisa descer de novo
  feed(run, face(0.9), 1, true);
  assert.equal(run.hintIndex(), 1);
  feed(run, face(0.1), 0.4, true);                   // desceu
  assert.equal(run.hintIndex(), 2);
  feed(run, face(0.5), MIN_STEP + 0.05, true);
  run.onEvent({ type: 'trick', id: 'batida', family: 'batida' });
  assert.equal(run.complete, true);
  assert.equal(run.hint(), null);
});

test('aéreo: depois de concluir, as dicas extras (giro, grab, flip) aparecem e não mudam a conclusão', () => {
  const run = lessonFor('aereo').start();
  feed(run, face(0.2, { speed: 9 }), 1, true);       // 32 km/h
  assert.equal(run.step, 1);
  feed(run, face(0.9), MIN_STEP + 0.05, true); run.onEvent({ type: 'launch' });
  assert.equal(run.step, 2);
  feed(run, { ...face(0.9), phase: 'air' }, MIN_STEP + 0.05, true); run.onEvent({ type: 'land', quality: 0.8 });
  assert.equal(run.complete, true);
  assert.equal(run.stars(), 2, 'pouso limpo: duas estrelas');
  assert.match(run.hint().text, /giro/i);
  feed(run, face(0.5), MIN_STEP + 0.05, true); run.onEvent({ type: 'trick', id: 'aereo-360', family: 'aereo' });
  assert.match(run.hint().text, /Grab/);
  assert.equal(run.stars(), 3);
  feed(run, face(0.5), MIN_STEP + 0.05, true); run.onEvent({ type: 'trick', id: 'aereo-grab', family: 'aereo' });
  assert.match(run.hint().text, /Flip/);
  feed(run, face(0.5), MIN_STEP + 0.05, true); run.onEvent({ type: 'trick', id: 'backflip', family: 'aereo' });
  assert.equal(run.hint(), null);
  assert.equal(run.complete, true); assert.equal(run.step, 3);
});

// ───────────── no jogo: plano de abertura, esquema "Um toque" ─────────────

test('plano de abertura: o cartão do objetivo aparece na hora; a primeira dica só entra (e só conta) quando a câmera chega', () => {
  installStorage(fakeStorage());
  const { game, ui, log } = makeGame();
  game.action('licao', { id: 'linha' });
  const def = lessonFor('linha');
  assert.equal(ui.over, 'dica'); assert.equal(ui.overData.text, def.goalText, 'entra mostrando o objetivo da lição');
  assert.deepEqual(log.camera.at(-1), { mode: 'jogo', opts: { intro: 2.4 } });
  bot(game, 'pump');
  const frame = () => { game.advance(2); game._frame(1 / 60, 1 / 60); };
  for (let i = 0; i < 60 * 2.2; i++) frame();          // 2,2 s: ainda no plano de abertura
  assert.equal(ui.overData.text, def.goalText, 'nenhuma dica por cima do plano de abertura');
  assert.equal(game.run.lesson.clock, 0, 'a lição ainda não começou a contar');
  assert.ok(ui.hud.frame.intro > 0, 'o HUD sabe que a abertura está rolando');
  for (let i = 0; i < 60 * 0.5; i++) frame();          // passou dos 2,4 s
  assert.equal(ui.overData.text, def.steps[0].text, 'a primeira dica entra quando a abertura acaba');
  assert.equal(ui.hud.frame.intro, 0);
  assert.ok(game.run.lesson.clock > 0 && game.run.lesson.clock < 0.5);
  // os controles valem desde o primeiro passo: o robô já moveu a prancha durante a abertura
  assert.ok(game.run.cmdSteps > 240, 'os comandos entraram na onda durante a abertura');
  wave(game, 'pump');
  assert.equal(game._resultData.lesson.done, true);
});

test('treinador da primeira onda: nada na tela durante a abertura; depois, a dica do esquema em uso', () => {
  installStorage(fakeStorage({ settings: { scheme: 'umtoque' } }));
  const { game, ui } = makeGame();
  game.action('surfar');
  assert.equal(ui.over, null, 'sem dica por cima do plano de abertura');
  for (let i = 0; i < 60 * 2.6; i++) { game.advance(2); game._frame(1 / 60, 1 / 60); }
  assert.equal(ui.over, 'dica');
  assert.equal(ui.overData.text, firstWave('umtoque').steps[0].text);
});

test('"Um toque": a prancha que desce e volta sozinha não é comando; segurar o dedo é', () => {
  installStorage(fakeStorage({ settings: { scheme: 'umtoque' } }));
  const { game, input } = makeGame();
  game.action('licao', { id: 'linha' });
  // dedo fora da tela: o esquema manda descer (y negativo) e depois subir de leve até o meio da face
  input.intentValue = { steerX: 0.7, steerY: -0.5, action: false };
  game.advance(120 * 4);
  input.intentValue = { steerX: 0.9, steerY: 0.35, action: false };
  game.advance(120 * 8);
  assert.equal(game.run.cmdSteps, 0, 'nada disso é o jogador');
  assert.equal(game.run.lesson.step, 0);
  assert.equal(game.run.lesson.m.line, 0);
  // dedo segurando: sobe forte
  input.intentValue = { steerX: 0.8, steerY: 0.6, action: false };
  game.advance(120);
  assert.equal(game.run.cmdSteps, 120);
  // toque duplo (volta para a espuma) e segundo dedo também são comando
  input.intentValue = { steerX: -0.8, steerY: 0.2, action: false }; game.advance(10);
  input.intentValue = { steerX: 0.7, steerY: -0.5, action: true }; game.advance(10);
  assert.equal(game.run.cmdSteps, 140);
});

test('módulo de input que informa `active` (há dedo na tela) manda na detecção de comando', () => {
  installStorage(fakeStorage({ settings: { scheme: 'umtoque' } }));
  const { game, input } = makeGame();
  game.action('licao', { id: 'linha' });
  input.active = false;
  input.intentValue = { steerX: 0.8, steerY: 0.6, action: false };
  game.advance(60);
  assert.equal(game.run.cmdSteps, 0);
  input.active = true;
  input.intentValue = { steerX: 0.9, steerY: 0.2, action: false };
  game.advance(60);
  assert.equal(game.run.cmdSteps, 60);
});

test('constantes da regra do comando', () => {
  assert.ok(ENGAGE >= 1 && ENGAGE <= 2.5);
  assert.ok(ENGAGE_EVENT > ENGAGE);
  assert.ok(MIN_STEP >= 0.5, 'QA-05 pede bem mais que 0,05 s entre uma dica e a seguinte');
});
