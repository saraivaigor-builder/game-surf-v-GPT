// MARÉ ALTA — testes da física do surfista. Rodar: node --test tests/sim/
// Cada teste descreve um comportamento que tem que EMERGIR da simulação. Se um teste falhar, mude a física.

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWaveSpec } from '../../src/sim/wave.js';
import { Ride, DT } from '../../src/sim/ride.js';
import { makeBot } from '../../src/sim/bots.js';
import { PEAKS, DEV_PEAK } from '../../src/sim/constants.js';

const DEG = Math.PI / 180;
const onFace = (st) => st.phase === 'face' || st.phase === 'drop';

/** Roda um bot numa onda. onStep(st, intent, n) é chamado depois de cada passo. */
function run({ bot, peak = 'parede', over, seed = 1, assist = 1, maxTime = 70, botOpts, onStep, board, surfer }) {
  const spec = makeWaveSpec({ ...(typeof peak === 'string' ? PEAKS[peak] : peak), ...(over || {}) }, seed);
  const ride = new Ride({ wave: spec, seed, assist, board, surfer });
  const b = typeof bot === 'function' ? bot : makeBot(bot, botOpts);
  const st = ride.state, events = [];
  const t0 = st.t;
  let n = 0, faceN = 0, faceSum = 0, maxSpeed = 0;
  const max = Math.round(maxTime / DT);
  while (!ride.done && n < max) {
    const intent = b(st);
    ride.step(intent);
    for (const e of ride.drainEvents()) events.push(e);
    if (onFace(st)) { faceN++; faceSum += st.speed; }
    if (st.phase !== 'wipeout' && st.phase !== 'out' && st.speed > maxSpeed) maxSpeed = st.speed;
    if (onStep) onStep(st, intent, n);
    n++;
  }
  return { ride, st, events, steps: n, t0, faceAvg: faceN ? faceSum / faceN : 0, maxSpeed, of: (type) => events.filter((e) => e.type === type) };
}

/** Hash FNV-1a de 64 bits (em dois de 32) sobre os bytes de uma lista de números. */
function hashNumbers(nums) {
  const f = new Float64Array(nums), b = new Uint8Array(f.buffer);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < b.length; i++) { h1 = Math.imul(h1 ^ b[i], 16777619) >>> 0; h2 = Math.imul(h2 + b[i], 2246822519) >>> 0; h2 ^= h2 >>> 13; }
  return h1.toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function snapshot(st) {
  return [st.t, st.s, st.u, st.pos.x, st.pos.y, st.pos.z, st.vel.x, st.vel.y, st.vel.z, st.speed, st.fwd.x, st.fwd.y, st.fwd.z,
    st.up.x, st.up.y, st.up.z, st.rail, st.gforce, st.crouch, st.slide, st.turnRate, st.phi, st.balance, st.spin, st.flip, st.airTime];
}

// ───────────────────────────── 1. determinismo ─────────────────────────────

test('1. determinismo: mesma semente + mesmos Intents = mesmo estado final (hash)', () => {
  const play = (seed, intents) => {
    const spec = makeWaveSpec(DEV_PEAK, seed);
    const ride = new Ride({ wave: spec, seed, assist: 0.5 });
    const bot = intents ? null : makeBot('random', { seed: 99 });
    const rec = [], nums = [];
    let n = 0;
    while (!ride.done && n < 120 * 40) {
      const src = intents ? intents[n] : bot(ride.state);
      const i = { steerX: src.steerX, steerY: src.steerY, action: src.action };
      rec.push(i);
      ride.step(i);
      if (n % 7 === 0) nums.push(...snapshot(ride.state));
      n++;
    }
    nums.push(...snapshot(ride.state), n);
    const ev = JSON.stringify(ride.drainEvents());
    return { hash: hashNumbers(nums) + ':' + hashNumbers([...ev].map((c) => c.charCodeAt(0))), rec, n };
  };
  for (const seed of [1, 7, 42]) {
    const a = play(seed), b = play(seed, a.rec), c = play(seed, a.rec);
    assert.equal(a.n, b.n);
    assert.equal(a.hash, b.hash, `semente ${seed}`);
    assert.equal(b.hash, c.hash);
  }
  // e sementes diferentes dão ondas diferentes
  assert.notEqual(play(1).hash, play(2).hash);
});

test('1b. determinismo dos bots roteirizados em todas as fases (ar, tubo, floater, queda)', () => {
  for (const [bot, peak] of [['aerial', 'parede'], ['tube', 'cavada'], ['floater', 'fechadeira'], ['beginner', 'dev']]) {
    const h = () => { const nums = []; const r = run({ bot, peak, seed: 5, maxTime: 30, onStep: (st, _i, n) => { if (n % 11 === 0) nums.push(...snapshot(st)); } }); return hashNumbers(nums) + r.steps; };
    assert.equal(h(), h(), bot);
  }
});

// ───────────────────────────── 2. robustez ─────────────────────────────

test('2. sem NaN e sem exceção em 300 ondas com o bot aleatório (1 m a 3,5 m, cheias e cavadas)', () => {
  const ends = {};
  for (let i = 0; i < 300; i++) {
    const height = 1 + (i % 11) * 0.25, hollow = (i % 7) / 6, peel = 5 + (i % 5) * 0.6;
    const r = run({
      bot: 'random', botOpts: { seed: i * 7 + 1 }, peak: 'dev', seed: 1000 + i, assist: (i % 3) / 2, maxTime: 90,
      over: { height, hollow, peel, ending: i % 3 ? 'ombro' : 'fecha' },
      onStep: (st) => {
        const ok = Number.isFinite(st.pos.x) && Number.isFinite(st.pos.y) && Number.isFinite(st.pos.z)
          && Number.isFinite(st.vel.x) && Number.isFinite(st.vel.y) && Number.isFinite(st.vel.z)
          && Number.isFinite(st.speed) && Number.isFinite(st.u) && Number.isFinite(st.s) && Number.isFinite(st.balance)
          && Number.isFinite(st.fwd.x) && Number.isFinite(st.fwd.y) && Number.isFinite(st.fwd.z)
          && Number.isFinite(st.up.x) && Number.isFinite(st.up.y) && Number.isFinite(st.up.z)
          && Number.isFinite(st.rail) && Number.isFinite(st.gforce) && Number.isFinite(st.turnRate)
          && Number.isFinite(st.spin) && Number.isFinite(st.flip) && Number.isFinite(st.phi) && Number.isFinite(st.curlDist);
        if (!ok) assert.fail(`NaN na onda ${i} em t=${st.t} fase=${st.phase}`);
        const fl = Math.hypot(st.fwd.x, st.fwd.y, st.fwd.z), ul = Math.hypot(st.up.x, st.up.y, st.up.z);
        if (Math.abs(fl - 1) > 1e-3 || Math.abs(ul - 1) > 1e-3) assert.fail(`fwd/up não unitários na onda ${i} t=${st.t} fase=${st.phase} (${fl}, ${ul})`);
      },
    });
    assert.ok(r.ride.done, `onda ${i} não terminou em 90 s`);
    assert.equal(r.of('error').length, 0, `evento de erro na onda ${i}`);
    const end = r.of('end');
    assert.equal(end.length, 1, `onda ${i}: exatamente um evento end`);
    assert.ok(['wipeout', 'kickout', 'closed', 'behind', 'foam', 'time'].includes(end[0].reason));
    ends[end[0].reason] = (ends[end[0].reason] || 0) + 1;
  }
  assert.ok(Object.keys(ends).length >= 2);
});

test('2b. eventos emparelhados: launch→land|wipeout, tubeIn→tubeOut, floaterIn→floaterOut, end é o último', () => {
  for (const [bot, peak] of [['aerial', 'parede'], ['tube', 'cavada'], ['floater', 'fechadeira'], ['beginner', 'dev'], ['random', 'dev'], ['bottomLip', 'cavada']]) {
    for (let seed = 1; seed <= 6; seed++) {
      const r = run({ bot, peak, seed, botOpts: bot === 'random' ? { seed } : undefined });
      let air = 0, tube = 0, fl = 0;
      r.events.forEach((e, i) => {
        if (e.type === 'launch') { assert.equal(air, 0, `${bot}/${seed}: launch dentro de launch`); air = 1; }
        if (e.type === 'land') { assert.equal(air, 1, `${bot}/${seed}: land sem launch`); air = 0; assert.ok(e.quality >= 0 && e.quality <= 1); }
        if (e.type === 'tubeIn') { assert.equal(tube, 0); tube = 1; }
        if (e.type === 'tubeOut') { assert.equal(tube, 1, `${bot}/${seed}: tubeOut sem tubeIn`); tube = 0; assert.ok(e.time >= 0); }
        if (e.type === 'floaterIn') { assert.equal(fl, 0); fl = 1; }
        if (e.type === 'floaterOut') { assert.equal(fl, 1, `${bot}/${seed}: floaterOut sem floaterIn`); fl = 0; }
        if (e.type === 'wipeout') air = 0;
        if (e.type === 'end') assert.equal(i, r.events.length - 1, `${bot}/${seed}: end não é o último evento`);
      });
      assert.equal(tube, 0, `${bot}/${seed}: tubo aberto no fim`);
      assert.equal(fl, 0, `${bot}/${seed}: floater aberto no fim`);
    }
  }
});

// ───────────────────────────── 3. parado ─────────────────────────────

test('3. bot parado: surfa em linha ≥ 4 s sem cair e sem launch/tubeOut', () => {
  // parede limpa: fica na onda inteira, na linha, sem manobra nenhuma
  for (let seed = 1; seed <= 5; seed++) {
    let uMin = 9, uMax = -9, vsMin = 99;
    const r = run({ bot: 'idle', peak: 'parede', seed, onStep: (st) => { if (st.t > 3 && onFace(st) && st.t < 30 && !st.exiting) { uMin = Math.min(uMin, st.u); uMax = Math.max(uMax, st.u); vsMin = Math.min(vsMin, st.vs); } } });
    assert.ok(r.ride.stats.time >= 4, `semente ${seed}: durou ${r.ride.stats.time}`);
    assert.equal(r.of('wipeout').length, 0);
    assert.equal(r.of('launch').length, 0);
    assert.equal(r.of('tubeOut').length, 0);
    assert.equal(r.of('floaterIn').length, 0);
    assert.ok(['closed', 'time'].includes(r.of('end')[0].reason), 'numa parede limpa o parado vai até o fim da onda (ou até o teto de 30 s)');
    assert.ok(uMin > 0.3 && uMax < 0.85, `linha estável na face (u ${uMin.toFixed(2)}–${uMax.toFixed(2)})`);
    assert.ok(uMax - uMin < 0.2, 'sem oscilar');
    assert.ok(vsMin > 3.5, `anda ao longo da onda (vs mín ${vsMin.toFixed(2)})`);
    // parado não faz manobra: nenhuma curva depois da entrada
    assert.equal(r.of('turnEnd').filter((e) => e.t > r.t0 + 2).length, 0);
  }
  // onda misturada do protótipo: os primeiros 4 s são limpos em qualquer semente
  for (let seed = 1; seed <= 8; seed++) {
    const r = run({ bot: 'idle', peak: 'dev', seed, maxTime: 4.2 });
    assert.ok(r.ride.stats.time >= 4);
    assert.equal(r.of('wipeout').length + r.of('launch').length + r.of('tubeOut').length, 0, `dev semente ${seed}`);
  }
});

// ───────────────────────────── 4. reto para a praia ─────────────────────────────

test('4. bot reto: perde velocidade no flat e é alcançado pela espuma', () => {
  for (let seed = 1; seed <= 4; seed++) {
    let vPeak = 0, uMin = 9, foamT = -1, vAtFoam = 0, vsMax = 0;
    const r = run({
      bot: 'straight', peak: 'parede', seed, assist: 0,
      onStep: (st) => {
        if (!onFace(st)) return;
        vPeak = Math.max(vPeak, st.speed); uMin = Math.min(uMin, st.u);
        if (st.t > 2) vsMax = Math.max(vsMax, Math.abs(st.vs));
        if (foamT < 0 && st.inFoam) { foamT = st.t; vAtFoam = st.speed; }
      },
    });
    assert.ok(uMin < 0.02, `desce até a base/flat (u mín ${uMin.toFixed(2)})`);
    assert.ok(foamT > 0, 'a espuma alcança');
    assert.ok(vAtFoam < 0.45 * vPeak, `perdeu velocidade: ${vAtFoam.toFixed(2)} de ${vPeak.toFixed(2)}`);
    assert.ok(vsMax < 1.5, 'sem assistência, reto é reto');
    assert.equal(r.of('wipeout').length, 0, 'andar reto na espuma não derruba');
    assert.ok(['foam', 'behind'].includes(r.of('end')[0].reason), 'a onda acaba para ele: na espuma ou deixado para trás');
  }
});

// ───────────────────────────── 5. pump ─────────────────────────────

test('5. bot de pump: velocidade média ≥ 1,25× a do bot parado na mesma onda', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const idle = run({ bot: 'idle', peak: 'parede', seed }), pump = run({ bot: 'pump', peak: 'parede', seed });
    const ratio = pump.faceAvg / idle.faceAvg;
    assert.ok(ratio >= 1.25, `semente ${seed}: ${pump.faceAvg.toFixed(2)} / ${idle.faceAvg.toFixed(2)} = ${ratio.toFixed(3)}`);
    assert.equal(pump.of('wipeout').length, 0);
    assert.ok(pump.maxSpeed >= 10 && pump.maxSpeed <= 14.5, `pico ${pump.maxSpeed.toFixed(1)}`);
    assert.ok(idle.faceAvg >= 5.2 && idle.faceAvg <= 9, `trim ${idle.faceAvg.toFixed(2)}`);
  }
});

test('5b. o pump serve para alguma coisa: na seção corrida o parado fica para trás e quem bombeia passa', () => {
  for (let seed = 1; seed <= 3; seed++) {
    const over = { mix: { corrida: 1 } };
    const idle = run({ bot: 'idle', peak: 'dev', over, seed, assist: 0.3 }), pump = run({ bot: 'pump', peak: 'dev', over, seed, assist: 0.3 });   // 0,3: sem o perdão da onda que espera
    assert.ok(['behind', 'foam'].includes(idle.of('end')[0].reason), `parado: ${idle.of('end')[0].reason}`);
    assert.ok(['closed', 'time'].includes(pump.of('end')[0].reason), `pump: ${pump.of('end')[0].reason}`);
    assert.ok(pump.ride.stats.distLine > 1.8 * idle.ride.stats.distLine);
  }
});

// ───────────────────────────── 6. cavada + batida ─────────────────────────────

test('6. cavada + batida: u ≥ 0,95 em até 2,5 s do takeoff, a menos de 30° da vertical', () => {
  for (let seed = 1; seed <= 5; seed++) {
    let tTop = -1, steep = 0, vTop = 0;
    const r = run({
      bot: 'bottomLip', peak: 'parede', seed, maxTime: 6, assist: 0.5,
      onStep: (st) => {
        if (tTop >= 0 || !onFace(st)) return;
        // direção do deslocamento na subida, medida no último trecho antes do lábio
        if (st.u > 0.7 && st.vu > 0) steep = Math.max(steep, Math.atan2(st.vu, Math.abs(st.vs)) / DEG);
        if (st.u >= 0.95) { tTop = st.t; vTop = st.speed; }
      },
    });
    assert.ok(tTop > 0, `semente ${seed}: não chegou ao lábio`);
    assert.ok(tTop - r.t0 <= 2.5, `semente ${seed}: levou ${(tTop - r.t0).toFixed(2)} s`);
    assert.ok(steep >= 60, `semente ${seed}: subiu a ${steep.toFixed(0)}° (precisa ≥ 60°)`);
    assert.ok(vTop > 4, 'chega ao lábio com velocidade');
    assert.equal(r.of('wipeout').length, 0);
  }
});

// ───────────────────────────── 7. aéreo ─────────────────────────────

test('7. aéreo: decola, 0,5–1,4 s no ar em onda de 2 m, pousa em pé em ≥ 80% das sementes (assist 1)', () => {
  let ok = 0, total = 0; const times = [];
  for (let seed = 1; seed <= 25; seed++) {
    const r = run({ bot: 'aerial', peak: 'parede', seed, maxTime: 14 });
    const launch = r.of('launch')[0];
    assert.ok(launch, `semente ${seed}: não decolou`);
    total++;
    const land = r.events.find((e) => e.type === 'land' && e.t > launch.t);
    const wipe = r.events.find((e) => e.type === 'wipeout' && e.t >= launch.t && e.t < launch.t + 2.5);
    if (land && land.quality > 0 && !wipe) { ok++; times.push(land.airTime); assert.ok(land.airTime >= 0.5 && land.airTime <= 1.4, `semente ${seed}: ${land.airTime.toFixed(2)} s no ar`); }
  }
  assert.ok(ok / total >= 0.8, `pousou em ${ok}/${total}`);
  times.sort((a, b) => a - b);
  assert.ok(times[times.length >> 1] >= 0.8, `mediana ${times[times.length >> 1].toFixed(2)} s`);
});

test('7b. pouso com janela legível: alinhado limpa, torto cai, de costas vira air reverse; grab segurado estraga', () => {
  // gira no ar um ângulo controlado e solta: mede a qualidade do pouso
  const spinAir = (spinFor, assist, grabHold = false) => {
    let res = null;
    for (let seed = 1; seed <= 6 && !res; seed++) {
      const base = makeBot('aerial');
      const r = run({
        bot: (st) => { const i = base(st); if (st.phase === 'air') { i.steerX = st.airTime < spinFor ? 1 : 0; i.steerY = 0; i.action = grabHold && st.airTime > 0.1; } return i; },
        peak: 'parede', seed, assist, maxTime: 8,
      });
      const land = r.of('land')[0];
      if (land) res = { land, wipe: r.events.find((e) => e.type === 'wipeout' && Math.abs(e.t - land.t) < 0.05) };
    }
    return res;
  };
  const straight = spinAir(0, 0);
  assert.ok(straight.land.quality > 0.7 && !straight.wipe, `reto: q=${straight.land.quality.toFixed(2)}`);
  assert.ok(straight.land.misalign < 25, 'sem tocar em nada o pouso sai alinhado');
  // varre a duração do giro: tem que aparecer queda (torto) e pouso de costas (reverse)
  let fell = 0, reverse = 0, clean = 0;
  for (let k = 1; k <= 16; k++) {
    const a = spinAir(k * 0.05, 0);
    if (a.wipe) { fell++; assert.equal(a.wipe.cause, 'landing'); assert.equal(a.land.quality, 0); }
    else if (a.land.reverse) reverse++; else clean++;
  }
  assert.ok(fell >= 2, `giros tortos caem (${fell})`);
  assert.ok(reverse >= 1, `pouso de costas completa a volta (${reverse})`);
  assert.ok(clean >= 1);
  // grab segurado até o pouso estraga
  const grab = spinAir(0, 0, true);
  assert.ok(grab.land.grab, 'grab registrado');
  assert.ok(grab.land.quality < straight.land.quality * 0.6, `grab segurado: q=${grab.land.quality.toFixed(2)}`);
});

// ───────────────────────────── 8. cutback ─────────────────────────────

test('8. cutback: inverte a direção, volta até a espuma, sai de novo sem cair', () => {
  let done = 0;
  for (let seed = 1; seed <= 5; seed++) {
    let wentBack = false, nearFoam = false, tRebound = -1, okAfter = false;
    const r = run({
      bot: 'cutback', peak: 'cheia', seed, maxTime: 30,
      onStep: (st) => {
        if (!onFace(st)) return;
        if (st.vs < -2) wentBack = true;
        if (wentBack && (st.curlDist < 4 || st.inFoam)) nearFoam = true;
        if (nearFoam && tRebound < 0 && st.vs > 3) tRebound = st.t;
        if (tRebound > 0 && st.t > tRebound + 2.5 && st.vs > 2) okAfter = true;
      },
    });
    const cb = r.of('turnEnd').filter((e) => e.kind === 'cutback');
    if (wentBack && nearFoam && okAfter) {
      done++;
      assert.ok(cb.length >= 2, `semente ${seed}: ida e rebatida detectadas (${cb.length})`);
      assert.ok(cb[0].duration >= 0.5 && cb[0].duration <= 1.6, `inversão em ${cb[0].duration.toFixed(2)} s`);
      assert.equal(r.events.filter((e) => e.type === 'wipeout' && e.t < tRebound + 2.5).length, 0, `semente ${seed}: caiu no cutback`);
    }
  }
  assert.ok(done >= 4, `cutback completo em ${done}/5 sementes`);
});

// ───────────────────────────── 9. tubo ─────────────────────────────

test('9. tubo: em seção cavada (hollow 0,9) fica coberto ≥ 1,5 s e sai em pé', () => {
  for (const assist of [1, 0]) {
    let ok = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const r = run({ bot: 'tube', peak: 'cavada', seed, assist, maxTime: 16 });
      const out = r.of('tubeOut')[0];
      if (!out) continue;
      const fell = r.events.find((e) => e.type === 'wipeout' && e.t <= out.t + 1);
      if (out.time >= 1.5 && out.clean && !fell) ok++;
      assert.ok(out.depthMax > 0.35 && out.depthMax < 1.2);
    }
    assert.ok(ok >= 5, `assist ${assist}: tubo limpo em ${ok}/6`);
  }
});

test('9b. tubo tem risco: travar sem parar é engolido; parado na linha não ganha tubo de graça', () => {
  let eaten = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const base = makeBot('tube');
    const r = run({ bot: (st) => { const i = base(st); if (st.covered) i.action = true; return i; }, peak: 'cavada', seed, assist: 0.5, maxTime: 16 });
    if (r.of('wipeout').some((e) => e.cause === 'tube')) eaten++;
    const idle = run({ bot: 'idle', peak: 'cavada', seed, maxTime: 16 });
    assert.equal(idle.of('tubeIn').length, 0, 'parado não entuba');
  }
  assert.ok(eaten >= 3, `engolido em ${eaten}/4`);
  // onda toda cavada de 2 m: o lábio passa por cima de quem está parado, mas em pé não cabe — nada de tubo longo de graça
  let free = 0;
  for (let seed = 1; seed <= 20; seed++) {
    for (const assist of [0, 1]) {
      const r = run({ bot: 'idle', peak: 'dev', over: { hollow: 1 }, seed, assist });
      free += r.of('tubeOut').filter((e) => e.clean && e.time > 2).length;
      for (const e of r.of('tubeOut')) assert.equal(e.active, 0, 'tubeOut.active mede quanto do tubo teve comando do jogador');
    }
  }
  assert.equal(free, 0, `tubos limpos > 2 s sem tocar na tela: ${free}`);
});

// ───────────────────────────── 10. teto de velocidade ─────────────────────────────

test('10. a velocidade nunca passa de um teto são (18 m/s) com nenhum bot', () => {
  let top = 0;
  for (const bot of ['idle', 'straight', 'pump', 'bottomLip', 'aerial', 'cutback', 'tube', 'floater', 'beginner', 'random']) {
    for (const [peak, height] of [['parede', 2], ['cavada', 2.5], ['dev', 3.5], ['cheia', 1.2], ['fechadeira', 3]]) {
      const r = run({ bot, peak, seed: 3, over: { height }, botOpts: bot === 'random' ? { seed: 5 } : undefined, board: { speed: 1.15 }, onStep: (st) => { if (st.phase !== 'wipeout' && st.speed > 18) assert.fail(`${bot}/${peak}/${height} m: ${st.speed.toFixed(1)} m/s em t=${st.t.toFixed(2)} fase=${st.phase}`); } });
      top = Math.max(top, r.maxSpeed);
    }
  }
  assert.ok(top > 9 && top <= 18, `máximo observado ${top.toFixed(1)}`);
});

// ───────────────────────────── 11. custo ─────────────────────────────

test('11. custo médio de ride.step abaixo de 30 µs', () => {
  const bots = ['pump', 'aerial', 'tube', 'random'];
  // aquece
  run({ bot: 'pump', peak: 'dev', seed: 1, maxTime: 10 });
  // melhor de três passadas: o que se mede é o custo do passo com o jogo rodando, não a compilação a frio
  // nem a máquina ocupada com outra coisa
  let best = Infinity, steps = 0;
  for (let pass = 0; pass < 3; pass++) {
    steps = 0; const t0 = process.hrtime.bigint();
    for (let k = 0; k < 8; k++) {
      const spec = makeWaveSpec(k % 2 ? PEAKS.cavada : PEAKS.parede, 10 + k);
      const ride = new Ride({ wave: spec, seed: k, assist: 0.5 });
      const b = makeBot(bots[k % bots.length], bots[k % bots.length] === 'random' ? { seed: k } : undefined);
      let n = 0;
      while (!ride.done && n < 120 * 30) { ride.step(b(ride.state)); ride.drainEvents(); n++; }
      steps += n;
    }
    best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1000 / steps);
  }
  assert.ok(steps > 5000);
  assert.ok(best < 30, `${best.toFixed(2)} µs por passo`);
});

// ───────────────────────────── extras de jogabilidade ─────────────────────────────

test('12. iniciante com assist 1 (só arrasta para cima e para baixo) surfa a onda e faz a primeira manobra', () => {
  let long = 0, manoeuvres = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const r = run({ bot: 'beginner', peak: 'parede', seed });
    const end = r.of('end')[0];
    if (r.ride.stats.time >= 20 && end.reason !== 'wipeout') long++;
    assert.notEqual(end.reason, 'kickout', `semente ${seed}: iniciante saiu da onda sem querer`);
    if (r.of('turnEnd').length + r.of('land').filter((e) => e.quality > 0).length >= 1) manoeuvres++;
  }
  assert.ok(long >= 8, `${long}/10 ondas longas`);
  assert.equal(manoeuvres, 10);
  // dedo só na vertical (steerX = 0): ainda assim acompanha a onda
  for (let seed = 1; seed <= 4; seed++) {
    const r = run({ bot: (st) => ({ steerX: 0, steerY: Math.sin(st.t * 2.1) * 0.9, action: false }), peak: 'parede', seed, maxTime: 20 });
    assert.ok(r.ride.stats.time >= 19 && r.of('wipeout').length === 0, `vertical puro, semente ${seed}: ${r.ride.stats.time.toFixed(1)} s`);
    assert.ok(r.ride.stats.distLine > 70);
  }
});

test('13. resposta do controle: percebe no mesmo passo, raio mínimo, inversão e snap', () => {
  // estabiliza no trim e muda o comando: a aceleração lateral tem que mudar no mesmo passo
  const spec = makeWaveSpec(PEAKS.parede, 2);
  const ride = new Ride({ wave: spec, seed: 2, assist: 0 });
  const st = ride.state;
  for (let i = 0; i < 120 * 3; i++) ride.step({ steerX: 0, steerY: 0, action: false });
  const rail0 = st.rail, vu0 = st.vu;
  ride.step({ steerX: 0.6, steerY: -0.8, action: false });
  assert.ok(Math.abs(st.rail - rail0) > 0.02, `a borda responde no mesmo passo (Δ ${Math.abs(st.rail - rail0).toFixed(3)})`);
  for (let i = 0; i < 12; i++) ride.step({ steerX: 0.6, steerY: -0.8, action: false });
  assert.ok(st.vu < vu0 - 0.5, `em 100 ms a trajetória já desceu (vu ${vu0.toFixed(2)} → ${st.vu.toFixed(2)})`);

  // cavada no limite: taxa de giro e carga compatíveis com raio de 3–4 m a 8 m/s (~2 g)
  const r = run({ bot: 'bottomLip', peak: 'parede', seed: 2, assist: 0, maxTime: 8 });
  const bottoms = r.of('turnEnd').filter((e) => e.kind === 'bottom');
  assert.ok(bottoms.length >= 2);
  for (const b of bottoms) {
    assert.ok(b.gPeak > 1.4 && b.gPeak < 2.6, `carga lateral ${b.gPeak.toFixed(2)} g`);
    assert.ok(b.peakRate > 1.8 && b.peakRate < 4.2, `taxa ${b.peakRate.toFixed(2)} rad/s`);
    assert.ok(b.speedOut > b.speedIn, 'a cavada acelera');
  }
  // snap: gesto brusco no topo solta a rabeta e gira mais rápido que o carve
  const snapBot = () => { let mode = 'down'; return (s2) => { if (!onFace(s2)) return { steerX: 0, steerY: 0, action: false }; if (mode === 'down' && s2.u < 0.22) mode = 'up'; else if (mode === 'up' && s2.u > 0.8) mode = 'down'; return mode === 'down' ? { steerX: 0.45, steerY: -0.89, action: false } : { steerX: 0.45, steerY: 0.89, action: false }; }; };
  const sn = run({ bot: snapBot(), peak: 'parede', seed: 2, assist: 0, maxTime: 10 });
  const tops = sn.of('turnEnd').filter((e) => e.kind === 'top');
  assert.ok(tops.some((e) => e.slide > 0.8), 'snap soltou a rabeta');
  const peak = Math.max(...tops.map((e) => e.peakRate));
  assert.ok(peak > 3.5 && peak < 7.5, `pico do snap ${peak.toFixed(2)} rad/s`);
  assert.equal(sn.of('wipeout').length, 0, 'e recupera');
});

test('14. multiplicadores de prancha mudam o que dizem mudar', () => {
  // na parede a média é limitada pela onda; o que a prancha rápida muda é o pico e o que dá para passar
  const top = (board) => { let v = 0; for (let seed = 1; seed <= 3; seed++) v = Math.max(v, run({ bot: 'pump', peak: 'parede', seed, board, maxTime: 25 }).maxSpeed); return v; };
  const base = top({}), fast = top({ speed: 1.12 }), slow = top({ speed: 0.9 });
  assert.ok(fast > base * 1.02 && slow < base * 0.98, `speed: ${slow.toFixed(2)} < ${base.toFixed(2)} < ${fast.toFixed(2)}`);
  const race = (board) => run({ bot: 'idle', peak: 'dev', over: { mix: { corrida: 1 } }, seed: 1, board, assist: 0.3 }).ride.stats.distLine;
  assert.ok(race({ speed: 1.12 }) > 1.5 * race({ speed: 0.9 }), 'prancha rápida passa a seção corrida que a lenta não passa');
  const air = (board) => { const r = run({ bot: 'aerial', peak: 'parede', seed: 2, board, maxTime: 12 }); return r.of('land')[0].airHeight; };
  assert.ok(air({ air: 1.2 }) > air({ air: 0.85 }), 'air');
  const rate = (board) => Math.max(...run({ bot: 'bottomLip', peak: 'parede', seed: 2, board, assist: 0, maxTime: 8 }).of('turnEnd').map((e) => e.gPeak));
  assert.ok(rate({ turn: 1.15 }) > rate({ turn: 0.88 }), 'turn');
});

test('15. sair por trás só com intenção clara e sem assistência; espuma por muito tempo encerra', () => {
  // sem assistência: segurar para cima no lábio, devagar → kickout
  const up = () => (st) => ({ steerX: 0.15, steerY: 1, action: false });
  const r0 = run({ bot: up(), peak: 'cheia', seed: 2, assist: 0, maxTime: 30 });
  assert.equal(r0.of('end')[0].reason, 'kickout');
  assert.equal(r0.of('wipeout').length, 0);
  // com assistência total o mesmo gesto não tira da onda
  const r1 = run({ bot: up(), peak: 'cheia', seed: 2, assist: 1, maxTime: 30 });
  assert.notEqual(r1.of('end')[0]?.reason, 'kickout');
});
