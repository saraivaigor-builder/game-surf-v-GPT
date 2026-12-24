import test from 'node:test';
import assert from 'node:assert/strict';
import { IntentLog, IntentPlayer, quantizeIntent } from '../../src/app/replay.js';
import { RNG } from '../../src/core/rng.js';

test('log de intents: codifica e decodifica sem perda', () => {
  const rng = new RNG(9), log = new IntentLog(), src = [];
  let cur = { steerX: 0, steerY: 0, action: false };
  for (let i = 0; i < 6000; i++) {
    if (rng.chance(0.3)) cur = { steerX: rng.range(-1, 1), steerY: rng.range(-1, 1), action: rng.chance(0.2) };
    const it = quantizeIntent({ ...cur });
    src.push(it); log.push(it);
  }
  const enc = log.encode();
  const p = new IntentPlayer(enc);
  assert.equal(p.length, 6000);
  const out = {};
  for (let i = 0; i < 6000; i++) { p.next(out); assert.deepEqual({ ...out }, src[i], `passo ${i}`); }
  assert.ok(p.done);
  assert.deepEqual({ ...p.next(out) }, { steerX: 0, steerY: 0, action: false });
  p.rewind(); p.next(out); assert.deepEqual({ ...out }, src[0]);
});

test('log de intents: corridas longas e valores extremos', () => {
  const log = new IntentLog();
  for (let i = 0; i < 70000; i++) log.push({ steerX: -1, steerY: 1, action: true });
  log.push({ steerX: 1, steerY: -1, action: false });
  const p = new IntentPlayer(log.encode());
  assert.equal(p.length, 70001);
  const out = {};
  for (let i = 0; i < 70000; i++) p.next(out);
  assert.deepEqual({ ...out }, { steerX: -1, steerY: 1, action: true });
  p.next(out);
  assert.deepEqual({ ...out }, { steerX: 1, steerY: -1, action: false });
  assert.ok(log.encode().length < 40);
  assert.equal(new IntentPlayer('').length, 0);
});

// ───────────── a onda elástica (física da rodada 3) e o replay ─────────────
// Com assistência, a onda espera o surfista (`state.waveLag`, `ride.wave.lag`) e a espuma empurra de volta
// (`state.rescue`). Nada disso é gravado: o replay só guarda os comandos e a descrição da onda. Estes testes
// provam que isso basta: a reprise e uma segunda reprise ("fantasma") repetem os mesmos eventos, a mesma
// pontuação e o mesmo atraso da onda, passo a passo.
import { buildRide, newWaveMeta } from '../../src/app/setup.js';
import { makeBot } from '../../src/sim/bots.js';
import { fakeStorage, installStorage, makeGame, bot } from './_harness.js';

const PROFILE = { surferId: 'ravi', boardId: 'pranchinha', growth: 0.05, settings: { difficulty: 'iniciante' } };
const metaFor = (beachId, seed, difficulty, rules = 'arcade', over = {}) => newWaveMeta({
  beachId, cond: { size: 'medio', wind: 'sem-vento', tide: 'meia', hour: 'manha', side: 'auto' }, seed, profile: PROFILE, rules, difficulty, ...over,
});
const snap = (ride) => { const s = ride.state; return [s.t, s.s, s.u, s.speed, s.phase, s.balance, s.waveLag, s.rescue, ride.wave.lag, ride.score.points, ride.score.nota ?? null]; };

/** Surfa ao vivo como o jogo faz (comando quantizado, gravado, simulado) e devolve tudo o que aconteceu. */
function live(meta, robot, seed) {
  const ride = buildRide(meta), f = makeBot(robot, { seed }), log = new IntentLog(), it = { steerX: 0, steerY: 0, action: false };
  const events = [], trail = [];
  let maxLag = 0, rescued = 0;
  for (let i = 0; i < 45 * 120 && !ride.done; i++) {
    const src = f(ride.state, ride);
    it.steerX = src.steerX; it.steerY = src.steerY; it.action = src.action;
    quantizeIntent(it); log.push(it); ride.step(it);
    for (const e of ride.drainEvents()) events.push(JSON.stringify(e));
    if (i % 60 === 0) trail.push(snap(ride));
    if (ride.state.waveLag > maxLag) maxLag = ride.state.waveLag;
    if (ride.state.rescue > 0) rescued++;
  }
  return { log: log.encode(), steps: log.length, events, trail, end: snap(ride), maxLag, rescued, points: ride.score.points, nota: ride.score.nota ?? null };
}

/** Reprisa a onda só com a descrição e os comandos gravados. */
function replay(meta, encoded) {
  const ride = buildRide(JSON.parse(JSON.stringify(meta))), p = new IntentPlayer(encoded), it = {};
  const events = [], trail = [];
  for (let i = 0; !p.done; i++) {
    ride.step(p.next(it));
    for (const e of ride.drainEvents()) events.push(JSON.stringify(e));
    if (i % 60 === 0) trail.push(snap(ride));
  }
  return { events, trail, end: snap(ride), points: ride.score.points, nota: ride.score.nota ?? null };
}

test('onda elástica: a reprise e o fantasma repetem os mesmos eventos, a mesma pontuação e o mesmo atraso da onda', () => {
  let waves = 0, withLag = 0, withRescue = 0, withPoints = 0;
  for (const [beachId, robot, difficulty, rules] of [
    ['macumba', 'casual', 'iniciante', 'arcade'], ['macumba', 'lento', 'iniciante', 'arcade'], ['arpoador', 'beginner', 'iniciante', 'arcade'],
    ['itauna', 'variado', 'iniciante', 'competitivo'], ['maresias', 'zigzag', 'intermediario', 'arcade'], ['bode', 'tube', 'intermediario', 'competitivo'],
    ['itamambuca', 'excelente', 'avancado', 'competitivo'], ['prainha', 'idle', 'iniciante', 'arcade'], ['macumba', 'straight', 'iniciante', 'arcade'],
  ]) {
    for (const seed of [11, 202, 3003]) {
      const meta = metaFor(beachId, seed, difficulty, rules);
      const a = live(meta, robot, seed), b = replay(meta, a.log), c = replay(meta, a.log);
      const label = `${beachId}/${robot}/${difficulty}/${seed}`;
      assert.equal(b.events.length, a.events.length, `${label}: número de eventos`);
      assert.deepEqual(b.events, a.events, `${label}: eventos da reprise`);
      assert.deepEqual(c.events, a.events, `${label}: eventos do fantasma`);
      assert.deepEqual(b.trail, a.trail, `${label}: estado ao longo da onda (posição, velocidade, atraso da onda, janela da espuma)`);
      assert.deepEqual(b.end, a.end, `${label}: estado final`);
      assert.deepEqual(c.end, a.end);
      assert.equal(b.points, a.points); assert.equal(b.nota, a.nota);
      waves++; if (a.maxLag > 0.05) withLag++; if (a.rescued > 0) withRescue++; if (a.points > 0) withPoints++;
    }
  }
  // o teste só vale se a onda elástica entrou em ação de verdade em parte das ondas
  assert.ok(withLag >= 5, `ondas em que a onda esperou o surfista: ${withLag} de ${waves}`);
  assert.ok(withRescue >= 1, `ondas em que a espuma empurrou de volta: ${withRescue} de ${waves}`);
  assert.ok(withPoints >= 8, `ondas com pontos: ${withPoints} de ${waves}`);
});

test('onda elástica: reprise que começa no meio (melhor momento) chega ao mesmo estado da partida', () => {
  // uma onda em que a onda esperou o surfista de verdade (o robô lento, no Iniciante)
  let meta = null, a = null;
  for (let seed = 1; seed <= 40 && !(a && a.maxLag > 0.05); seed++) { meta = metaFor('macumba', seed, 'iniciante'); a = live(meta, 'lento', seed); }
  assert.ok(a.maxLag > 0.05, 'a onda esperou o surfista nesta onda');
  // avança sem desenhar até o passo N (como o replay de fundo do resultado) e compara com a partida no mesmo passo
  const ride = buildRide(meta), p = new IntentPlayer(a.log), it = {};
  for (let i = 0; i < a.steps; i++) {
    ride.step(p.next(it)); ride.drainEvents();
    if (i % 60 === 0) assert.deepEqual(snap(ride), a.trail[i / 60], `passo ${i}`);
  }
  assert.deepEqual(snap(ride), a.end);
});

test('onda com roteiro (lição do floater): a descrição salva refaz a mesma onda no replay', () => {
  const script = ['parede', 'fechada', 'parede', 'fechada', 'parede', 'fechada'];
  const meta = metaFor('conceicao', 1505, 'iniciante', 'arcade', { script });
  const a = live(meta, 'floater', 1), b = replay(meta, a.log);
  assert.deepEqual(b.events, a.events);
  assert.deepEqual(b.end, a.end);
  assert.ok(a.events.some((e) => e.includes('"floaterIn"')));
  // sem o roteiro na descrição seria outra onda
  const { script: _drop, ...plain } = meta;
  assert.notDeepEqual(replay(plain, a.log).events, a.events);
});

test('no jogo: a onda surfada e o replay dela (resultado e tela de recordes) dão os mesmos eventos e o mesmo placar', () => {
  for (const [difficulty, robot] of [['iniciante', 'casual'], ['iniciante', 'variado'], ['intermediario', 'excelente']]) {
    installStorage(fakeStorage({ settings: { difficulty }, seen: { coach: true } }));
    const { game, view, profile } = makeGame();
    const seen = [];
    view.onEvent = (ev) => { if (game.run && game.run.kind !== 'showcase') seen.push(JSON.stringify(ev)); };
    game.action('surfar');
    bot(game, robot);
    let lag = 0, endState = null;
    for (let i = 0; i < 90 * 120 && game.state === 'surf'; i++) {
      const run = game.run;
      game.advance(1);
      lag = run.ride.state.waveLag; endState = snap(run.ride);
    }
    game.autopilot = null;
    const r = game._resultData, liveEvents = seen.splice(0);
    assert.ok(r && liveEvents.length > 3);
    // replay de fundo do resultado: mesma onda, do melhor momento em diante → o fim é idêntico
    assert.equal(game.run.kind, 'replay');
    game.advance(60 * 120);
    assert.equal(game.run.kind, 'replay');
    // replay completo, aberto pelo jogador
    game.action('replay');
    assert.equal(game.state, 'replay');
    seen.length = 0;
    game.advance(60 * 120);
    assert.deepEqual(seen, liveEvents, `${difficulty}/${robot}: eventos do replay iguais aos da onda`);
    assert.equal(game.run.ride.score.points, r.wave.points, 'mesma pontuação');
    assert.equal(game.run.ride.state.waveLag, lag, 'o mesmo atraso da onda');
    assert.deepEqual(snap(game.run.ride), endState, 'o mesmo estado final');
    game.action('replay-sair');
    assert.equal(game.state, 'resultado');
    // e a melhor onda salva no perfil reprisa igual numa sessão nova
    if (r.wave.points > 0) {
      const saved = profile.bestWaves[0];
      assert.deepEqual(replay(saved.replay.meta, saved.replay.log).points, r.wave.points);
    }
  }
});
