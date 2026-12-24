import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Heat, RIVALS, bestTwo, newChampionship, champHeat, advanceChampionship, champView, dailyChallenge, submitDaily, dailyView, goalValue, CIRCUIT, ROUNDS,
  sanitizeChampionship, sanitizeDaily, newDaily, dayText, isDayKey,
} from '../../src/app/modes.js';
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

// O treinador da primeira onda e as lições estão em tests/app/lessons.test.js.

// ───────────── bateria: o app manda o dado pronto (QA-11, QA-12) ─────────────

/** Bateria de um rival em que o jogador está atrás depois de `mine` e o rival fez o que o sorteio deu. */
const heatWith = (seed, mine, o = {}) => { const h = new Heat({ title: 't', beachId: 'itauna', rivals: RIVALS.slice(0, o.rivals || 1), advance: o.advance || 1, seed }); for (const n of mine) h.submit(n); return h; };

test('QA-11: quem está atrás nunca recebe "na frente": need só é nulo dentro da zona de classificação', () => {
  let behind = 0, over10 = 0, ahead = 0;
  for (let seed = 1; seed <= 400; seed++) {
    for (const mine of [[0.1], [0.1, 0.2], [0.1, 0.2, 0.1, 0.3], [9.5, 9.8], [0, 0, 0, 0, 0], [9.9, 9.9, 9.9, 9.9, 9.9]]) {
      const h = heatWith(seed, mine);
      const v = h.view(), rows = h.standings(), me = rows.find((r) => r.me);
      assert.equal(v.ahead, me.pos === 1, `seed ${seed}`);
      assert.equal(v.need == null, v.ahead, `seed ${seed} ${mine}: need ${v.need} na posição ${me.pos}`);
      assert.equal(h.need(), v.need);
      if (!v.ahead) {
        behind++;
        assert.ok(v.need > 0 && v.missing > 0);
        assert.doesNotMatch(v.statusText, /na frente|venceu|avançou/i, `seed ${seed}: "${v.statusText}"`);
        assert.notEqual(v.hudLabel, 'Na frente');
        if (v.need > 10) { over10++; assert.doesNotMatch(v.statusText, /^Precisa de/, 'nota impossível não é pedida como se fosse possível'); }
        if (v.finished) { assert.equal(v.canTurn, false); assert.match(v.statusText, /terminou em 2º lugar\. Faltaram \d+,\d\d\./); assert.equal(v.advanced, false); }
      } else {
        ahead++;
        assert.equal(v.canTurn, true); assert.equal(v.missing, 0);
        assert.match(v.statusText, v.finished ? /venceu a bateria/ : /na frente/);
      }
    }
  }
  assert.ok(behind > 300 && over10 > 50 && ahead > 300, `atrás ${behind}, acima de 10: ${over10}, na frente ${ahead}`);
});

test('QA-12: a linha de ondas restantes nunca diz "Faltam 0 ondas"', () => {
  const h = heatWith(7, []);
  const texts = [];
  for (let i = 0; i < 5; i++) { texts.push(h.view().wavesText); h.submit(5); }
  texts.push(h.view().wavesText);
  assert.deepEqual(texts, ['Faltam 5 ondas.', 'Faltam 4 ondas.', 'Faltam 3 ondas.', 'Faltam 2 ondas.', 'Falta 1 onda.', 'Bateria encerrada.']);
  assert.equal(heatWith(7, []).view().statusText, 'Valem as duas melhores ondas.');
  assert.equal(heatWith(7, []).view().hudLabel, 'Valem');
});

test('bateria: cada situação tem um texto e um rótulo de HUD coerentes com o placar', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    for (const mine of [[0.1], [4], [0.1, 0.1, 0.1, 0.1], [3, 3, 3], [8, 8]]) {
      const h = heatWith(seed, mine), v = h.view();
      seen.add(v.hudLabel);
      const rival = h.standings().find((r) => !r.me).total;
      switch (v.hudLabel) {
        case 'Na frente': assert.ok(v.me.total >= rival); assert.equal(v.hudValue, ''); break;
        case 'Precisa de':
          assert.ok(v.need <= 10); assert.match(v.statusText, /^Precisa de \d,\d\d para virar\.$/);
          assert.equal(v.hudValue, v.statusText.match(/\d,\d\d/)[0]);
          assert.ok(bestTwo([...h.me.waves, v.need]).total > rival, 'a nota pedida vira');
          break;
        case 'Duas somando':
          assert.ok(v.need > 10 && v.wavesLeft >= 2 && v.needSum <= 20 && v.needSum > rival);
          assert.match(v.statusText, /Uma onda não basta: você precisa de duas somando \d+,\d\d\./);
          break;
        case 'Sem virada':
          assert.ok(v.need > 10 && v.canTurn === false && (v.wavesLeft < 2 || rival + 0.01 > 20));
          assert.equal(v.statusText, 'Não dá mais para virar esta bateria.');
          break;
        default: assert.fail(`rótulo inesperado: ${v.hudLabel}`);
      }
    }
  }
  assert.deepEqual([...seen].sort(), ['Duas somando', 'Na frente', 'Precisa de', 'Sem virada']);
});

test('bateria de quatro (primeira fase): segundo lugar está "Classificando", terceiro está atrás', () => {
  let zone = 0, out = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const h = heatWith(seed, [6, 6.5], { rivals: 3, advance: 2 }), v = h.view();
    if (v.placing === 2) { zone++; assert.equal(v.ahead, true); assert.equal(v.need, null); assert.equal(v.hudLabel, 'Classificando'); assert.match(v.statusText, /2º lugar, na zona de classificação/); }
    if (v.placing >= 3) { out++; assert.equal(v.ahead, false); assert.ok(v.need > 0); assert.notEqual(v.hudLabel, 'Classificando'); }
    if (v.placing === 1) assert.equal(v.hudLabel, 'Na frente');
  }
  assert.ok(zone > 20 && out > 20, `zona ${zone}, fora ${out}`);
});

test('bateria retomada: as mesmas notas refazem o mesmo placar (rivais incluídos)', () => {
  const a = heatWith(99, [4.5, 0, 7.25]);
  const b = new Heat({ title: 't', beachId: 'itauna', rivals: RIVALS.slice(0, 1), seed: 99 }).restore([4.5, 0, 7.25]);
  assert.deepEqual(b.view(), a.view());
  assert.equal(b.nextWaveSeed, a.nextWaveSeed, 'a próxima onda é a mesma que seria sem interrupção');
  assert.equal(new Heat({ title: 't', beachId: 'itauna', rivals: RIVALS.slice(0, 1), seed: 99 }).restore(null).me.waves.length, 0);
});

// ───────────── campeonato e desafio vindos do armazenamento ─────────────

test('campeonato salvo fora do formato: vira um estado válido ou uma temporada nova, sem lançar', () => {
  for (const junk of [undefined, null, 5, 'x', [], {}, { season: 'um' }, { season: NaN }]) assert.equal(sanitizeChampionship(junk), null, JSON.stringify(junk));
  const c = sanitizeChampionship({ season: 2, stage: 99, round: -4, results: 'x', difficulty: 'deus', heat: { waves: [3, 'x', 55, -2, 1, 1, 1, 1], open: 1, surfed: 99 }, surfed: -3, xpEarned: 1e12 }, 'avancado');
  assert.deepEqual([c.season, c.stage, c.round, c.difficulty, c.done], [2, CIRCUIT.length - 1, 0, 'avancado', false]);
  assert.deepEqual(c.results, []);
  assert.deepEqual(c.heat, { waves: [3, 10, 0, 1, 1], open: false, surfed: 5 });
  assert.equal(c.surfed, 0);
  assert.ok(c.xpEarned <= 1e7);
  // o estado reparado funciona de verdade
  const h = champHeat(c, 'Eu').restore(c.heat.waves);
  assert.ok(h.finished);
  assert.ok(champView(c, 'Eu').ranking.length > 1);
  // resultados: só etapas que existem, uma vez cada, com colocação que existe
  const d = sanitizeChampionship({ season: 1, stage: 2, round: 1, results: [{ stage: 0, placing: 1 }, { stage: 0, placing: 9 }, { stage: 77, placing: 1 }, { stage: 1, placing: 4 }, null, { stage: 1, placing: 9, points: 'x' }] });
  assert.deepEqual(d.results, [{ stage: 0, placing: 1, points: 10000 }, { stage: 1, placing: 9, points: 3320 }]);
  // um campeonato bom passa intacto
  const good = newChampionship(3, 'iniciante'); good.stage = 2; good.round = 1; good.results.push({ stage: 0, placing: 1, points: 10000 }, { stage: 1, placing: 5, points: 4745 }); good.heat = { waves: [5.5, 6], open: true, surfed: 2 }; good.surfed = 4; good.xpEarned = 900;
  assert.deepEqual(sanitizeChampionship(JSON.parse(JSON.stringify(good))), good);
});

test('desafio salvo fora do formato: sempre um estado válido', () => {
  for (const junk of [undefined, null, 5, 'x', [], {}]) assert.deepEqual(sanitizeDaily(junk), newDaily());
  const d = sanitizeDaily({ streak: 'muitos', last: '31/12/2026', best: { '2026-12-01': { value: 'x', done: 1 }, lixo: { value: 3, done: true }, '2026-12-02': { value: 7.5, done: true }, '2026-12-03': null } });
  assert.deepEqual(d, { streak: 0, last: null, best: { '2026-12-01': { value: 0, done: false }, '2026-12-02': { value: 7.5, done: true } } });
  assert.equal(sanitizeDaily({ streak: 4, last: '2026-12-02', best: {} }).streak, 4);
  assert.equal(dayText('lixo'), ''); assert.equal(dayText(undefined), ''); assert.equal(dayText('2026-01-31'), '31 de janeiro');
  assert.equal(isDayKey('2026-01-31'), true); assert.equal(isDayKey(20260131), false);
});

// ───────────── desafio do dia: o bônus sai uma vez por dia e só anda para a frente (QA-36, QA-37) ─────────────

const WIN = { points: 1e6, nota: 10, tubeClean: 99, bestCombo: { count: 99 }, maxSpin: 720, maxSpeed: 99 };

test('QA-36: cumprir o desafio paga uma vez por dia; repetir ou melhorar a marca no mesmo dia não paga de novo', () => {
  const st = newDaily(), c = dailyChallenge('2027-03-10');
  assert.equal(dailyView(st, c).bonusAvailable, true);
  assert.deepEqual(submitDaily(st, c, { points: 0 }), { done: false, improved: false, firstTime: false });
  const first = submitDaily(st, c, WIN);
  assert.deepEqual([first.done, first.firstTime], [true, true]);
  let paid = 0;
  for (let i = 0; i < 20; i++) if (submitDaily(st, c, { ...WIN, points: 1e6 + i * 1000, maxSpeed: 99 + i }).firstTime) paid++;
  assert.equal(paid, 0, 'vinte ondas boas no mesmo dia: nenhum bônus a mais');
  assert.equal(st.streak, 1);
  assert.equal(dailyView(st, c).bonusAvailable, false);
  assert.equal(dailyView(st, c).done, true);
  // mesmo que a marca do dia suma do save (limpeza, edição), o dia já pago não paga de novo
  delete st.best[c.key];
  assert.equal(submitDaily(st, c, WIN).firstTime, false);
  assert.equal(st.streak, 1);
});

test('QA-37: voltar o relógio do aparelho não paga bônus nem mexe na sequência', () => {
  const st = newDaily();
  const d10 = dailyChallenge('2027-03-10'), d11 = dailyChallenge('2027-03-11'), d09 = dailyChallenge('2027-03-09'), d12 = dailyChallenge('2027-03-12');
  assert.equal(submitDaily(st, d10, WIN).firstTime, true);
  assert.equal(submitDaily(st, d11, WIN).firstTime, true);
  assert.equal(st.streak, 2);
  // relógio volta dois dias: o desafio do dia 9 nunca foi cumprido, mas não vale
  const back = submitDaily(st, d09, WIN);
  assert.deepEqual([back.done, back.firstTime], [true, false]);
  assert.equal(st.streak, 2); assert.equal(st.last, '2027-03-11');
  const v = dailyView(st, d09);
  assert.equal(v.bonusAvailable, false);
  assert.match(v.note, /data do aparelho/);
  // volta para o dia 10 (já pago): nada
  assert.equal(submitDaily(st, d10, WIN).firstTime, false);
  // o dia seguinte de verdade continua valendo, e a sequência segue
  assert.equal(dailyView(st, d12).note, null);
  assert.equal(dailyView(st, d12).bonusAvailable, true);
  assert.equal(submitDaily(st, d12, WIN).firstTime, true);
  assert.equal(st.streak, 3);
});
