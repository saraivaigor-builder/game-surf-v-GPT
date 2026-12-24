// MARÉ ALTA — testes do reconhecimento de manobras e das regras contra abuso (docs/MANOBRAS-E-PONTUACAO.md).
// Rodar: node --test "tests/sim/*.test.js"

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWaveSpec, Wave } from '../../src/sim/wave.js';
import { Ride, DT } from '../../src/sim/ride.js';
import { makeBot, humanize } from '../../src/sim/bots.js';
import { PEAKS } from '../../src/sim/constants.js';
import { TrickRecognizer, TRICKS, TR } from '../../src/sim/tricks.js';
import { BEACHES, BEACH_BY_ID, defaultConditions, waveParams } from '../../src/data/beaches.js';

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const TOP = new Set(['batida', 'snap', 'rasgada', 'carve']);

/** Roda um bot. `wave` é um pico de teste (PEAKS) ou o id de uma praia do jogo. */
function run({ bot, wave = 'dev', size = 'medio', seed = 1, assist = 0.65, maxTime = 70, botOpts, human, onStep }) {
  const params = PEAKS[wave] || waveParams(BEACH_BY_ID[wave], { ...defaultConditions(BEACH_BY_ID[wave]), size });
  const ride = new Ride({ wave: makeWaveSpec(params, seed), seed, assist });
  let b = typeof bot === 'function' ? bot : makeBot(bot, botOpts ?? (bot === 'random' ? { seed } : undefined));
  if (human) b = humanize(b, { ...human, seed });
  const events = [];
  let n = 0;
  while (!ride.done && n++ < maxTime / DT) { ride.step(b(ride.state)); for (const e of ride.drainEvents()) events.push(e); if (onStep) onStep(ride.state); }
  return { ride, events, S: ride.score, of: (t) => events.filter((e) => e.type === t) };
}

/** Reconhecedor solto sobre uma onda de teste, com um estado de mentira. */
function recognizer() {
  const wave = new Wave(makeWaveSpec(PEAKS.parede, 1));
  const st = { t: 5, u: 0.5, phase: 'face', curlDist: 3, section: 'parede', closeIn: 99, s: 30 };
  const rec = new TrickRecognizer(wave, st);
  /** Manda eventos e devolve o que foi confirmado até `after` segundos depois. */
  const feed = (evs, after = 1) => {
    for (const e of evs) rec.onEvent({ t: st.t, s: st.s, ...e });
    const out = [];
    for (let i = 0; i < after / DT; i++) { st.t += DT; for (const tr of rec.step()) out.push(tr); }
    return out;
  };
  return { rec, st, feed };
}
const LAND = { type: 'land', quality: 1, zone: 'face', airTime: 1.0, airHeight: 1.2, spin: 0, flips: 0, grab: false, grabTime: 0 };

// ───────────────────────────── quem não surfa não pontua ─────────────────────────────

test('M1. parado: zero ponto, nenhuma manobra e nota ≤ 0,5 em todas as praias reais (médio e grande, com e sem assistência)', () => {
  assert.equal(BEACHES.length, 14);
  for (const b of BEACHES) for (const size of ['medio', 'grande']) for (const assist of [1, 0]) for (const seed of [1, 2]) {
    const r = run({ bot: 'idle', wave: b.id, size, assist, seed });
    assert.equal(r.S.points, 0, `${b.id} ${size} a${assist} s${seed}: pontos`);
    assert.equal(r.of('trick').length, 0, `${b.id} ${size}: manobra de graça (${r.of('trick').map((e) => e.id)})`);
    assert.ok(r.S.nota <= 0.5, `${b.id} ${size}: nota ${r.S.nota}`);
  }
});

test('M2. reto para a praia: zero ponto; zigue-zague nervoso (até 160 ms): zero ponto, mesmo em onda cavada; a 320 ms, quase nada e nenhum tubo', () => {
  for (const wave of ['dev', 'cavada', 'arpoador', 'maresias']) for (const seed of [1, 2, 3]) {
    const s = run({ bot: 'straight', wave, seed, assist: 1 });
    assert.equal(s.S.points, 0, `reto ${wave}/${seed}`);
    for (const periodMs of [40, 80, 160, 320]) for (const assist of [1, 0.65, 0]) {
      const z = run({ bot: 'zigzag', botOpts: { periodMs }, wave, seed, assist });
      const what = `zigue-zague ${periodMs} ms ${wave}/${seed} a${assist}: ${z.of('trick').map((e) => e.id)}`;
      if (periodMs <= 160) { assert.equal(z.S.points, 0, what); assert.ok(z.S.nota <= 0.5, what); }
      // a 320 ms (um vaivém a cada 0,64 s) já dá para subir a face e virar no topo de vez em quando: vale pouco
      else { assert.ok(z.S.points <= 400, what); assert.ok(z.S.nota <= 2.0, what); assert.equal(z.of('trick').filter((e) => e.family === 'tubo').length, 0, what); }
    }
  }
});

test('M3. aleatório (30 sementes): média de pontos abaixo da metade do iniciante e nota média abaixo de 2,0 e da do iniciante', () => {
  const rp = [], rn = [], bp = [], bn = [];
  for (let seed = 1; seed <= 30; seed++) {
    const r = run({ bot: 'random', seed, assist: 1 }), b = run({ bot: 'beginner', seed, assist: 1 });
    rp.push(r.S.points); rn.push(r.S.nota); bp.push(b.S.points); bn.push(b.S.nota);
  }
  assert.ok(mean(rp) < mean(bp) / 2, `pontos: aleatório ${mean(rp).toFixed(0)} × iniciante ${mean(bp).toFixed(0)}`);
  assert.ok(mean(rn) < mean(bn) && mean(rn) < 2.0, `nota: aleatório ${mean(rn).toFixed(2)} × iniciante ${mean(bn).toFixed(2)}`);
  assert.ok(mean(bp) > 300, `o iniciante pontua (${mean(bp).toFixed(0)})`);
});

// ───────────────────────────── regras do reconhecimento ─────────────────────────────

test('M4. manobra de topo exige subida: toda batida/snap/rasgada/carve veio de baixo (≥ 0,4 da face nos 3 s anteriores)', () => {
  let tops = 0, cav = 0;
  for (const [bot, assist] of [['bottomLip', 0.65], ['bottomLip', 0.3], ['pump', 0.65], ['variado', 0.65]]) for (const seed of [1, 2, 3]) {
    const hist = [];
    const r = run({ bot, wave: 'parede', seed, assist, onStep: (st) => hist.push(st.t, st.u) });
    for (const e of r.of('trick')) {
      if (e.family === 'cavada') { cav++; assert.ok(e.points <= 260, `cavada vale pouco (${e.points})`); }
      if (!TOP.has(e.family)) continue;
      tops++;
      let lo = 9, hi = -9;
      for (let i = 0; i < hist.length; i += 2) if (hist[i] >= e.t - 3 && hist[i] <= e.t) { if (hist[i + 1] < lo) lo = hist[i + 1]; if (hist[i + 1] > hi) hi = hist[i + 1]; }
      assert.ok(hi - lo >= 0.4 && hi >= 0.7, `${bot}/${seed} ${e.id} em t=${e.t.toFixed(1)}: face percorrida ${lo.toFixed(2)}→${hi.toFixed(2)}`);
    }
  }
  assert.ok(tops >= 30 && cav >= 30, `houve manobras para conferir (${tops} de topo, ${cav} cavadas)`);
  assert.ok(TRICKS.cavada.base <= 150 && TRICKS.cavada.solo, 'a cavada é barata e não conta sozinha');
});

test('M5. tubo: só na saída limpa, acima do piso de tempo, por tempo × profundidade, e na medida em que foi guiado', () => {
  const base = { type: 'tubeOut', clean: true, time: 3.0, depthAvg: 0.5, depthMax: 0.6, active: 1 };
  assert.equal(recognizer().feed([{ ...base, clean: false }]).length, 0, 'engolido não paga');
  assert.equal(recognizer().feed([{ ...base, time: TR.TUBE_MIN - 0.1 }]).length, 0, 'cobertinha rápida não paga');
  assert.equal(recognizer().feed([{ ...base, active: 0 }]).length, 0, 'tubo de graça (sem comando) não paga');
  const [t] = recognizer().feed([base]);
  assert.equal(t.id, 'tubo'); assert.equal(t.family, 'tubo');
  assert.ok(Math.abs(t.base - (600 + TR.TUBE_PER_S * (3.0 - TR.TUBE_MIN))) < 1e-6, `600 + 520/s acima do piso (${t.base})`);
  const [longer] = recognizer().feed([{ ...base, time: 4.5 }]);
  assert.ok(longer.base > t.base && longer.quality > t.quality);
  const [deep] = recognizer().feed([{ ...base, depthAvg: 0.7, depthMax: 0.8 }]);
  assert.equal(deep.id, 'tubo-profundo'); assert.ok(Math.abs(deep.base - t.base * TR.TUBE_DEEP_MUL) < 1e-6);
  assert.equal(deep.key, 'tubo', 'raso e profundo repetem juntos'); assert.equal(t.key, 'tubo');
  const [half] = recognizer().feed([{ ...base, active: 0.35 }]);
  assert.ok(half.base > 0 && half.base < t.base * 0.6, 'meio guiado, meio pago');
});

test('M6. aéreo: conta sem comando no ar; o giro dá nome; grab vale 25% a mais; pouso falho, por trás ou voo mínimo não contam', () => {
  const air = (o) => recognizer().feed([{ type: 'launch' }, { ...LAND, ...o }]);
  assert.equal(air({})[0].id, 'aereo', 'aéreo reto, sem tocar em nada no ar');
  for (const [spin, id] of [[170, 'air-reverse'], [-180, 'air-reverse'], [350, 'aereo-360'], [540, 'aereo-540'], [715, 'aereo-720']]) assert.equal(air({ spin })[0].id, id);
  assert.equal(air({ flips: 1 })[0].id, 'backflip');
  const g = air({ grab: true, grabTime: 0.4 })[0];
  assert.equal(g.id, 'aereo-grab'); assert.equal(g.family, 'aereo'); assert.equal(g.grab, true); assert.equal(g.base, TRICKS.aereo.base * TR.GRAB_MUL);
  assert.equal(air({ grab: true, grabTime: 0.05 })[0].id, 'aereo', 'toque rápido não é grab');
  assert.equal(air({ quality: 0 }).length, 0, 'pouso falho');
  assert.equal(air({ zone: 'back' }).length, 0, 'saiu por trás da onda');
  assert.equal(air({ airTime: 0.3, airHeight: 0.1 }).length, 0, 'pulinho não é aéreo');
  const small = air({ airHeight: 0.3 })[0], big = air({ airHeight: 1.6 })[0];
  assert.ok(small.quality < big.quality, 'voo maior, qualidade maior');
});

test('M7. a manobra em que caiu não conta', () => {
  const { feed } = recognizer();
  const out = feed([{ type: 'launch' }, LAND, { type: 'wipeout', cause: 'landing' }]);
  assert.equal(out.length, 0);
  // na simulação inteira: nenhuma manobra é anunciada depois da queda
  let wipes = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const r = run({ bot: 'aerial', wave: 'dev', seed, assist: 0, botOpts: undefined });
    const wi = r.events.findIndex((e) => e.type === 'wipeout');
    if (wi < 0) continue;
    wipes++;
    assert.equal(r.events.slice(wi).filter((e) => e.type === 'trick').length, 0);
    assert.equal(r.S.pending, 0);
  }
  assert.ok(wipes >= 1, 'houve queda para conferir');
});

test('M8. aéreo reto repetido desaba; aéreos com giro e grab de verdade saem dos bots', () => {
  const r = run({ bot: 'aerial', wave: 'parede', seed: 2, assist: 1 });
  const airs = r.of('trick').filter((e) => e.id === 'aereo');
  assert.ok(airs.length >= 5, `aéreos: ${airs.length}`);
  assert.deepEqual(airs.slice(0, 5).map((e) => e.repeat), [1, 0.7, 0.45, 0.25, 0.1]);
  assert.ok(airs[4].points < airs[0].points * 0.2);
  const ids = new Set();
  for (let seed = 1; seed <= 6; seed++) for (const e of run({ bot: 'excelente', wave: 'parede', seed, assist: 0.65 }).of('trick')) ids.add(e.id);
  assert.ok(ids.has('aereo-360') || ids.has('air-reverse'), `giro reconhecido (${[...ids].join(', ')})`);
  assert.ok([...ids].some((id) => id.endsWith('-grab')), 'grab reconhecido');
});

// ───────────────────────────── os bots provam as faixas ─────────────────────────────

test('M9. ordem das faixas na onda de 2 m: aleatório < iniciante < cavada+batida < variado ≤ excelente (nota média); variado mostra ≥ 4 famílias', () => {
  const N = 10, avg = {};
  const fams = [];
  for (const [name, bot, assist] of [['aleatorio', 'random', 1], ['iniciante', 'beginner', 1], ['cavadaBatida', 'bottomLip', 0.65], ['variado', 'variado', 0.65], ['excelente', 'excelente', 0.65]]) {
    const pts = [], nota = [];
    for (let seed = 1; seed <= N; seed++) {
      const r = run({ bot, seed, assist });
      pts.push(r.S.points); nota.push(r.S.nota);
      if (name === 'variado') fams.push(new Set(r.S.tricks.filter((t) => t.family !== 'cavada').map((t) => t.family)).size);
    }
    avg[name] = { pts: mean(pts), nota: mean(nota) };
  }
  const msg = Object.entries(avg).map(([k, v]) => `${k} ${v.pts.toFixed(0)}/${v.nota.toFixed(2)}`).join(' · ');
  assert.ok(avg.aleatorio.nota < avg.iniciante.nota && avg.iniciante.nota < avg.cavadaBatida.nota && avg.cavadaBatida.nota < avg.variado.nota, msg);
  assert.ok(avg.excelente.nota >= avg.variado.nota - 0.3, msg);
  assert.ok(avg.variado.pts > avg.cavadaBatida.pts && avg.variado.pts > 2 * avg.iniciante.pts, msg);
  assert.ok(avg.iniciante.nota >= 1.5 && avg.iniciante.nota <= 5.5, msg);
  assert.ok(avg.cavadaBatida.nota >= 4 && avg.cavadaBatida.nota <= 7, msg);
  assert.ok(avg.variado.nota >= 6.5, msg);
  assert.ok(mean(fams) >= 3.5, `famílias por onda do variado: ${mean(fams).toFixed(1)}`);
});

test('M10. mãos humanas: determinístico pela semente, muda os comandos, e o iniciante com assistência cheia quase não cai', () => {
  const H = { delayMs: 160, noiseDeg: 15, magNoise: 0.15, missRate: 0.15 };
  const a = run({ bot: 'bottomLip', seed: 3, human: H }), b = run({ bot: 'bottomLip', seed: 3, human: H }), c = run({ bot: 'bottomLip', seed: 3 });
  assert.equal(a.S.points, b.S.points); assert.deepEqual(a.S.judges, b.S.judges);
  assert.notEqual(a.ride.stats.dist, c.ride.stats.dist, 'com mãos humanas a linha é outra');
  let falls = 0;
  for (let seed = 1; seed <= 20; seed++) if (run({ bot: 'beginner', seed, assist: 1, human: H }).ride.stats.wipeout) falls++;
  assert.ok(falls <= 2, `iniciante humano, assistência 1,0: ${falls}/20 ondas com queda`);
});

// ---------------------------------------------------------------------------------------------
// Backflip: janela de comando, rotação encaixada no voo, trava contra flip por acidente
// ---------------------------------------------------------------------------------------------

/** Jogador roteirizado: decola com o bot de aéreo e, no ar, faz o que `air(tempoDeVoo)` mandar ({ y, action }). */
function airPlayer(air) {
  const base = makeBot('aerial'); const o = { steerX: 0, steerY: 0, action: false };
  return (st) => {
    if (st.phase === 'air' && st.airKind === 'air') { const c = air(st.airTime) || {}; o.steerX = 0; o.steerY = c.y || 0; o.action = !!c.action; return o; }
    return base(st);
  };
}
/** Roda o jogador em várias ondas de aéreo e devolve, por decolagem, o voo previsto e o que aconteceu. */
function flights(air, { beaches = ['maresias', 'itauna', 'prainha'], seeds = [1, 2, 3], assist = 0.65 } = {}) {
  const out = [];
  for (const wave of beaches) for (const seed of seeds) {
    const r = run({ bot: airPlayer(air), wave, seed, assist });
    let cur = null;
    for (const e of r.events) {
      if (e.type === 'launch') { cur = { pred: e.pred, flip: null, warn: null, land: null }; out.push(cur); }
      else if (!cur) continue;
      else if (e.type === 'flipStart') cur.flip = e;
      else if (e.type === 'warn' && e.kind === 'flip') cur.warn = e;
      else if (e.type === 'land') { cur.land = e; cur = null; }
    }
  }
  return out;
}

test('M11. backflip ao alcance da mão: comandado 0,25 s depois de decolar, sai em ≥ 70% dos voos de 1 s ou mais; a volta dura 0,6–1,05 s e cabe no voo', () => {
  const fl = flights((a) => ({ y: a >= 0.25 && a < 0.6 ? -1 : 0, action: a >= 0.2 && a < 0.6 }));   // segundo dedo + puxão para baixo
  const big = fl.filter((f) => f.pred >= 1.0);
  assert.ok(big.length >= 8, `poucos voos longos para medir: ${big.length}`);
  const ok = big.filter((f) => f.flip).length;
  assert.ok(ok >= 0.7 * big.length, `flip saiu em ${ok}/${big.length} voos de 1 s ou mais`);
  for (const f of fl) {
    if (f.flip) {
      assert.ok(f.flip.time >= 0.59 && f.flip.time <= 1.06, `volta de ${f.flip.time} s`);
      assert.ok(f.flip.fast >= 0 && f.flip.fast <= 1);
      assert.ok(f.flip.time <= f.flip.airLeft + 1e-6, 'a volta tem de caber no voo que resta');
      assert.equal(f.warn, null, 'flip que começou não avisa falta de altura');
    } else if (f.warn) {
      assert.equal(f.warn.text, 'Sem altura para o flip');
      assert.ok(f.warn.airLeft < f.warn.need);
    }
  }
  // volta mais rápida = mais difícil: o flip mais apertado tem `fast` maior que o mais folgado
  const fs = fl.filter((f) => f.flip).sort((a, b) => a.flip.time - b.flip.time);
  if (fs.length >= 2 && fs[fs.length - 1].flip.time - fs[0].flip.time > 0.05) assert.ok(fs[0].flip.fast > fs[fs.length - 1].flip.fast);
});

test('M12. flip nunca sai por acidente: dedo que já vinha para baixo, gesto fraco ou gesto tarde demais não viram flip', () => {
  // (a) o dedo já estava para baixo na decolagem e continuou: é resto da curva, não é comando
  for (const f of flights(() => ({ y: -1, action: true }))) assert.equal(f.flip, null, 'dedo que já vinha para baixo não comanda flip');
  // (b) gesto fraco (abaixo do limiar de 0,7)
  for (const f of flights((a) => ({ y: a >= 0.2 ? -0.6 : 0, action: true }))) assert.equal(f.flip, null, 'gesto fraco não comanda flip');
  // (c) tarde demais: depois da janela (0,45 s ou 40% do voo previsto, o que for maior)
  for (const f of flights((a) => ({ y: a >= 0.95 ? -1 : 0, action: true }))) if (f.pred < 2.2) assert.equal(f.flip, null, `comando a 0,95 s num voo de ${f.pred.toFixed(2)} s`);
  // (d) mas soltar e puxar de novo dentro da janela vale: o gesto nasceu no ar
  const again = flights((a) => ({ y: a < 0.12 ? -1 : a < 0.2 ? 0 : a < 0.5 ? -1 : 0, action: true })).filter((f) => f.pred >= 1.0);
  assert.ok(again.filter((f) => f.flip).length >= 0.6 * again.length, 'soltar e puxar de novo dentro da janela comanda o flip');
  // (e) sem o segundo dedo o puxão para baixo só ajusta a descida: nunca vira flip
  for (const f of flights((a) => ({ y: a >= 0.25 && a < 0.6 ? -1 : 0 }))) { assert.equal(f.flip, null, 'sem ação não há flip'); assert.equal(f.warn, null, 'sem ação não há aviso de flip'); }
});

// ---------------------------------------------------------------------------------------------
// Tubo: aviso, causa legível e tubo surfável nas praias de tubo
// ---------------------------------------------------------------------------------------------

test('M13. quem não entrou no tubo de propósito não morre de "tube"; o aviso "Tubo à frente" sai uma vez por seção', () => {
  for (const wave of ['maresias', 'cacimba', 'boldro', 'prainha', 'camburi']) for (const seed of [1, 2, 3, 4]) for (const assist of [1, 0.65]) {
    for (const bot of ['idle', 'beginner']) {
      const r = run({ bot, wave, seed, assist });
      for (const w of r.of('wipeout')) assert.notEqual(w.cause, 'tube', `${bot} ${wave}/${seed} a${assist}: morreu de tubo sem ter entrado de propósito`);
      if (assist >= 0.9) assert.equal(r.of('wipeout').filter((w) => w.cause === 'lip' || w.cause === 'foam').length, 0, `${bot} ${wave}/${seed}: no Iniciante a onda que engole termina a onda, não derruba`);
      const warns = r.of('warn').filter((e) => e.kind === 'tubo');
      const tubos = r.ride.wave.spec.sections.filter((x) => x.kind === 'tubo').length;
      assert.ok(warns.length <= tubos, `${wave}/${seed}: ${warns.length} avisos de tubo para ${tubos} seções`);
      for (const e of warns) { assert.equal(e.text, 'Tubo à frente'); assert.ok(e.in <= 2.5 + 1e-9); }
    }
  }
});

test('M14. tubo surfável: o robô de tubo sai limpo da maioria dos tubos em Maresias, Cacimba e Boldró', () => {
  for (const wave of ['maresias', 'cacimba', 'boldro']) {
    let paid = 0, wavesWith = 0, died = 0; const seeds = [1, 2, 3, 4, 5, 6];
    for (const seed of seeds) {
      const r = run({ bot: 'tube', wave, seed, assist: 0.6 });
      const tubes = r.of('trick').filter((e) => e.family === 'tubo');
      paid += tubes.length; if (tubes.length) wavesWith++;
      died += r.of('wipeout').filter((w) => w.cause === 'tube').length;
      for (const e of r.of('tubeOut')) if (e.clean) assert.ok(e.time <= 9, `${wave}/${seed}: tubo de ${e.time.toFixed(1)} s`);
    }
    assert.ok(wavesWith >= 4, `${wave}: tubo pago em ${wavesWith}/6 ondas`);
    assert.ok(paid >= 6, `${wave}: ${paid} tubos pagos em 6 ondas`);
    assert.ok(died <= 1, `${wave}: ${died} quedas dentro do tubo`);
  }
});

// ───────────────────────────── rodada 3: o jogador casual ─────────────────────────────

/** O casual de tests/e2e/jogo-casual.cjs do lado da simulação: um dedo, sobe até u > 0,8, desce até u < 0,38, 0,2 s de reação. */
function casualWaves(assist, { waves = ['arpoador', 'maresias', 'macumba', 'itauna'], seeds = [1, 2, 3], botOpts } = {}) {
  const out = [];
  for (const wave of waves) for (const seed of seeds) {
    const r = run({ bot: 'casual', wave, seed, assist, botOpts });
    const end = r.of('wipeout').length ? 'wipeout' : (r.of('end')[0] || {}).reason;
    out.push({ wave, seed, r, t: r.ride.state.t, pts: r.S.points, nota: r.S.nota, n: r.of('trick').length, end, ids: r.of('trick').map((e) => e.id) });
  }
  return out;
}
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

test('M15. jogador casual (um dedo, sobe e desce): dura, pontua, não é pego pela espuma, não cai, não dá backflip — Iniciante e Intermediário', () => {
  for (const [assist, minDur, maxFoam, maxWipe] of [[1, 16, 0.15, 0.10], [0.65, 13, 0.25, 0.30]]) {
    // o comando "para a frente" muda com o mapeamento dos controles: as metas valem com pouco e com muito
    for (const fwd of [0.05, 0.27, 0.4]) {
      const W = casualWaves(assist, { botOpts: { fwd } }), tag = `assist ${assist}, fwd ${fwd}`;
      assert.ok(median(W.map((x) => x.t)) >= minDur, `${tag}: duração mediana ${median(W.map((x) => x.t)).toFixed(1)} s`);
      assert.ok(mean(W.map((x) => x.n)) >= 3, `${tag}: ${mean(W.map((x) => x.n)).toFixed(1)} manobras por onda`);
      assert.ok(mean(W.map((x) => x.pts)) >= 1200, `${tag}: ${mean(W.map((x) => x.pts)).toFixed(0)} pontos por onda`);
      assert.ok(W.filter((x) => x.end === 'foam' || x.end === 'behind').length / W.length <= maxFoam, `${tag}: pego pela espuma em ${W.filter((x) => x.end === 'foam' || x.end === 'behind').map((x) => x.wave + '/' + x.seed)}`);
      assert.ok(W.filter((x) => x.end === 'wipeout').length / W.length <= maxWipe, `${tag}: caiu em ${W.filter((x) => x.end === 'wipeout').map((x) => x.wave + '/' + x.seed)}`);
      for (const x of W) {
        assert.ok(!x.ids.some((id) => /backflip/.test(id)), `${tag} ${x.wave}/${x.seed}: backflip sem o segundo dedo`);
        assert.equal(x.r.of('flipStart').length, 0, `${tag} ${x.wave}/${x.seed}: flip sem o segundo dedo`);
        assert.ok(!(x.nota > 7 && x.n < 3), `${tag} ${x.wave}/${x.seed}: nota ${x.nota} com ${x.n} manobra(s)`);
        assert.ok(x.t <= 31, `${tag} ${x.wave}/${x.seed}: onda de ${x.t.toFixed(1)} s (teto de 30 s; só um voo em andamento termina depois)`);
      }
    }
  }
});

test('M16. onda de escola paga: na Macumba o casual tira carve de topo (150–400 pontos o primeiro), a cavada vale menos, e a repetição desaba', () => {
  for (const assist of [1, 0.65]) for (const seed of [1, 2, 3, 4]) {
    const r = run({ bot: 'casual', wave: 'macumba', seed, assist });
    const tops = r.of('trick').filter((e) => e.id === 'carve' || e.id === 'rasgada' || e.id === 'snap');
    assert.ok(tops.length >= 2, `macumba/${seed} a${assist}: ${tops.length} manobra(s) de topo em ${r.ride.state.t.toFixed(0)} s`);
    assert.ok(tops[0].points >= 150 && tops[0].points <= 400, `macumba/${seed} a${assist}: a primeira vale ${tops[0].points}`);
    const cav = r.of('trick').filter((e) => e.id === 'cavada');
    for (const c of cav) assert.ok(c.points <= 150, `cavada de ${c.points} pontos`);
    const carves = r.of('trick').filter((e) => e.id === 'carve');
    if (carves.length >= 4) assert.ok(carves[3].points <= 0.5 * carves[0].points, `repetição: ${carves.map((e) => e.points)}`);
    assert.ok(r.S.points <= 6000, `macumba/${seed} a${assist}: ${r.S.points} pontos (subir e descer não é fábrica de pontos)`);
  }
  // sem subir de verdade não há carve de topo: o zigue-zague continua em zero (M2) e o reto também
  for (const seed of [1, 2, 3]) assert.equal(run({ bot: 'straight', wave: 'macumba', seed, assist: 1 }).S.points, 0);
});

test('M17. perdão proporcional à assistência: a onda espera e a espuma empurra no Iniciante, menos no Intermediário, nada do Avançado para baixo', () => {
  const lag = {}, push = {}, rate = {};
  for (const assist of [1, 0.65, 0.3, 0]) {
    lag[assist] = 0; push[assist] = 0; rate[assist] = 0;
    for (const wave of ['maresias', 'itauna', 'arpoador']) for (const seed of [1, 2, 3]) {
      let prev = 0;
      // Quem fica para trás de verdade: o dedo lento e sem rumo (rodada 4). O casual deixou de servir de régua aqui:
      // desde que a subida reta virou batida em vez de fila de aéreos, ele não se atrasa mais no Iniciante nestas ondas.
      const r = run({ bot: 'lento', botOpts: { seed }, wave, seed, assist, onStep: (st) => { const d = (st.waveLag - prev) / DT; prev = st.waveLag; if (d > rate[assist]) rate[assist] = d; } });
      lag[assist] += r.ride.state.waveLag;
      const p = r.of('warn').filter((e) => e.push);
      push[assist] += p.length;
      assert.ok(p.length <= (assist >= 0.99 ? 3 : assist >= 0.6 ? 2 : 0), `${wave}/${seed} a${assist}: ${p.length} empurrões`);
      for (const e of p) { assert.equal(e.kind, 'espuma'); assert.ok(e.window >= 2 && e.window <= 3, `janela de ${e.window} s`); }
      assert.ok(Math.abs(r.ride.wave.lag - r.ride.state.waveLag) < 1e-9, 'quem desenha enxerga o mesmo atraso');
    }
  }
  assert.ok(lag[1] > 0 && lag[0.65] > 0, `a onda espera: ${JSON.stringify(lag)}`);
  // elástico: no máximo 70% do peel some no Iniciante, metade disso no Intermediário
  assert.ok(rate[1] > 0.6 && rate[1] <= 0.7 + 1e-6, `ritmo no Iniciante ${rate[1].toFixed(2)}`);
  assert.ok(rate[0.65] > 0.25 && rate[0.65] <= 0.35 + 1e-6, `ritmo no Intermediário ${rate[0.65].toFixed(2)}`);
  assert.equal(lag[0.3], 0); assert.equal(lag[0], 0);
  assert.equal(push[0.3], 0); assert.equal(push[0], 0);
  // a onda atrasada é a mesma onda: ride.wave no tempo da partida = onda crua no relógio da onda
  const ride = new Ride({ wave: makeWaveSpec(PEAKS.dev, 3), seed: 3, assist: 1 });
  ride.wave.lag = 1.25;
  const a = ride.wave.column(40, 9, {}), b = ride.wave.base.column(40, 7.75, {});
  assert.equal(a.phi, b.phi); assert.equal(a.H, b.H);
  assert.equal(ride.wave.curlS(9), ride.wave.base.curlS(7.75));
  assert.equal(ride.wave.frame(40, 0.5, 9).y, ride.wave.base.frame(40, 0.5, 7.75).y);
});

test('M18. com assistência quem aponta para a base não vai parar no flat: a cavada fecha sozinha no pé da onda (e isso não paga nada)', () => {
  const low = (assist, wave) => {
    let m = 9;
    const r = run({ bot: 'straight', wave, seed: 2, assist, onStep: (st) => { if (st.t > 2.5 && (st.phase === 'face' || st.phase === 'drop') && !st.exiting && st.t < 10 && st.u < m) m = st.u; } });
    return { m, r };
  };
  for (const wave of ['parede', 'cavada', 'maresias', 'macumba', 'arpoador', 'itauna']) {
    for (const assist of [1, 0.65]) {
      const hi = low(assist, wave);
      assert.ok(hi.m > -0.03, `${wave} a${assist}: desceu até u = ${hi.m.toFixed(2)}`);
      assert.equal(hi.r.S.points, 0, `${wave} a${assist}: reto para a praia não pontua`);
      assert.equal(hi.r.of('wipeout').length, 0);
    }
    const no = low(0, wave);
    assert.ok(no.m < -0.2, `${wave}: sem assistência o reto vai para o flat (u = ${no.m.toFixed(2)})`);
  }
});

test('M19. teto de 30 s: nenhuma onda passa disso; termina em pé com end.reason "time" e aviso antes', () => {
  for (const wave of ['macumba', 'arpoador', 'itauna', 'parede']) for (const bot of ['idle', 'casual', 'beginner']) for (const assist of [1, 0.65, 0]) {
    const r = run({ bot, wave, seed: 1, assist });
    assert.ok(r.ride.state.t <= 31, `${bot} ${wave} a${assist}: ${r.ride.state.t.toFixed(1)} s`);
    if (r.of('launch').length === 0) assert.ok(r.ride.state.t <= 30.05, `${bot} ${wave} a${assist}: sem voo, ${r.ride.state.t.toFixed(2)} s`);
    const end = r.of('end')[0];
    if (end && end.reason === 'time') {
      assert.equal(r.of('wipeout').length, 0);
      assert.ok(r.of('warn').some((e) => e.kind === 'fechando' && e.last), `${bot} ${wave}: sem aviso de última seção`);
    }
  }
  assert.equal(run({ bot: 'idle', wave: 'macumba', seed: 1, assist: 1 }).of('end')[0].reason, 'time');
});


test('M20. com assistência, pouso decente não derruba quem já vinha sem equilíbrio; sem assistência derruba; pouso ruim derruba sempre', () => {
  // o mesmo aéreo, com o equilíbrio zerado em pleno voo: o que decide é a qualidade do pouso e a assistência
  const tally = (assist) => {
    let spared = 0, fell = 0, bad = 0;
    for (const wave of ['dev', 'itauna', 'prainha']) for (let seed = 1; seed <= 4; seed++) {
      let armed = false;
      const r = run({ bot: 'aerial', wave, seed, assist, onStep: (st) => { if (!armed && st.phase === 'air' && st.airKind === 'air' && st.airTime > 0.3) { st.balance = 0.001; armed = true; } } });
      if (!armed) continue;
      const land = r.of('land')[0], wipe = r.of('wipeout').find((e) => land && Math.abs(e.t - land.t) < 0.02);
      if (!land) continue;
      if (wipe && wipe.cause === 'landing') { fell++; if (land.quality < 0.45) bad++; } else spared++;
      if (assist >= 0.9 && land.quality >= 0.45 && !land.flips) assert.ok(!wipe, `${wave}/${seed}: pouso q ${land.quality.toFixed(2)} não devia derrubar no Iniciante`);
      if (assist === 0 && land.quality < 0.99) assert.ok(wipe, `${wave}/${seed}: sem assistência, sem equilíbrio, o pouso derruba`);
    }
    return { spared, fell, bad };
  };
  const a1 = tally(1), a0 = tally(0);
  assert.ok(a1.spared >= 6, `Iniciante: só ${a1.spared} pousos poupados`);
  assert.ok(a0.fell >= 6 && a0.spared <= 1, `sem assistência: ${a0.fell} quedas, ${a0.spared} poupados`);
});
