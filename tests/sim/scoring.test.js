// MARÉ ALTA — testes do placar (docs/MANOBRAS-E-PONTUACAO.md). Rodar: node --test "tests/sim/*.test.js"
// Unidade (Scoring com manobras sintéticas) + integração (Ride com bots).

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWaveSpec } from '../../src/sim/wave.js';
import { Ride, DT } from '../../src/sim/ride.js';
import { makeBot } from '../../src/sim/bots.js';
import { PEAKS } from '../../src/sim/constants.js';
import { Scoring, SC } from '../../src/sim/scoring.js';
import { TRICKS } from '../../src/sim/tricks.js';

const FACE = { phase: 'face', covered: false, speed: 7, t: 0 };

/** Placar solto, com a fila de eventos à mão. */
function board(o = {}) {
  const events = [];
  const sc = new Scoring({ seed: 7, assist: 0.5, c: 5, ...o, emit: (e) => events.push(e) });
  return { sc, S: sc.score, events, of: (t) => events.filter((e) => e.type === t) };
}
/** Manobra sintética, como sairia do reconhecedor. */
function trick(id, o = {}) {
  const d = TRICKS[id];
  return { id, key: id, name: d.name, family: d.family, base: d.base, diff: d.diff, solo: !!d.solo, t: 0, quality: 0.8, crit: 1, H: 2, setup: 1, ...o };
}
/** Deixa o relógio do combo correr `sec` segundos com o surfista na face. */
function wait(sc, sec) { for (let i = 0; i < Math.round(sec / DT); i++) sc.step(FACE, DT); }

function run({ bot, peak = 'dev', seed = 1, assist = 0.65, maxTime = 70, botOpts }) {
  const ride = new Ride({ wave: makeWaveSpec(PEAKS[peak], seed), seed, assist });
  const b = typeof bot === 'function' ? bot : makeBot(bot, botOpts ?? (bot === 'random' ? { seed } : undefined));
  const events = [];
  let n = 0;
  while (!ride.done && n++ < maxTime / DT) { ride.step(b(ride.state)); for (const e of ride.drainEvents()) events.push(e); }
  return { ride, events, S: ride.score, of: (t) => events.filter((e) => e.type === t) };
}

// ───────────────────────────── fórmula ─────────────────────────────

test('P1. pontos = base · Q · T · C · R, em múltiplos de 10; Q = 0,35 + 0,65·q^1,3; T = √(H/2) limitado', () => {
  const { sc, S, of } = board();
  sc.add(trick('batida', { quality: 1, crit: 1, H: 2 }), 1);
  assert.equal(S.tricks[0].points, 520, 'qualidade 1, onda de 2 m, crítico 1, primeira vez = a base');
  sc.add(trick('snap', { quality: 0, crit: 1, H: 2 }), 1);
  assert.equal(S.tricks[1].points, 160, 'qualidade 0 paga 35% da base (460 · 0,35 = 161 → 160)');
  sc.add(trick('rasgada', { quality: 1, crit: 1.35, H: 8 }), 1);
  assert.equal(S.tricks[2].points, Math.round(420 * 1.45 * 1.35 / 10) * 10, 'T tem teto 1,45; C entra inteiro');
  sc.add(trick('carve', { quality: 1, crit: 0.8, H: 0.5 }), 1);
  assert.equal(S.tricks[3].points, Math.round(360 * 0.75 * 0.8 / 10) * 10, 'T tem piso 0,75');
  for (const e of of('trick')) assert.equal(e.points % 10, 0);
  assert.deepEqual(SC.REPEAT, [1, 0.7, 0.45, 0.25, 0.1]);
});

test('P2. repetição: a mesma manobra vale 1 · 0,7 · 0,45 · 0,25 · 0,1 · 0,1…', () => {
  const { sc, S } = board();
  for (let i = 0; i < 7; i++) sc.add(trick('aereo', { quality: 1 }), i);
  assert.deepEqual(S.tricks.map((t) => t.repeat), [1, 0.7, 0.45, 0.25, 0.1, 0.1, 0.1]);
  assert.deepEqual(S.tricks.map((t) => t.points), [700, 490, 320, 180, 70, 70, 70].map((p) => Math.round(p / 10) * 10));
  // tubo raso e tubo profundo repetem juntos (entra-e-sai não rende)
  const b = board();
  b.sc.add(trick('tubo', { key: 'tubo' }), 1); b.sc.add(trick('tubo-profundo', { key: 'tubo' }), 2);
  assert.equal(b.S.tricks[1].repeat, 0.7);
});

test('P3. oito aéreos iguais valem menos do que três manobras diferentes da mesma qualidade (pontos e nota)', () => {
  const same = board(), mixed = board();
  for (let i = 0; i < 8; i++) same.sc.add(trick('aereo', { quality: 0.8 }), i * 0.5);
  for (const id of ['aereo', 'batida', 'cutback']) mixed.sc.add(trick(id, { quality: 0.8 }), 1);
  same.sc.finish(10, 'closed', false); mixed.sc.finish(10, 'closed', false);
  assert.ok(same.S.points < mixed.S.points, `8 iguais ${same.S.points} < 3 diferentes ${mixed.S.points}`);
  assert.ok(same.S.nota < mixed.S.nota, `nota: 8 iguais ${same.S.nota} < 3 diferentes ${mixed.S.nota}`);
});

// ───────────────────────────── combo ─────────────────────────────

test('P4. combo: multiplicador por família diferente, cavada prepara mas não conta, janela de 3,4 s', () => {
  const { sc, S, of } = board();
  sc.add(trick('cavada'), 0);
  assert.equal(S.chain, 0, 'cavada não conta na cadeia'); assert.equal(S.mult, 1);
  sc.add(trick('batida'), 0.5);
  assert.equal(S.chain, 1); assert.equal(S.mult, 1); assert.equal(S.comboTime, 1);
  sc.add(trick('reentry'), 1);
  assert.equal(S.mult, 1, 'batida e reentrada são da mesma família');
  sc.add(trick('aereo'), 1.5); sc.add(trick('cutback'), 2);
  assert.equal(S.chain, 4); assert.equal(S.mult, 1 + SC.MULT_STEP * 2, 'três famílias');
  assert.equal(S.points, 0, 'nada entra no placar antes de fechar');
  const pending = S.pending;
  wait(sc, 1.0);
  assert.ok(S.comboTime > 0.6 && S.comboTime < 0.8, `comboTime decai (${S.comboTime})`);
  wait(sc, SC.COMBO_WINDOW);
  assert.equal(S.points, Math.round(pending * 2), 'fechou: pendente × multiplicador');
  assert.equal(S.pending, 0); assert.equal(S.chain, 0); assert.equal(S.mult, 1); assert.equal(S.comboTime, 0);
  const c = of('combo');
  assert.equal(c.length, 1); assert.equal(c[0].banked, true); assert.equal(c[0].count, 4); assert.equal(c[0].mult, 2); assert.equal(c[0].points, S.points);
  // teto do multiplicador
  const b = board();
  for (const id of ['batida', 'rasgada', 'snap', 'carve', 'cutback', 'floater', 'tubo', 'aereo']) b.sc.add(trick(id), 0);
  assert.equal(b.S.mult, 1 + SC.MULT_STEP * 7 > SC.MULT_MAX ? SC.MULT_MAX : 1 + SC.MULT_STEP * 7);
  assert.ok(b.S.mult <= SC.MULT_MAX);
});

test('P5. no ar, no tubo e no floater o relógio do combo para', () => {
  const { sc, S } = board();
  sc.add(trick('batida'), 0);
  for (const st of [{ phase: 'air', covered: false, speed: 6, t: 0 }, { phase: 'floater', covered: false, speed: 6, t: 0 }, { phase: 'face', covered: true, speed: 6, t: 0 }]) {
    for (let i = 0; i < 6 / DT; i++) sc.step(st, DT);
    assert.equal(S.comboTime, 1, `relógio parado em ${st.phase}${st.covered ? ' (tubo)' : ''}`);
    assert.ok(S.pending > 0);
  }
});

test('P6. queda com combo aberto: perde o aberto, mantém o fechado; no Iniciante salva metade', () => {
  const { sc, S, of } = board({ assist: 0.5 });
  sc.add(trick('batida'), 0);
  wait(sc, SC.COMBO_WINDOW + 0.1);
  const banked = S.points;
  assert.ok(banked > 0);
  sc.add(trick('aereo-360'), 5); sc.add(trick('cutback'), 6);
  const open = Math.round(S.pending * S.mult);
  sc.wipeout(6.5);
  assert.equal(S.points, banked, 'o que já tinha fechado fica');
  assert.equal(S.pending, 0);
  const lost = of('combo').filter((e) => !e.banked);
  assert.equal(lost.length, 1); assert.equal(lost[0].points, open);
  sc.finish(8, 'wipeout', false);
  assert.equal(S.points, banked);
  // Iniciante (assist ≥ 0,9): salva metade
  const b = board({ assist: 1 });
  b.sc.add(trick('aereo-360'), 1);
  const o2 = Math.round(b.S.pending * b.S.mult);
  b.sc.wipeout(2);
  assert.equal(b.S.points, Math.round(o2 * SC.SAVE_FRAC));
  // Intermediário (assist ≥ 0,6): salva um quarto; Avançado (0,3) não salva nada
  const m = board({ assist: 0.65 });
  m.sc.add(trick('aereo-360'), 1);
  const o3 = Math.round(m.S.pending * m.S.mult);
  m.sc.wipeout(2);
  assert.equal(m.S.points, Math.round(o3 * SC.SAVE_FRAC_MID));
  assert.ok(m.S.points > 0 && m.S.points < o3 / 2);
  const a = board({ assist: 0.3 });
  a.sc.add(trick('aereo-360'), 1);
  a.sc.wipeout(2);
  assert.equal(a.S.points, 0);
});

test('P7. onda terminada em pé fecha o combo aberto; kickout limpo dá +10%; queda derruba a nota em 10%', () => {
  const a = board(); a.sc.add(trick('batida', { quality: 1 }), 1); a.sc.finish(2, 'closed', false);
  assert.equal(a.S.points, 520);
  const k = board(); k.sc.add(trick('batida', { quality: 1 }), 1); k.sc.finish(2, 'kickout', true);
  assert.equal(k.S.points, 572);
  assert.equal(k.of('bonus').length, 1);
  // mesma onda, uma termina em queda (com tudo já fechado): mesmos pontos, nota menor
  const up = board(), down = board();
  for (const b of [up, down]) { for (const id of ['batida', 'aereo', 'cutback']) b.sc.add(trick(id), 1); wait(b.sc, SC.COMBO_WINDOW + 0.1); }
  down.sc.wipeout(9);
  up.sc.finish(10, 'closed', false); down.sc.finish(10, 'wipeout', false);
  assert.equal(up.S.points, down.S.points);
  assert.ok(down.sc.raw < up.sc.raw * 0.91 && down.sc.raw > up.sc.raw * 0.89, 'bruto × 0,9 na onda terminada em queda');
});

// ───────────────────────────── nota e juízes ─────────────────────────────

test('P8. juízes: cinco notas, caem a maior e a menor, vale a média das três do meio; só aparecem no fim', () => {
  const { sc, S } = board();
  for (const id of ['batida', 'aereo', 'cutback', 'floater']) sc.add(trick(id), 1);
  assert.equal(S.judges, null, 'durante a onda não há juízes');
  assert.ok(S.nota > 0 && S.nota < 10);
  sc.finish(10, 'closed', false);
  assert.equal(S.judges.length, 5);
  for (const j of S.judges) { assert.ok(j >= 0 && j <= 10); assert.equal(Math.round(j * 10) / 10, j, 'arredondada a 0,1'); }
  const s = [...S.judges].sort((x, y) => x - y);
  assert.equal(S.nota, Math.round(((s[1] + s[2] + s[3]) / 3) * 100) / 100);
  assert.ok(Math.max(...S.judges) - Math.min(...S.judges) <= 2 * SC.JUDGE_NOISE + 0.11, 'ruído dentro de ±0,35');
});

test('P9. nota: variedade e ligação somam; repetir a mesma manobra rende cada vez menos; sempre em [0, 10]', () => {
  const one = board(); one.sc.add(trick('batida'), 1);
  const two = board(); two.sc.add(trick('batida'), 1); two.sc.add(trick('batida'), 2);
  const three = board(); for (let i = 0; i < 3; i++) three.sc.add(trick('batida'), i);
  assert.ok(two.S.nota > one.S.nota && three.S.nota > two.S.nota);
  assert.ok(three.S.nota - two.S.nota < two.S.nota - one.S.nota, 'a terceira batida acrescenta menos do que a segunda');
  const many = board();
  for (let i = 0; i < 40; i++) for (const id of ['aereo-720', 'backflip', 'tubo-profundo', 'roundhouse', 'layback']) many.sc.add(trick(id, { quality: 1, crit: 1.35, H: 4 }), i);
  many.sc.finish(99, 'kickout', true);
  assert.ok(many.S.nota <= 10 && many.S.nota > 9.5);
  for (const j of many.S.judges) assert.ok(j <= 10);
  const none = board(); none.sc.finish(5, 'closed', false);
  assert.ok(none.S.nota >= 0 && none.S.nota <= 0.5, 'onda sem manobra: nota entre 0 e 0,5');
});

test('P10. em toda onda de todo bot a nota fica em [0, 10] e ride.score tem o formato do contrato', () => {
  const keys = ['chain', 'comboTime', 'judges', 'mult', 'nota', 'pending', 'points', 'tricks'];
  for (const bot of ['idle', 'straight', 'random', 'zigzag', 'beginner', 'pump', 'bottomLip', 'aerial', 'cutback', 'tube', 'floater', 'variado', 'excelente']) {
    for (const seed of [1, 2]) {
      const ride = new Ride({ wave: makeWaveSpec(PEAKS.dev, seed), seed, assist: 0.65 });
      const b = makeBot(bot, bot === 'random' ? { seed } : undefined);
      const S = ride.score;
      let n = 0;
      while (!ride.done && n++ < 70 / DT) {
        ride.step(b(ride.state)); ride.drainEvents();
        assert.equal(ride.score, S, 'ride.score é sempre o mesmo objeto');
        if (n % 40 === 0) {
          assert.ok(S.nota >= 0 && S.nota <= 10, `${bot}: nota corrente ${S.nota}`);
          assert.ok(S.comboTime >= 0 && S.comboTime <= 1); assert.ok(S.mult >= 1 && S.mult <= SC.MULT_MAX);
          assert.ok(S.points >= 0 && S.pending >= 0 && S.chain >= 0);
          if (!ride.done) assert.equal(S.judges, null);
        }
      }
      assert.deepEqual(Object.keys(S).sort(), keys);
      assert.ok(S.nota >= 0 && S.nota <= 10, `${bot}/${seed}: nota final ${S.nota}`);
      assert.equal(S.judges.length, 5);
      assert.equal(S.pending, 0, 'nada fica pendente depois do fim');
      for (const t of S.tricks) for (const k of ['id', 'name', 'family', 't', 'points', 'quality', 'crit', 'repeat']) assert.ok(t[k] !== undefined, `trick.${k}`);
    }
  }
});

test('P11. determinismo: mesma semente + mesmos comandos = mesmos pontos, mesma nota, mesmos juízes, mesmas manobras', () => {
  for (const bot of ['variado', 'excelente', 'bottomLip', 'aerial']) {
    const a = run({ bot, seed: 5 }), b = run({ bot, seed: 5 });
    assert.equal(a.S.points, b.S.points); assert.equal(a.S.nota, b.S.nota);
    assert.deepEqual(a.S.judges, b.S.judges);
    assert.deepEqual(a.S.tricks, b.S.tricks);
    assert.deepEqual(a.of('trick'), b.of('trick')); assert.deepEqual(a.of('combo'), b.of('combo'));
  }
  // os juízes saem da semente da onda: outra semente, outro ruído
  const x = board({ seed: 1 }), y = board({ seed: 2 });
  for (const b of [x, y]) { for (const id of ['batida', 'aereo', 'cutback']) b.sc.add(trick(id), 1); b.sc.finish(9, 'closed', false); }
  assert.notDeepEqual(x.S.judges, y.S.judges);
});

test('P12. o placar bate com os eventos: soma dos combos fechados + bônus (+ metade salva) = pontos', () => {
  for (const [bot, assist] of [['variado', 0.65], ['excelente', 0.3], ['bottomLip', 0.65], ['aerial', 1], ['beginner', 1]]) {
    for (const seed of [1, 2, 3, 4]) {
      const r = run({ bot, seed, assist });
      let sum = 0;
      for (const e of r.of('combo')) sum += e.banked ? e.points : (e.saved || 0);
      for (const e of r.of('bonus')) sum += e.points;
      // cavadas e manobras sujas sozinhas fecham sem anúncio: entram no placar sem evento `combo`
      assert.ok(r.S.points >= sum, `${bot}/${seed}: placar ${r.S.points} ≥ eventos ${sum}`);
      const silent = r.S.tricks.filter((t) => t.solo || t.dirty).reduce((a, t) => a + t.points, 0);
      assert.ok(r.S.points - sum <= silent * SC.MULT_MAX + 1, `${bot}/${seed}: diferença ${r.S.points - sum} explicada por cavadas soltas (${silent})`);
      const last = r.events[r.events.length - 1];
      assert.equal(last.type, 'end', '`end` é o último evento, depois do fechamento do placar');
    }
  }
});

test('P13. coerência dos juízes: uma manobra só não passa de 5,5 e duas não passam de 7 — nota alta pede onda surfada', () => {
  const big = { quality: 1, crit: 1.35, H: 4 };
  const one = board(); one.sc.add(trick('backflip', big), 1);
  assert.ok(one.S.nota <= SC.NOTA_CAP[1]);
  one.sc.finish(6, 'foam', false);
  assert.ok(one.S.nota <= SC.NOTA_CAP[1], `uma manobra: ${one.S.nota}`);
  for (const j of one.S.judges) assert.ok(j <= SC.NOTA_CAP[1], `juiz ${j}`);
  const two = board(); two.sc.add(trick('backflip', big), 1); two.sc.add(trick('tubo-profundo', big), 4);
  two.sc.finish(8, 'closed', true);
  assert.ok(two.S.nota <= SC.NOTA_CAP[2] && two.S.nota > SC.NOTA_CAP[1], `duas manobras: ${two.S.nota}`);
  for (const j of two.S.judges) assert.ok(j <= SC.NOTA_CAP[2]);
  const three = board(); for (const id of ['backflip', 'tubo-profundo', 'roundhouse']) three.sc.add(trick(id, big), 1);
  three.sc.finish(12, 'closed', true);
  assert.ok(three.S.nota > 7, `três manobras grandes e diferentes passam de 7: ${three.S.nota}`);
  assert.ok(SC.NOTA_CAP[2] <= 7 && SC.NOTA_CAP[1] < SC.NOTA_CAP[2]);
});

