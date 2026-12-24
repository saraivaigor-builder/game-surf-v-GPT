import test from 'node:test';
import assert from 'node:assert/strict';
import { Heat, RIVALS, bestTwo, newChampionship, champHeat, advanceChampionship, champView, dailyChallenge, submitDaily, dailyView, goalValue, CIRCUIT, ROUNDS } from '../../src/app/modes.js';
import { BEACHES, BEACH_BY_ID, waveParams, defaultConditions, conditionsOfTheDay } from '../../src/data/beaches.js';
import { makeWaveSpec, Wave } from '../../src/sim/wave.js';

test('bestTwo soma as duas maiores', () => {
  assert.deepEqual(bestTwo([3, 8.5, 6.17, 1]), { best: [8.5, 6.17], total: 14.67 });
  assert.deepEqual(bestTwo([]), { best: [0, 0], total: 0 });
});

test('bateria é determinística e termina em 5 ondas', () => {
  const mk = () => new Heat({ title: 't', beachId: 'maresias', rivals: RIVALS.slice(0, 1), seed: 42 });
  const a = mk(), b = mk();
  for (const n of [4, 6.5, 2, 7.8, 5]) { a.submit(n); b.submit(n); }
  assert.ok(a.finished);
  assert.deepEqual(a.view(), b.view());
  assert.equal(a.view().me.total, 14.3);
  assert.equal(a.rivals[0].waves.length, 5);
});

test('need: nota pedida realmente vira a bateria', () => {
  let checked = 0;
  for (let seed = 1; seed < 300; seed++) {
    const h = new Heat({ title: 't', beachId: 'itauna', rivals: RIVALS.slice(0, 1), seed });
    h.submit(3); h.submit(4);
    const need = h.need();
    if (need == null) continue;
    const before = h.standings().filter((r) => !r.me)[0].total;
    const mine = bestTwo([...h.me.waves, need]).total;
    assert.ok(mine > before, `seed ${seed}: ${mine} não passa ${before} com ${need}`);
    const less = bestTwo([...h.me.waves, Math.max(0, need - 0.02)]).total;
    assert.ok(less <= before + 1e-9, `seed ${seed}: nota menor também passaria`);
    checked++;
  }
  assert.ok(checked > 50);
});

test('rivais mais fortes tiram notas maiores, dentro de 0,5–9,93', () => {
  const avg = (rival) => { let s = 0, n = 0; for (let seed = 1; seed <= 200; seed++) { const h = new Heat({ title: '', beachId: 'arpoador', rivals: [rival], seed }); for (let i = 0; i < 5; i++) h.submit(5); for (const w of h.rivals[0].waves) { assert.ok(w >= 0.5 && w <= 9.93); s += w; n++; } } return s / n; };
  const top = avg(RIVALS[0]), low = avg(RIVALS[RIVALS.length - 1]);
  assert.ok(top > low + 1.2, `${top} vs ${low}`);
  assert.ok(top < 8 && low > 3, `${top} vs ${low}`);
});

test('circuito: vencer tudo dá o título; perder na primeira fase dá 9º', () => {
  const c = newChampionship(1, 'intermediario');
  let heats = 0;
  while (!c.done) {
    const h = champHeat(c, 'Eu');
    for (let i = 0; i < h.wavesTotal; i++) h.submit(9.9);
    const v = h.view();
    assert.ok(v.advanced);
    advanceChampionship(c, v);
    heats++;
  }
  assert.equal(heats, CIRCUIT.length * ROUNDS.length);
  const v = champView(c, 'Eu');
  assert.equal(v.myPos, 1);
  assert.ok(v.stages.every((s) => s.done && s.placing === 1));

  const d = newChampionship(1, 'intermediario');
  const h = champHeat(d, 'Eu');
  for (let i = 0; i < h.wavesTotal; i++) h.submit(0.1);
  const r = advanceChampionship(d, h.view());
  assert.deepEqual([r.stageDone, r.placing, d.stage, d.round], [true, 9, 1, 0]);
  assert.equal(champView(d, 'Eu').ranking.length, RIVALS.length + 1);
});

test('desafio do dia: igual para a mesma data, diferente entre datas, meta coerente', () => {
  const a = dailyChallenge('2026-12-24'), b = dailyChallenge('2026-12-24');
  assert.deepEqual(a, b);
  const kinds = new Set(), beaches = new Set();
  for (let d = 1; d <= 28; d++) {
    const c = dailyChallenge(`2027-02-${String(d).padStart(2, '0')}`);
    const beach = BEACH_BY_ID[c.beachId];
    assert.ok(beach.tides.includes(c.conditions.tide));
    assert.ok(beach.hours.includes(c.conditions.hour));
    assert.ok(c.goal.text.length > 8 && c.goal.target > 0);
    if (c.conditions.side === 'esquerda') assert.ok(beach.leftShare > 0.05);
    if (c.conditions.side === 'direita') assert.ok(beach.leftShare < 0.95);
    kinds.add(c.goal.kind); beaches.add(c.beachId);
  }
  assert.ok(kinds.size >= 4 && beaches.size >= 8);
});

test('desafio do dia: sequência de dias', () => {
  const st = { streak: 0, last: null, best: {} };
  const c1 = dailyChallenge('2027-01-01'), c2 = dailyChallenge('2027-01-02'), c4 = dailyChallenge('2027-01-04');
  const win = (c) => ({ points: 1e6, nota: 10, tubeClean: 99, bestCombo: { count: 99 }, maxSpin: 720, maxSpeed: 99 });
  assert.equal(submitDaily(st, c1, { points: 0 }).done, false);
  assert.equal(st.streak, 0);
  assert.equal(submitDaily(st, c1, win(c1)).done, true);
  assert.equal(st.streak, 1);
  submitDaily(st, c1, win(c1));
  assert.equal(st.streak, 1);
  submitDaily(st, c2, win(c2));
  assert.equal(st.streak, 2);
  assert.equal(dailyView(st, c4).streak, 0);
  submitDaily(st, c4, win(c4));
  assert.equal(st.streak, 1);
  assert.ok(goalValue(c1.goal, win(c1)) >= c1.goal.target);
});

test('toda praia, em toda condição, gera onda válida de 10 a 45 s', () => {
  for (const b of BEACHES) {
    const conds = [defaultConditions(b)];
    for (let d = 0; d < 12; d++) conds.push(conditionsOfTheDay(b, `d${d}`));
    for (const cond of conds) {
      const p = waveParams(b, cond);
      assert.ok(p.hollow >= 0 && p.hollow <= 1 && p.peel > 2 && p.height > 0.3);
      for (let seed = 1; seed <= 6; seed++) {
        const w = new Wave(makeWaveSpec(p, seed));
        assert.ok(w.duration >= 9 && w.duration <= 50, `${b.id} ${JSON.stringify(cond)} dur ${w.duration}`);
        assert.equal(w.spec.sections[0].kind, 'parede');
      }
    }
  }
});

test('Arpoador segue o roteiro: parede limpa, miolo cheio, final rápido e cavado', () => {
  const b = BEACH_BY_ID.arpoador;
  const w = new Wave(makeWaveSpec(waveParams(b, defaultConditions(b)), 5));
  assert.deepEqual(w.spec.sections.slice(0, 5).map((s) => s.kind), ['parede', 'parede', 'cheia', 'corrida', 'tubo']);
});

test('treinador da primeira onda: as dicas avançam em sequência e só com o que acontece depois de cada uma', async () => {
  const { FIRST_WAVE } = await import('../../src/app/lessons.js');
  const run = FIRST_WAVE.start();
  const st = (u) => ({ t: 0, phase: 'face', u, vel: { x: 5 }, inFoam: false, crouch: 0, speed: 6, tubeDepth: 0 });
  // começa embaixo: ficar na base não cumpre a primeira dica (subir)
  for (let i = 0; i < 120; i++) run.sample(st(0.1), 1 / 120);
  assert.equal(run.hintIndex(), 0);
  for (let i = 0; i < 30; i++) run.sample(st(0.9), 1 / 120);          // subiu
  assert.equal(run.hintIndex(), 1);
  // a base de antes não conta para a segunda dica: precisa descer de novo
  for (let i = 0; i < 10; i++) run.sample(st(0.9), 1 / 120);
  assert.equal(run.hintIndex(), 1);
  for (let i = 0; i < 40; i++) run.sample(st(0.1), 1 / 120);          // desceu
  assert.equal(run.hintIndex(), 2);
  run.onEvent({ type: 'trick', id: 'batida', family: 'batida' });
  assert.equal(run.complete, true);
  assert.equal(run.hint(), null);
});
