'use strict';
// Partes puras (sem navegador): quantização, empacotamento, ajustes e a matemática dos esquemas.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rng, isQuantized } = require('./input-_lib.cjs');

const load = (p) => import(`../../src/input/${p}`);
const DEG = Math.PI / 180;
const finger = (o) => ({ id: 1, touch: true, role: 'steer', x: 0, y: 0, x0: 0, y0: 0, sx: 0, sy: 0, t0: 0, t: 0, mode: '', dormant: false, stale: false, rebase: false, ...o });

test('quantize: sempre na grade de 1/127, dentro do círculo unitário, sem −0 nem NaN', async () => {
  const { quantize, makeIntent, packIntent, unpackIntent, STEER_STEPS } = await load('intent.js');
  assert.equal(STEER_STEPS, 127);
  const rand = rng(7);
  const out = makeIntent();
  const cases = [[0, 0], [1, 1], [-1, -1], [1, -1], [5, -9], [NaN, 0.3], [0.3, NaN], [Infinity, -Infinity], [-0.001, 0.001], [Math.SQRT1_2, Math.SQRT1_2], [undefined, null]];
  for (let i = 0; i < 20000; i++) cases.push([rand() * 2.6 - 1.3, rand() * 2.6 - 1.3]);
  for (const [x, y] of cases) {
    const action = rand() < 0.5;
    quantize(out, x, y, action);
    assert.ok(isQuantized(out.steerX) && isQuantized(out.steerY), `(${x}, ${y}) → (${out.steerX}, ${out.steerY})`);
    assert.ok(out.steerX * out.steerX + out.steerY * out.steerY <= 1, `módulo > 1 para (${x}, ${y})`);
    assert.ok(!Object.is(out.steerX, -0) && !Object.is(out.steerY, -0), 'zero negativo');
    assert.equal(out.action, action);
    // ida e volta do replay compacto
    const back = unpackIntent(packIntent(out));
    assert.deepEqual(back, out);
    // dentro do círculo, o erro de quantização é de no máximo meio passo
    if (Number.isFinite(x) && Number.isFinite(y) && x * x + y * y <= 0.98) {
      assert.ok(Math.abs(out.steerX - x) <= 0.5 / 127 + 1e-12 && Math.abs(out.steerY - y) <= 0.5 / 127 + 1e-12);
    }
  }
  assert.deepEqual(quantize(makeIntent(), 1, 0, 1), { steerX: 1, steerY: 0, action: true });
});

test('ajustes: valores inválidos não entram; chaves desconhecidas são ignoradas', async () => {
  const { DEFAULT_SETTINGS, mergeSettings } = await load('settings.js');
  const s = mergeSettings(DEFAULT_SETTINGS, { scheme: 'xyz', sensitivity: 99, deadZone: -1, curve: 'a', roles: 'lados', leftHanded: 'sim', radius: 5, lixo: 1, toqueAirSpin: 3, feedback: false });
  assert.equal(s.scheme, 'direcao'); assert.equal(s.sensitivity, 2.5); assert.equal(s.deadZone, 0); assert.equal(s.curve, DEFAULT_SETTINGS.curve);
  assert.equal(s.roles, 'lados'); assert.equal(s.leftHanded, false); assert.equal(s.radius, 24); assert.equal('lixo' in s, false);
  assert.equal(s.toqueAirSpin, 1); assert.equal(s.feedback, false);
  assert.deepEqual(mergeSettings(DEFAULT_SETTINGS, null), { ...DEFAULT_SETTINGS });
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS));
});

test('headingOf: recupera o rumo a partir de fwd em qualquer inclinação da face (u ∈ [−1, 1])', async () => {
  const { headingOf } = await load('schemes/common.js');
  for (let slope = 0; slope <= 90; slope += 15) {
    for (let h = -175; h <= 180; h += 5) {
      const c = Math.cos(h * DEG), s = Math.sin(h * DEG);
      // tu = (0, sin(slope), −cos(slope)): plano no pé (aponta para a onda), vertical no lábio
      const fwd = { x: c, y: s * Math.sin(slope * DEG), z: -s * Math.cos(slope * DEG) };
      const got = headingOf({ fwd }) / DEG;
      const d = Math.abs(((got - h + 540) % 360) - 180);
      assert.ok(d < 1e-6, `inclinação ${slope}°, rumo ${h}° → ${got}°`);
      assert.ok(Math.abs(headingOf({ vel: { x: fwd.x * 7, y: fwd.y * 7, z: fwd.z * 7 } }) / DEG - got) < 1e-6);
    }
  }
  assert.equal(headingOf({ heading: 1.25, fwd: { x: 1, y: 0, z: 0 } }), 1.25, 'state.heading tem prioridade');
  assert.equal(headingOf(null), 0); assert.equal(headingOf({}), 0); assert.equal(headingOf({ fwd: { x: 0, y: 0, z: 0 } }), 0);
});

test('esquemas puros: scheme.map(touches, surferState, settings) funciona fora do gerenciador', async () => {
  const { DEFAULT_SETTINGS } = await load('settings.js');
  const { direcao, borda, createUmToque } = await load('schemes/index.js');
  const S = { ...DEFAULT_SETTINGS };
  const env = (o) => ({ side: 1, now: 1000, radius: 64, air: false, ...o });

  // Direção: assinatura de três argumentos (ambiente padrão: side +1, raio 64)
  let it = direcao.map([finger({ x: 64, y: 0 })], null, S);
  assert.ok(Math.abs(it.steerX - 1) < 1e-9 && it.steerY === 0 && it.action === false);
  it = direcao.map([finger({ x: 0, y: -64 }), finger({ id: 2, role: 'action' })], null, S, env({ side: -1 }));
  assert.ok(Math.abs(it.steerY - 1) < 1e-9 && it.steerX === 0 && it.action === true);
  it = direcao.map([finger({ x: 32, y: 0 })], null, S, env({ side: -1 }));
  assert.ok(it.steerX < 0 && it.steerX > -0.5, 'meio raio com curva 1,35 fica abaixo de metade');
  assert.deepEqual(direcao.map([], null, S), { steerX: 0, steerY: 0, action: false });
  assert.deepEqual(direcao.map([finger({ x: 64, dormant: true })], null, S), { steerX: 0, steerY: 0, action: false }, 'dedo dormindo não comanda');
  // dedo extra não comanda
  assert.deepEqual(direcao.map([finger({ role: 'extra', x: 64 })], null, S), { steerX: 0, steerY: 0, action: false });

  // Borda: sem estado assume rumo 0; direita = horário na tela
  it = borda.map([finger({ x: 64 })], { heading: 0 }, S, env({ side: 1 }));
  assert.ok(Math.abs(it.steerX) < 1e-9 && Math.abs(it.steerY + 1) < 1e-9);
  it = borda.map([finger({ x: 64 })], { heading: 0 }, S, env({ side: -1 }));
  assert.ok(Math.abs(it.steerY - 1) < 1e-9);
  it = borda.map([finger({ x: 64 })], { heading: 0 }, { ...S, bordaInvert: true }, env({ side: 1 }));
  assert.ok(Math.abs(it.steerY - 1) < 1e-9, 'bordaInvert');
  it = borda.map([finger({ x: 64 })], { heading: 0 }, { ...S, bordaLead: 45 }, env({ side: 1 }));
  assert.ok(Math.abs(Math.atan2(it.steerY, it.steerX) / DEG + 45) < 1e-6, 'bordaLead');
  it = borda.map([finger({ x: 0, y: -64 })], { heading: 0 }, S, env());
  assert.deepEqual(it, { steerX: 0, steerY: 0, action: false });

  // Um toque: sem estado (fora de uma onda) é neutro; antes do primeiro toque fica na linha de descanso
  const um = createUmToque();
  assert.deepEqual(um.map([], null, S, env()), { steerX: 0, steerY: 0, action: false });
  assert.deepEqual(um.map([], { phase: 'face', u: 0.7 }, S, env()), { steerX: 0, steerY: 0, action: false }, 'linha de descanso = neutro');
  it = um.map([], { phase: 'face', u: 0.15 }, S, env());
  assert.ok(it.steerX > 0 && it.steerY > 0, 'abaixo da linha de descanso, sobe de volta');
  const f = finger({ t0: 1000 });
  um.down(f, S, env());
  it = um.map([f], { phase: 'face', u: 0.5 }, S, env({ now: 1000 }));
  assert.ok(Math.abs(Math.hypot(it.steerX, it.steerY) - S.toqueStart) < 1e-9, 'intensidade inicial no mesmo instante do toque');
  it = um.map([f], { phase: 'face', u: 0.5 }, S, env({ now: 1000 + S.toqueRamp * 1000 }));
  assert.ok(Math.abs(Math.hypot(it.steerX, it.steerY) - 1) < 1e-9);
  assert.ok(Math.abs(Math.atan2(it.steerY, it.steerX) / DEG - S.toqueUp) < 1e-6);
  // soltou: desce; toqueRestAfter segundos depois, volta para a linha de descanso
  um.up(f, S, env({ now: 1400 }), false);
  it = um.map([], { phase: 'face', u: 0.7 }, S, env({ now: 1500 }));
  assert.ok(it.steerX > 0 && it.steerY < 0, 'solto na face, desce');
  assert.ok(Math.abs(Math.atan2(it.steerY, it.steerX) / DEG + S.toqueDown) < 1e-6);
  it = um.map([], { phase: 'face', u: 0.7 }, S, env({ now: 1400 + S.toqueRestAfter * 1000 + 1 }));
  assert.deepEqual(it, { steerX: 0, steerY: 0, action: false }, 'descanso');
  assert.ok(um.map([], { phase: 'face', u: 0.7 }, { ...S, toqueRest: 0 }, env({ now: 99000 })).steerY < 0, 'toqueRest ≤ toqueLow desliga o descanso');
  // dedo segurado através de decolagem/pouso conta como solto
  const g = finger({ t0: 20000, stale: true });
  um.reset(); um.down(g, S, env({ now: 20000 })); um.up(finger({ t0: 19000 }), S, env({ now: 19900 }), false);
  it = um.map([g], { phase: 'face', u: 0.7 }, S, env({ now: 20100 }));
  assert.ok(it.steerY < 0, 'dedo segurado através de decolagem/pouso conta como solto');
  // no ar: puxar para baixo = flip (steerY −1); arrastar de lado escolhe o giro; só segurar = giro padrão
  const air = { phase: 'air' };
  assert.deepEqual(um.map([finger({ y: 40 })], air, S, env()), { steerX: 0, steerY: -1, action: false });
  assert.deepEqual(um.map([finger({ y: 40, stale: true })], air, S, env()), { steerX: 0, steerY: -1, action: false }, 'o dedo que vinha segurando também puxa o flip');
  assert.deepEqual(um.map([finger({ x: 40 })], air, S, env({ side: -1 })), { steerX: -1, steerY: 0, action: false });
  assert.deepEqual(um.map([finger({})], air, S, env()), { steerX: 1, steerY: 0, action: false });
  assert.deepEqual(um.map([finger({ stale: true })], air, S, env()), { steerX: 0, steerY: 0, action: false }, 'segurado desde a água: não gira sozinho');
  assert.deepEqual(um.map([finger({ y: -40 })], air, { ...S, invertY: true }, env()), { steerX: 0, steerY: -1, action: false });
});
