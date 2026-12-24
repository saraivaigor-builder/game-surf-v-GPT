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
  // "Inverter vertical" não existe no Um toque (QA-52): com a opção ligada o flip continua sendo para BAIXO
  assert.deepEqual(um.map([finger({ y: 40 })], air, { ...S, invertY: true }, env()), { steerX: 0, steerY: -1, action: false }, 'invertY não pode inverter o flip do Um toque');
  assert.deepEqual(um.map([finger({ y: -40 })], air, { ...S, invertY: true }, env()), { steerX: 1, steerY: 0, action: false }, 'invertY: puxar para cima no Um toque não é flip');
});

test('no ar o comando de flip é sempre para baixo: inverter vertical só vale na água (Direção, Borda, gamepad)', async () => {
  const { DEFAULT_SETTINGS } = await load('settings.js');
  const { direcao, borda } = await load('schemes/index.js');
  const { GamepadInput } = await load('gamepad.js');
  const inv = { ...DEFAULT_SETTINGS, invertY: true };
  const env = (o) => ({ side: 1, now: 1000, radius: 64, air: false, ...o });
  for (const scheme of [direcao, borda]) {
    for (const S of [DEFAULT_SETTINGS, inv]) {
      const it = scheme.map([finger({ y: 64 })], { phase: 'air', heading: 0 }, S, env({ air: true }));
      assert.ok(Math.abs(it.steerY + 1) < 1e-9 && it.steerX === 0, `${scheme.id}, invertY ${S.invertY}: puxar para baixo no ar tem de dar steerY −1 (deu ${it.steerY})`);
      const up = scheme.map([finger({ y: -64 })], { phase: 'air', heading: 0 }, S, env({ air: true }));
      assert.ok(Math.abs(up.steerY - 1) < 1e-9, `${scheme.id}, invertY ${S.invertY}: puxar para cima no ar não pode virar comando de flip`);
    }
  }
  // na água a opção continua valendo no Direção
  assert.ok(Math.abs(direcao.map([finger({ y: 64 })], { phase: 'face' }, inv, env()).steerY - 1) < 1e-9, 'invertY na água: arrastar para baixo sobe a face');
  assert.ok(Math.abs(direcao.map([finger({ y: 64 })], { phase: 'face' }, DEFAULT_SETTINGS, env()).steerY + 1) < 1e-9);
  // com os eixos fixos do ar (é o que o gerenciador entrega quando há câmera), a mesma coisa
  const axes = { lx: 1, ly: 0, ux: 0, uy: 1 };
  assert.ok(Math.abs(direcao.map([finger({ y: 64, axes })], { phase: 'air' }, inv, env({ air: true })).steerY + 1) < 1e-9, 'eixos fixos do ar + invertY');
  // gamepad: analógico para baixo no ar = flip, com ou sem inverter; na água inverte
  const pad = new GamepadInput({ win: { performance: { now: () => 0 }, navigator: { getGamepads: () => [] }, addEventListener() {}, removeEventListener() {} }, onPause() {}, onActivity() {} });
  pad.connected = true; pad._lastPoll = 0; pad.x = 0; pad.y = -1;
  const out = { x: 0, y: 0, action: false };
  assert.equal(pad.read(env({ air: true }), inv, out).y, -1, 'gamepad no ar com invertY');
  assert.equal(pad.read(env({ air: false }), inv, out).y, 1, 'gamepad na água com invertY');
});

test('no ar, perto da borda da tela, o curso do gesto encolhe até caber (o puxão do flip não pode ficar fora do vidro)', async () => {
  const { DEFAULT_SETTINGS } = await load('settings.js');
  const { direcao, borda, createUmToque } = await load('schemes/index.js');
  const { airReach, EDGE } = await load('schemes/common.js');
  const S = DEFAULT_SETTINGS, R = 64, bounds = { left: 0, top: 0, right: 852, bottom: 393 };
  const air = (o) => ({ side: 1, now: 1000, radius: R, air: true, bounds, ...o });
  // com espaço de sobra, nada muda
  assert.equal(airReach(R, 200, 1, 0, 393), R);
  assert.equal(airReach(R, 200, -1, 0, 393), R);
  // faltou espaço: o curso é o espaço que há (menos a margem da borda); nunca menos que meio raio
  assert.equal(airReach(R, 393 - EDGE - 40, 1, 0, 393), 40);
  assert.equal(airReach(R, 393 - 5, 1, 0, 393), R / 2);
  assert.equal(airReach(R, EDGE + 40, -1, 0, 393), 40);
  for (const scheme of [direcao, borda]) {
    // polegar a 48 px da borda de baixo (40 de curso): puxar 40 px é o comando cheio; sem os limites seria só meio caminho
    const y0 = 393 - EDGE - 40;
    const full = scheme.map([finger({ x: 400, x0: 400, y0, y: y0 + 40 })], { phase: 'air', heading: 0 }, S, air());
    assert.ok(Math.abs(full.steerY + 1) < 1e-9, `${scheme.id}: puxão até a borda deveria ser o comando cheio (deu ${full.steerY})`);
    const blind = scheme.map([finger({ x: 400, x0: 400, y0, y: y0 + 40 })], { phase: 'air', heading: 0 }, S, air({ bounds: undefined }));
    assert.ok(blind.steerY > -0.7, `${scheme.id}: sem os limites o mesmo puxão não chegaria ao flip (deu ${blind.steerY})`);
    // no meio da tela o curso é o raio inteiro: 40 px não bastam
    const mid = scheme.map([finger({ x: 400, x0: 400, y0: 200, y: 240 })], { phase: 'air', heading: 0 }, S, air());
    assert.equal(mid.steerY, blind.steerY, `${scheme.id}: longe da borda o curso não pode mudar`);
    // para cima há espaço: o curso para cima continua o raio inteiro
    const up = scheme.map([finger({ x: 400, x0: 400, y0, y: y0 - 40 })], { phase: 'air', heading: 0 }, S, air());
    assert.equal(up.steerY, -blind.steerY, `${scheme.id}: o lado com espaço não encolhe`);
    // giro perto da borda direita
    const x0 = 852 - EDGE - 40;
    const spin = scheme.map([finger({ x0, x: x0 + 40, y0: 200, y: 200 })], { phase: 'air', heading: 0 }, S, air());
    assert.ok(Math.abs(spin.steerX - 1) < 1e-9, `${scheme.id}: giro até a borda direita deveria ser cheio (deu ${spin.steerX})`);
    // na água os limites não mexem em nada
    const face = direcao.map([finger({ x: 400, x0: 400, y0, y: y0 + 40 })], { phase: 'face' }, S, air({ air: false }));
    assert.equal(face.steerY, blind.steerY, 'na água o curso é sempre o raio');
  }
  // Um toque: o limiar do puxão (45% do curso) encolhe junto
  const um = createUmToque(), y0 = 393 - EDGE - 40;
  assert.deepEqual(um.map([finger({ x: 400, x0: 400, y0, y: y0 + 20 })], { phase: 'air' }, S, air()), { steerX: 0, steerY: -1, action: false }, 'Um toque: 20 px de puxão com 40 px de curso');
  assert.deepEqual(um.map([finger({ x: 400, x0: 400, y0: 200, y: 220 })], { phase: 'air' }, S, air()), { steerX: 1, steerY: 0, action: false }, 'Um toque: no meio da tela 20 px não são flip');
});

test('gerenciador: o puxão para baixo nascido no ar espera a trava da decolagem; o polegar que já vinha descendo passa direto', async () => {
  // A física recusa pelo voo inteiro o "para baixo" que aparece nos primeiros 0,10 s de voo (resto do gesto da
  // água). O gerenciador segura por settings.airPullGrace (0,12 s de voo) o puxão que nasce no ar, e não segura
  // o do polegar que já vinha descendo ao sair do lábio. Aqui só a parte do módulo; com a física, input-sim.cjs.
  const { bench } = require('./input-_sim.cjs');
  const CX = 400, CY = 240, N = { steerX: 0, steerY: 0, action: false }, DOWN = { steerX: 0, steerY: -1, action: false };
  const open = async (settings, state) => {
    const b = await bench({ settings: { scheme: 'direcao', ...settings }, state });
    b.hand.down(1, CX, CY); b.hand.move(1, CX, CY - b.R);           // polegar parado, apontando para cima
    for (let i = 0; i < 12; i++) b.tick();
    return b;
  };
  const fly = (b) => { b.state.phase = 'air'; if (typeof b.state.t === 'number') b.state.t += 1 / 60; return b.tick(); };
  const step = (b, ms) => { if (typeof b.state.t === 'number') b.state.t += ms / 1000; return b.tick(ms); };

  // 1) polegar parado na decolagem, puxão imediato: fica em zero até 0,12 s de voo, depois vale
  let b = await open({}, { t: 10 });
  try {
    assert.deepEqual(fly(b), N);
    assert.equal(b.input.debug().airHold, true);
    b.hand.move(1, CX, CY);                                          // um raio para baixo de onde estava
    assert.deepEqual(step(b, 16), N, 'o puxão dado junto com a decolagem foi para a física antes da hora');
    assert.deepEqual(step(b, 70), N, 'aos ~0,09 s de voo o puxão ainda tem de esperar');
    assert.deepEqual(step(b, 40), DOWN, 'passados 0,12 s de voo o puxão tem de valer');
    assert.equal(b.input.debug().airHold, false);
  } finally { b.close(); }

  // 2) giro, "para cima" e o segundo dedo não esperam nada
  b = await open({}, { t: 10 });
  try {
    fly(b);
    b.hand.move(1, CX + b.R, CY - b.R);
    assert.deepEqual(step(b, 16), { steerX: 1, steerY: 0, action: false }, 'o giro esperou');
    b.hand.move(1, CX, CY - 2 * b.R);
    assert.deepEqual(step(b, 16), { steerX: 0, steerY: 1, action: false }, '"para cima" esperou');
    b.hand.down(2, CX - 200, CY);
    assert.equal(step(b, 16).action, true, 'o segundo dedo esperou');
  } finally { b.close(); }

  // 3) polegar que já vinha descendo ao sair do lábio (a batida que virou decolagem): passa direto — a física
  //    é quem o recusa. Desce 0,8 raio em 50 ms antes de decolar e continua descendo.
  b = await open({}, { t: 10 });
  try {
    for (let i = 1; i <= 3; i++) { b.hand.move(1, CX, CY - b.R + i * 0.27 * b.R); step(b, 1000 / 60); }
    fly(b);
    assert.equal(b.input.debug().airHold, false, 'o resto do gesto da água foi tratado como puxão nascido no ar');
    b.hand.move(1, CX, CY + b.R);
    assert.deepEqual(step(b, 16), DOWN, 'o polegar que já vinha descendo tem de chegar à física como está');
  } finally { b.close(); }

  // 4) polegar descendo devagar (menos de 3 raios por segundo) não é "resto": o puxão espera
  b = await open({}, { t: 10 });
  try {
    for (let i = 1; i <= 3; i++) { b.hand.move(1, CX, CY - b.R + i * 0.03 * b.R); step(b, 1000 / 60); }   // 1,8 raio/s
    fly(b);
    assert.equal(b.input.debug().airHold, true);
  } finally { b.close(); }

  // 5) desligado (airPullGrace 0) e sem airRecenter: nada é segurado
  for (const settings of [{ airPullGrace: 0 }, { airRecenter: false }]) {
    b = await open(settings, { t: 10 });
    try {
      fly(b);
      assert.equal(b.input.debug().airHold, false, JSON.stringify(settings));
      b.hand.move(1, CX, CY + b.R);
      assert.deepEqual(step(b, 16), DOWN, JSON.stringify(settings));
    } finally { b.close(); }
  }

  // 6) estado sem relógio: vale o do navegador. Relógio do estado parado: o do navegador libera com folga (4×)
  b = await open({}, {});
  try {
    fly(b);
    b.hand.move(1, CX, CY);
    assert.deepEqual(b.tick(100), N);
    assert.deepEqual(b.tick(30), DOWN, 'sem state.t, 0,13 s de relógio do navegador têm de liberar o puxão');
  } finally { b.close(); }
  b = await open({}, { t: 10 });
  try {
    b.state.phase = 'air'; b.tick();
    b.hand.move(1, CX, CY);
    assert.deepEqual(b.tick(300), N, 'com o relógio da física parado o puxão não pode sair aos 0,3 s (câmera lenta)');
    assert.deepEqual(b.tick(200), DOWN, 'com o relógio da física parado o puxão ficou preso para sempre');
  } finally { b.close(); }

  // 7) pousou: a espera acaba, e a decolagem seguinte decide de novo
  b = await open({}, { t: 10 });
  try {
    fly(b);
    b.state.phase = 'face'; step(b, 16);
    assert.equal(b.input.debug().airHold, false);
    b.hand.move(1, CX, CY + 3 * b.R);
    assert.equal(step(b, 16).steerY, -1, 'na água "para baixo" não espera nada');
  } finally { b.close(); }
});

test('gerenciador: active diz se há comando do jogador agora (dedo de jogo), não o valor do Intent', async () => {
  const { bench } = require('./input-_sim.cjs');
  const CX = 400, CY = 240;
  // Um toque: o descanso do esquema dirige a prancha sem ninguém tocar — Intent não neutro, active falso
  let b = await bench({ settings: { scheme: 'umtoque' }, state: { u: 0.1 } });   // no pé da face: o descanso sobe de volta ao meio
  try {
    let it = b.tick();
    assert.ok(it.steerX !== 0 || it.steerY !== 0, 'o descanso do Um toque deveria dirigir sozinho neste ponto da face');
    assert.equal(b.input.active, false, 'ninguém tocou e active veio verdadeiro');
    b.hand.down(1, CX, CY); b.tick();
    assert.equal(b.input.active, true, 'dedo segurando e active falso');
    assert.equal(b.input.debug().active, true);
    // segurado através da decolagem: o Intent fica neutro (não vira giro), mas o dedo continua lá
    b.state.phase = 'air'; it = b.tick();
    assert.deepEqual(it, { steerX: 0, steerY: 0, action: false });
    assert.equal(b.input.active, true);
    b.state.phase = 'face';
    b.hand.up(1); it = b.tick();
    assert.ok(it.steerX !== 0 || it.steerY !== 0, 'solto, o Um toque deveria descer sozinho');
    assert.equal(b.input.active, false, 'soltou e active continuou verdadeiro');
  } finally { b.close(); }

  // Direção: dedo parado na zona morta é presença com Intent neutro; o segundo dedo sozinho também conta
  b = await bench({ settings: { scheme: 'direcao' } });
  try {
    assert.equal(b.input.active, false);
    b.hand.down(1, CX, CY);
    assert.deepEqual(b.tick(), { steerX: 0, steerY: 0, action: false });
    assert.equal(b.input.active, true);
    b.hand.down(2, CX - 200, CY); b.hand.up(1);
    assert.equal(b.tick().action, true);
    assert.equal(b.input.active, true, 'só o segundo dedo na tela e active falso');
    b.hand.up(2); b.tick();
    assert.equal(b.input.active, false);
    // comandos desligados (menus): falso mesmo com dedo na tela; ao ligar, volta
    b.hand.down(1, CX, CY);
    b.input.setEnabled(false);
    assert.equal(b.input.active, false, 'comandos desligados e active verdadeiro');
    b.input.setEnabled(true);
    assert.equal(b.input.active, true);
    b.hand.upAll();
  } finally { b.close(); }

  // pegada de dois polegares: dedo extra na metade de dirigir, com a direção já ocupada e depois solta, não conta
  b = await bench({ settings: { scheme: 'direcao', roles: 'lados' } });
  try {
    b.hand.down(1, 600, CY); b.hand.down(3, 650, CY + 40);          // os dois na metade direita (dirigir)
    assert.deepEqual(b.input.debug().fingers.map((f) => f.role), ['steer', 'extra']);
    b.hand.up(1); b.tick();
    assert.equal(b.input.active, false, 'só um dedo extra na tela e active verdadeiro');
    b.hand.upAll();
  } finally { b.close(); }
});

