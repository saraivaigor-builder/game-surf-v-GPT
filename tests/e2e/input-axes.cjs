'use strict';
// Direção com a câmera que o jogo realmente usa: o arrasto é lido nos eixos da face NA TELA (getAxes),
// não na horizontal/vertical do aparelho. Três camadas de teste:
//   1. a conta (src/input/axes.js e rawStick), pura;
//   2. o InputManager de verdade sobre o DOM de mentira de input-_sim.cjs, com relógio controlado;
//   3. a bancada no Chromium (toque pelo CDP em iPhone/iPad emulados e mouse no desktop).
// As câmeras são as que a direção mediu no jogo integrado (CAMERAS em input-_sim.cjs).
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openBench, closeBrowser, checkIntent, expectedMagnitude, quant, rng } = require('./input-_lib.cjs');
const { bench, axesOf, CAMERAS, DEG } = require('./input-_sim.cjs');

after(closeBrowser);

const load = (p) => import(`../../src/input/${p}`);
const finger = (o) => ({ id: 1, touch: true, role: 'steer', x: 0, y: 0, x0: 0, y0: 0, sx: 0, sy: 0, t0: 0, t: 0, mode: '', dormant: false, stale: false, rebase: false, axes: null, ...o });
const STEP = 1 / 127;
/** Todas as câmeras da tabela, com "subir" nas pontas e no meio da faixa medida. */
const TABLE = [];
for (const [name, c] of Object.entries(CAMERAS)) for (const up of new Set([c.up[0], (c.up[0] + c.up[1]) / 2, c.up[1]])) TABLE.push({ name, side: c.side, line: c.line, up });
/** Posição de tela a `r` px do centro, na direção `deg` (0° = direita, 90° = para CIMA na tela). */
const at = (cx, cy, deg, r) => [cx + Math.cos(deg * DEG) * r, cy - Math.sin(deg * DEG) * r];
const angOf = (it) => Math.atan2(it.steerY, it.steerX) / DEG;
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
/** Rumo (graus, espaço da face) que um polegar apontando para `deg` na tela pede com a câmera (line, up). */
function headingFor(deg, line, up) {
  const L = axesOf(line, up), dx = Math.cos(deg * DEG), dy = Math.sin(deg * DEG);
  const det = L.line.x * L.up.y - L.line.y * L.up.x;
  return Math.atan2((L.line.x * dy - L.line.y * dx) / det, (dx * L.up.y - dy * L.up.x) / det) / DEG;
}

// ───────────────────────── 1. a conta ─────────────────────────

test('eixos da tela: nas três câmeras medidas, arrastar para onde a crista aparece dá steerY +1; para onde a linha corre, steerX +1', async () => {
  const { direcao } = await load('schemes/index.js');
  const { DEFAULT_SETTINGS } = await load('settings.js');
  const { readAxes, makeAxes } = await load('axes.js');
  for (const c of TABLE) {
    const tag = `${c.name} (linha ${c.line}°, subir ${c.up}°)`;
    const axes = makeAxes();
    assert.ok(readAxes(axesOf(c.line, c.up), axes), `${tag}: base recusada`);
    const env = { side: c.side, now: 0, radius: 64, air: false };
    const drag = (deg, r = 64, S = DEFAULT_SETTINGS) => {
      const [x, y] = at(0, 0, deg, r);
      return direcao.map([finger({ x, y, axes })], null, S, env);
    };
    let it = drag(c.up);
    assert.ok(Math.abs(it.steerY - 1) < 1e-9 && Math.abs(it.steerX) < 1e-9, `${tag}: para a crista → (${it.steerX}, ${it.steerY})`);
    it = drag(c.line);
    assert.ok(Math.abs(it.steerX - 1) < 1e-9 && Math.abs(it.steerY) < 1e-9, `${tag}: pela linha → (${it.steerX}, ${it.steerY})`);
    it = drag(c.up + 180);
    assert.ok(Math.abs(it.steerY + 1) < 1e-9 && Math.abs(it.steerX) < 1e-9, `${tag}: para a base → (${it.steerX}, ${it.steerY})`);
    it = drag(c.line + 180);
    assert.ok(Math.abs(it.steerX + 1) < 1e-9 && Math.abs(it.steerY) < 1e-9, `${tag}: de volta para a espuma → (${it.steerX}, ${it.steerY})`);
    // qualquer rumo: o polegar aponta, na tela, para onde esse rumo aparece (cos·linha + sen·subir) e o
    // comando sai nesse rumo; a intensidade só depende do curso do polegar, igual em todas as direções
    const L = axesOf(c.line, c.up);
    for (let h = -180; h < 180; h += 15) {
      const sx = Math.cos(h * DEG) * L.line.x + Math.sin(h * DEG) * L.up.x, sy = Math.cos(h * DEG) * L.line.y + Math.sin(h * DEG) * L.up.y;
      const screen = Math.atan2(sy, sx) / DEG;
      for (const r of [20, 40, 64, 90]) {
        it = drag(screen, r);
        assert.ok(angDiff(angOf(it), h) < 1e-6, `${tag}: rumo ${h}° pedido na tela (${screen.toFixed(0)}°) saiu ${angOf(it).toFixed(2)}°`);
        assert.ok(Math.abs(Math.hypot(it.steerX, it.steerY) - expectedMagnitude(r, 64)) < 1e-9, `${tag}: intensidade a ${r} px depende da direção`);
      }
    }
    // invertY troca só o eixo de subir
    const inv = drag(c.up, 64, { ...DEFAULT_SETTINGS, invertY: true });
    assert.ok(Math.abs(inv.steerY + 1) < 1e-9 && Math.abs(inv.steerX) < 1e-9, `${tag}: invertY`);
    const invLine = drag(c.line, 64, { ...DEFAULT_SETTINGS, invertY: true });
    assert.ok(Math.abs(invLine.steerX - 1) < 1e-9, `${tag}: invertY mexeu na linha`);
    // zona morta e raio continuam valendo
    assert.deepEqual(drag(c.up, 6), { steerX: 0, steerY: 0, action: false }, `${tag}: dentro da zona morta`);
  }
});

test('eixos da tela: a base da câmera lateral dá exatamente o comando de antes; base nula, torta ou quase paralela é recusada', async () => {
  const { direcao } = await load('schemes/index.js');
  const { DEFAULT_SETTINGS } = await load('settings.js');
  const { readAxes, makeAxes, fixedAxes, AXES_MIN_DET } = await load('axes.js');
  const rand = rng(11);
  for (const side of [1, -1]) {
    const env = { side, now: 0, radius: 64, air: false };
    const lateral = fixedAxes(side, makeAxes());
    for (let i = 0; i < 4000; i++) {
      const x = (rand() - 0.5) * 300, y = (rand() - 0.5) * 300;
      const S = { ...DEFAULT_SETTINGS, invertY: rand() < 0.3 };
      const a = direcao.map([finger({ x, y })], null, S, env, {});
      const b = direcao.map([finger({ x, y, axes: lateral })], null, S, env, {});
      assert.ok(a.steerX === b.steerX && a.steerY === b.steerY, `lado ${side}, (${x}, ${y}): ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
    }
  }
  const out = makeAxes();
  const bad = [null, undefined, {}, { line: { x: 1, y: 0 } }, { line: { x: 0, y: 0 }, up: { x: 0, y: 1 } }, { line: { x: 1, y: 0 }, up: { x: 0, y: 0 } },
    { line: { x: NaN, y: 0 }, up: { x: 0, y: 1 } }, { line: { x: 1, y: 0 }, up: { x: Infinity, y: 1 } }, { line: { x: 1 }, up: { x: 0, y: 1 } },
    axesOf(150, 150), axesOf(150, 330), axesOf(150, 160), axesOf(150, 322), axesOf(0, 17), axesOf(0, 163)];
  for (const s of bad) assert.equal(readAxes(s, out), false, `aceitou ${JSON.stringify(s)}`);
  assert.deepEqual(out, makeAxes(), 'uma amostra recusada não pode mexer na base');
  assert.ok(Math.asin(AXES_MIN_DET) / DEG > 15 && Math.asin(AXES_MIN_DET) / DEG < 20, 'limite de paralelismo perto de 17°');
  for (const s of [axesOf(0, 18), axesOf(0, 162), axesOf(150, 35), axesOf(179, 88), axesOf(29, 149)]) assert.equal(readAxes(s, out), true);
  // o comprimento é ignorado: vetores de qualquer tamanho dão a mesma base
  const big = axesOf(150, 35); big.line.x *= 320; big.line.y *= 320; big.up.x *= 0.02; big.up.y *= 0.02;
  const a = makeAxes(), b = makeAxes();
  readAxes(big, a); readAxes(axesOf(150, 35), b);
  for (const k of ['lx', 'ly', 'ux', 'uy']) assert.ok(Math.abs(a[k] - b[k]) < 1e-12);
});

test('eixos da tela: acompanhar a câmera é um filtro suave — sem salto, sem base esticada, e espelhamento assume de uma vez', async () => {
  const { readAxes, makeAxes, followAxes, copyAxes, detAxes, AXES_MIN_DET } = await load('axes.js');
  const mk = (l, u) => { const b = makeAxes(); assert.ok(readAxes(axesOf(l, u), b)); return b; };
  const lineDeg = (b) => Math.atan2(b.ly, b.lx) / DEG, upDeg = (b) => Math.atan2(b.uy, b.ux) / DEG;
  // k = 0 não mexe; k = 1 chega
  let b = mk(150, 35);
  followAxes(b, mk(120, 5), 0);
  assert.ok(angDiff(lineDeg(b), 150) < 1e-9 && angDiff(upDeg(b), 35) < 1e-9);
  followAxes(b, mk(120, 5), 1);
  assert.ok(angDiff(lineDeg(b), 120) < 1e-9 && angDiff(upDeg(b), 5) < 1e-9);
  // troca de câmera: cada passo anda a mesma fração do que falta, sempre para o lado certo
  b = mk(150, 35);
  const target = mk(125, 62);
  let prevL = 25, prevU = 27;
  for (let i = 0; i < 400; i++) {
    followAxes(b, target, 0.033);
    const dl = angDiff(lineDeg(b), 125), du = angDiff(upDeg(b), 62);
    assert.ok(dl < prevL && du < prevU, `passo ${i}: afastou do alvo`);
    assert.ok(prevL - dl <= 0.033 * prevL + 1e-9, `passo ${i}: a linha saltou ${(prevL - dl).toFixed(3)}°`);
    assert.ok(Math.abs(Math.hypot(b.lx, b.ly) - 1) < 1e-9 && Math.abs(Math.hypot(b.ux, b.uy) - 1) < 1e-9, 'vetor deixou de ser unitário');
    prevL = dl; prevU = du;
  }
  assert.ok(prevL < 0.01 && prevU < 0.01, 'não convergiu');
  // espelhou (o determinante trocou de sinal): não há caminho suave, assume o alvo
  b = mk(150, 35);
  followAxes(b, mk(30, 145), 0.033);
  assert.ok(angDiff(lineDeg(b), 30) < 1e-9 && angDiff(upDeg(b), 145) < 1e-9, 'tela espelhada deveria assumir de uma vez');
  // pares ao acaso de bases válidas do mesmo lado: no caminho a base nunca fica esticada nem troca de lado
  const rand = rng(23);
  for (let i = 0; i < 3000; i++) {
    const from = makeAxes(), to = makeAxes();
    if (!readAxes(axesOf(rand() * 360, rand() * 360), from) || !readAxes(axesOf(rand() * 360, rand() * 360), to)) continue;
    if (detAxes(from) * detAxes(to) < 0) continue;
    const cur = copyAxes(makeAxes(), from);
    for (let n = 0; n < 60; n++) {
      followAxes(cur, to, 0.08);
      const det = detAxes(cur);
      assert.ok(Math.abs(det) >= AXES_MIN_DET - 1e-9 && det * detAxes(to) > 0, `base esticada no caminho (det ${det.toFixed(3)})`);
    }
  }
});

// ───────────────────────── 2. o gerenciador, com relógio controlado ─────────────────────────

/** Câmera de mentira que o teste gira à vontade. `calls` conta as chamadas de getAxes. */
function camera(line, up) {
  const cam = { value: axesOf(line, up), calls: 0, nul: false };
  cam.set = (l, u) => { cam.value = axesOf(l, u); };
  cam.get = () => { cam.calls++; return cam.nul ? null : cam.value; };
  return cam;
}
const CX = 426, CY = 236;

test('gerenciador: com getAxes, o dedo vai para a crista da tela e o comando sobe a face, nas três câmeras; sem câmera válida, vale getSide', async () => {
  for (const c of TABLE) {
    const tag = `${c.name} (linha ${c.line}°, subir ${c.up}°)`;
    const cam = camera(c.line, c.up);
    const b = await bench({ side: c.side, getAxes: cam.get });
    try {
      const go = (deg, r = b.R) => { if (b.hand.has(1)) b.hand.up(1); b.hand.down(1, CX, CY); b.hand.move(1, ...at(CX, CY, deg, r)); return b.tick(); };
      let it = go(c.up);
      checkIntent(assert, it, tag);
      assert.ok(it.steerY === 1 && Math.abs(it.steerX) <= STEP, `${tag}: para a crista → (${it.steerX}, ${it.steerY})`);
      it = go(c.line);
      assert.ok(it.steerX === 1 && Math.abs(it.steerY) <= STEP, `${tag}: pela linha → (${it.steerX}, ${it.steerY})`);
      it = go(c.up + 180);
      assert.ok(it.steerY === -1 && Math.abs(it.steerX) <= STEP, `${tag}: para a base → (${it.steerX}, ${it.steerY})`);
      // meio curso: mesma intensidade que na câmera lateral
      it = go(c.up, b.R * 0.5);
      assert.ok(Math.abs(Math.hypot(it.steerX, it.steerY) - expectedMagnitude(0.5, 1)) <= STEP, `${tag}: meio raio deu ${Math.hypot(it.steerX, it.steerY).toFixed(3)}`);
      // sensibilidade e inversão continuam valendo
      b.input.updateSettings({ sensitivity: 2, invertY: true });
      it = go(c.up, b.R * 0.5);
      assert.ok(it.steerY === -1 && Math.abs(it.steerX) <= STEP, `${tag}: sensibilidade 2 + invertY → (${it.steerX}, ${it.steerY})`);
      b.input.updateSettings({ sensitivity: 1, invertY: false });

      // sem resposta, com base degenerada, fora da onda ou com screenAxes desligado: câmera lateral de getSide
      const lateral = () => {
        let l = go(90);
        assert.deepEqual(l, { steerX: 0, steerY: 1, action: false }, `${tag}: reserva lateral, para cima`);
        l = go(0);
        assert.deepEqual(l, { steerX: c.side, steerY: 0, action: false }, `${tag}: reserva lateral, para a direita`);
      };
      cam.nul = true; lateral(); cam.nul = false;
      cam.set(c.line, c.line + 5); lateral();
      cam.value = { line: { x: 0, y: 0 }, up: { x: 0, y: 1 } }; lateral();
      cam.set(c.line, c.up);
      b.state.none = true; lateral(); b.state.none = false;
      b.input.updateSettings({ screenAxes: false }); lateral(); b.input.updateSettings({ screenAxes: true });
      it = go(c.up);
      assert.ok(it.steerY === 1 && Math.abs(it.steerX) <= STEP, `${tag}: a câmera voltou e o comando não`);
    } finally { b.close(); }
  }
  // sem a opção getAxes nada muda (é o comportamento da rodada anterior)
  const b = await bench({ side: -1 });
  try {
    b.hand.down(1, CX, CY); b.hand.move(1, CX - b.R, CY);
    assert.deepEqual(b.tick(), { steerX: 1, steerY: 0, action: false });
    assert.equal(b.input.debug().fingers[0].axes, null);
    assert.equal(b.input.debug().screenAxes, false);
  } finally { b.close(); }
});

test('gerenciador: a câmera não dá tranco — troca para a câmera do tubo vira um deslize de ~1 s; a respiração passa atenuada', async () => {
  const cam = camera(150, 35);
  const b = await bench({ side: -1, getAxes: cam.get });
  try {
    b.hand.down(1, CX, CY);
    b.hand.move(1, ...at(CX, CY, 35, b.R));           // polegar parado, apontando para a crista
    let it = b.tick();
    assert.deepEqual(it, { steerX: 0, steerY: 1, action: false });
    for (let i = 0; i < 30; i++) it = b.tick();
    assert.deepEqual(it, { steerX: 0, steerY: 1, action: false }, 'câmera parada: comando parado');

    // corte de câmera: os dois eixos giram 30° de um quadro para o outro. O polegar não se mexe; o que ele
    // pede passa, aos poucos, de "para a crista" (90°) para o rumo que aquela direção da tela vale agora
    cam.set(120, 5);
    const goal = headingFor(35, 120, 5), span = angDiff(goal, 90);
    assert.ok(span > 20 && span < 30, `o corte deveria mudar o pedido em 20–30° (mudou ${span.toFixed(1)}°)`);
    const first = b.tick();
    assert.ok(angDiff(angOf(first), 90) < 2.5, `no quadro do corte o comando saltou ${angDiff(angOf(first), 90).toFixed(1)}°`);
    let prev = angOf(first), maxStep = 0, t = 1 / 60, at05 = null;
    for (let i = 0; i < 240; i++) {
      it = b.tick(); t += 1 / 60;
      const a = angOf(it);
      maxStep = Math.max(maxStep, angDiff(a, prev)); prev = a;
      if (at05 == null && t >= 0.5) at05 = a;
      assert.ok(Math.abs(Math.hypot(it.steerX, it.steerY) - 1) <= 2 * STEP, 'a intensidade mexeu com a câmera');
    }
    // nenhum quadro gira o comando mais de ~1,5° (o critério de gesto brusco da física é > 60° em 90 ms)
    assert.ok(maxStep < 1.8, `maior salto do comando num quadro: ${maxStep.toFixed(2)}°`);
    // depois de uma constante de tempo (0,5 s) andou ~63% do caminho; no fim, chegou
    const done = angDiff(at05, 90) / span;
    assert.ok(done > 0.5 && done < 0.75, `em 0,5 s andou ${(done * 100).toFixed(0)}% do corte`);
    assert.ok(angDiff(prev, goal) < 1.2, `4 s depois o comando está a ${angDiff(prev, goal).toFixed(1)}° do rumo que o polegar pede com a câmera nova`);
    // o polegar aponta de novo para a crista (agora a 5°): steerY +1 sem esperar
    b.hand.up(1); b.hand.down(1, CX, CY); b.hand.move(1, ...at(CX, CY, 5, b.R));
    it = b.tick();
    assert.ok(it.steerY === 1 && Math.abs(it.steerX) <= STEP, 'toque novo deveria amostrar a câmera na hora');

    // respiração: "subir" oscila ±4° a cada 2,6 s; com o polegar parado o comando oscila menos que a câmera
    cam.set(150, 35);
    b.hand.up(1); b.hand.down(1, CX, CY); b.hand.move(1, ...at(CX, CY, 35, b.R));
    b.tick();
    let lo = 999, hi = -999; maxStep = 0; prev = 90; t = 0;
    for (let i = 0; i < 60 * 8; i++) {
      t += 1 / 60;
      cam.set(150, 35 + 4 * Math.sin(t * 2 * Math.PI / 2.6));
      const a = angOf(b.tick());
      if (t > 2.6) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
      maxStep = Math.max(maxStep, angDiff(a, prev)); prev = a;
    }
    assert.ok(hi - lo < 8 && hi - lo > 1, `oscilação do comando com a respiração: ${(hi - lo).toFixed(1)}° (a câmera oscila 8°)`);
    assert.ok(maxStep <= 1.2, `a respiração deu salto de ${maxStep.toFixed(2)}° num quadro`);

    // axesTau = 0: colado na câmera (sem filtro)
    b.input.updateSettings({ axesTau: 0 });
    cam.set(150, 35);
    b.hand.up(1); b.hand.down(1, CX, CY); b.hand.move(1, ...at(CX, CY, 35, b.R));
    b.tick();
    cam.set(120, 5);
    it = b.tick();
    assert.ok(angDiff(angOf(it), goal) < 1.2, 'axesTau 0 deveria seguir a câmera no mesmo quadro');
  } finally { b.close(); }
});

test('gerenciador: no ar os eixos são fixos — para baixo na tela é flip, de lado é giro — e a câmera não mexe no comando', async () => {
  for (const c of TABLE.filter((x) => x.name !== 'paisagemDireita')) {
    const tag = `${c.name} (subir ${c.up}°)`;
    const cam = camera(c.line, c.up);
    const b = await bench({ side: c.side, getAxes: cam.get });
    try {
      b.hand.down(1, CX, CY); b.hand.move(1, ...at(CX, CY, c.up, b.R));
      assert.equal(b.tick().steerY, 1);
      // decolou: o gesto recomeça do zero e passa a valer a tela
      b.state.phase = 'air';
      assert.deepEqual(b.tick(), { steerX: 0, steerY: 0, action: false }, `${tag}: o gesto da água vazou para o ar`);
      const [px, py] = at(CX, CY, c.up, b.R);
      b.hand.move(1, px, py + b.R);                     // puxa reto para baixo
      // o puxão nascido no ar espera a trava da decolagem (settings.airPullGrace, 0,12 s de voo) e então vale
      assert.deepEqual(b.tick(), { steerX: 0, steerY: 0, action: false }, `${tag}: o puxão dado junto com a decolagem foi para a física antes da hora`);
      assert.deepEqual(b.tick(120), { steerX: 0, steerY: -1, action: false }, `${tag}: puxar para baixo no ar`);
      b.hand.move(1, px + b.R, py);                     // arrasta para a direita da tela
      assert.deepEqual(b.tick(), { steerX: c.side, steerY: 0, action: false }, `${tag}: arrastar para a direita no ar`);
      cam.set(c.line + 40, c.up + 40);                  // a câmera acompanha o voo: nada muda
      for (let i = 0; i < 60; i++) assert.deepEqual(b.tick(), { steerX: c.side, steerY: 0, action: false }, `${tag}: a câmera mexeu no comando no ar`);
      // toque que nasce no ar: mesma regra
      b.hand.up(1); b.hand.down(1, CX, CY); b.hand.move(1, CX, CY + b.R);
      assert.deepEqual(b.tick(), { steerX: 0, steerY: -1, action: false }, `${tag}: toque novo no ar`);
      // pousou: recomeça do zero, já nos eixos da câmera de agora
      cam.set(c.line, c.up);
      b.state.phase = 'face';
      assert.deepEqual(b.tick(), { steerX: 0, steerY: 0, action: false });
      b.hand.move(1, ...at(CX, CY + b.R, c.up, b.R));
      const it = b.tick();
      assert.ok(it.steerY === 1 && Math.abs(it.steerX) <= STEP, `${tag}: depois do pouso, para a crista → (${it.steerX}, ${it.steerY})`);
    } finally { b.close(); }

    // sem airRecenter o gesto atravessa a decolagem: o comando não pode saltar (a física lê salto lateral como giro)
    const cam2 = camera(c.line, c.up);
    const b2 = await bench({ side: c.side, getAxes: cam2.get, settings: { airRecenter: false } });
    try {
      b2.hand.down(1, CX, CY); b2.hand.move(1, ...at(CX, CY, c.up - 25, b2.R));
      const before = b2.tick();
      b2.state.phase = 'air';
      assert.deepEqual(b2.tick(), before, `${tag}: sem airRecenter o comando mudou na decolagem`);
      cam2.set(c.line + 40, c.up + 40);
      for (let i = 0; i < 60; i++) assert.deepEqual(b2.tick(), before, `${tag}: sem airRecenter a câmera mexeu no comando no ar`);
    } finally { b2.close(); }
  }
});

test('gerenciador: getAxes só é chamada com um dedo dirigindo; Borda e Um toque não mudam com as câmeras medidas', async () => {
  const cam = camera(150, 35);
  const b = await bench({ side: -1, getAxes: cam.get });
  try {
    for (let i = 0; i < 200; i++) b.tick();
    assert.equal(cam.calls, 0, 'sem dedo na tela a câmera não é consultada');
    b.hand.down(2, 100, 300);                           // só o dedo de ação (papéis por lado)
    b.input.updateSettings({ roles: 'lados' });
    b.hand.upAll(); b.hand.down(2, 100, 300);
    assert.equal(b.input.debug().fingers[0].role, 'action');
    cam.calls = 0;
    for (let i = 0; i < 50; i++) b.tick();
    assert.equal(cam.calls, 0, 'dedo de ação não consulta a câmera');
    b.hand.down(1, 700, 300);
    for (let i = 0; i < 50; i++) b.tick();
    assert.ok(cam.calls >= 50 && cam.calls <= 52, `com um dedo dirigindo: ${cam.calls} chamadas em 50 passos`);
  } finally { b.close(); }

  for (const scheme of ['borda', 'umtoque']) {
    for (const c of TABLE) {
      const cam2 = camera(c.line, c.up);
      const withCam = await bench({ side: c.side, getAxes: cam2.get, settings: { scheme } });
      const got = [];
      const script = (bb, out) => {
        bb.state.heading = 0.4; bb.state.u = 0.5;
        bb.hand.down(1, CX, CY); out.push(bb.tick());
        for (const [dx, dy] of [[30, 0], [70, -20], [-40, 10], [-90, 60], [0, 0], [10, 80]]) { bb.hand.move(1, CX + dx, CY + dy); out.push(bb.tick(200)); }
        bb.state.phase = 'air'; out.push(bb.tick());
        bb.hand.move(1, CX + 10, CY + 180); out.push(bb.tick()); bb.hand.move(1, CX + 90, CY + 180); out.push(bb.tick());
        bb.state.phase = 'face'; out.push(bb.tick()); bb.hand.up(1); out.push(bb.tick(400));
      };
      try { script(withCam, got); } finally { withCam.close(); }
      const plain = await bench({ side: c.side, settings: { scheme } });
      const want = [];
      try { script(plain, want); } finally { plain.close(); }
      assert.deepEqual(got, want, `${scheme}, ${c.name}: a câmera mudou o comando`);
    }
  }

  // Borda: "para a direita gira no sentido horário NA TELA". Se um dia a câmera mostrar a face espelhada
  // em relação ao lado da onda, o sinal acompanha a câmera, não getSide.
  const mirrored = camera(30, 145);                     // face como numa esquerda…
  const bb = await bench({ side: -1, getAxes: mirrored.get, settings: { scheme: 'borda' } });   // …mas getSide diz direita
  try {
    bb.state.heading = 0;
    bb.hand.down(1, CX, CY); bb.hand.move(1, CX + bb.R, CY);
    assert.deepEqual(bb.tick(), { steerX: 0, steerY: -1, action: false }, 'horário na tela com a face não espelhada = rumo decrescente');
    assert.equal(bb.input.debug().hand, 1);
    mirrored.set(150, 35);
    assert.deepEqual(bb.tick(), { steerX: 0, steerY: 1, action: false });
    assert.equal(bb.input.debug().hand, -1);
  } finally { bb.close(); }
});

// ───────────────────────── 3. na bancada (Chromium) ─────────────────────────

const VIEWS = [
  { device: 'iPhone 15 paisagem', side: -1, line: 179, up: 88 },
  { device: 'iPhone 15 retrato', side: -1, line: 150, up: 31 },
  { device: 'iPhone 15 retrato', side: -1, line: 150, up: 39 },
  { device: 'iPhone SE retrato', side: -1, line: 150, up: 35 },
  { device: 'iPad (gen 7) retrato', side: 1, line: 29, up: 142 },
  { device: 'iPad (gen 7) retrato', side: 1, line: 29, up: 149 },
];

test('bancada: toque de verdade com a câmera medida — para a crista sobe, pela linha segue, no mesmo quadro do evento', async () => {
  for (const v of VIEWS) {
    const tag = `${v.device}, linha ${v.line}°, subir ${v.up}°`;
    const b = await openBench(v.device, { scheme: 'direcao', static: 1, side: v.side, axes: `${v.line},${v.up}`, trace: 1 });
    try {
      const { w, h } = await b.size();
      const R = (await b.snap()).debug.radius, cx = w / 2, cy = h * 0.6;
      const go = async (deg, r = R) => { await b.touch.down(1, cx, cy); await b.touch.drag(1, cx, cy, ...at(cx, cy, deg, r), 6); const s = await b.snap(); await b.touch.up(1); return s; };
      let s = await go(v.up);
      checkIntent(assert, s.intent, tag);
      assert.ok(s.intent.steerY === 1 && Math.abs(s.intent.steerX) <= STEP, `${tag}: para a crista → (${s.intent.steerX}, ${s.intent.steerY})`);
      assert.equal(s.debug.screenAxes, true);
      s = await go(v.line);
      assert.ok(s.intent.steerX === 1 && Math.abs(s.intent.steerY) <= STEP, `${tag}: pela linha → (${s.intent.steerX}, ${s.intent.steerY})`);
      s = await go(v.up + 180);
      assert.ok(s.intent.steerY === -1 && Math.abs(s.intent.steerX) <= STEP, `${tag}: para a base → (${s.intent.steerX}, ${s.intent.steerY})`);
      s = await go(v.line + 180);
      assert.ok(s.intent.steerX === -1 && Math.abs(s.intent.steerY) <= STEP, `${tag}: para a espuma → (${s.intent.steerX}, ${s.intent.steerY})`);
      // sem latência: o Intent lido dentro de cada touchmove já é o da posição nova, na base da câmera
      const trace = await b.page.evaluate(() => window.__input.trace.slice());
      const { readAxes, makeAxes, solveAxes } = await load('axes.js');
      const base = makeAxes(); readAxes(axesOf(v.line, v.up), base);
      let checked = 0, x0 = 0, y0 = 0;
      for (const e of trace) {
        if (e.type === 'touchstart') { x0 = e.x; y0 = e.y; continue; }
        if (e.type !== 'touchmove') continue;
        const dx = e.x - x0, dy = -(e.y - y0), d = Math.hypot(dx, dy);
        const m = expectedMagnitude(d, R), ab = solveAxes(base, dx, dy, {}), n = Math.hypot(ab.a, ab.b) || 1;
        assert.ok(Math.abs(e.steerX - quant(ab.a / n * m)) <= STEP + 1e-9 && Math.abs(e.steerY - quant(ab.b / n * m)) <= STEP + 1e-9,
          `${tag}: no evento em (${e.x.toFixed(0)}, ${e.y.toFixed(0)}) o Intent era (${e.steerX}, ${e.steerY})`);
        checked++;
      }
      assert.ok(checked >= 20, `${tag}: só ${checked} eventos conferidos`);
      assert.equal(s.counters.pause, 0, `${tag}: pausa durante o arrasto`);
      assert.deepEqual(b.errors, [], tag);
    } finally { await b.close(); }
  }
});

test('bancada: câmera trocada com o dedo na tela não dá tranco; no ar vale a tela; sem eixos válidos vale o lado', async () => {
  const b = await openBench('iPhone 15 retrato', { scheme: 'direcao', static: 1, side: -1, axes: '150,35' });
  try {
    const { w, h } = await b.size();
    const R = (await b.snap()).debug.radius, cx = w / 2, cy = h * 0.6;
    await b.touch.down(1, cx, cy);
    await b.touch.drag(1, cx, cy, ...at(cx, cy, 35, R), 6);
    let s = await b.snap();
    assert.deepEqual(s.intent, { steerX: 0, steerY: 1, action: false });
    // corte de câmera de 30° com o polegar parado: a primeira leitura depois do corte quase não mexe
    await b.page.evaluate(() => window.__input.setAxes(120, 5));
    s = await b.snap();
    assert.ok(angDiff(angOf(s.intent), 90) < 8, `logo depois do corte o comando já tinha girado ${angDiff(angOf(s.intent), 90).toFixed(1)}°`);
    // vai chegando aos poucos (lê o Intent a cada ~50 ms: a leitura é o que move o filtro, como no jogo)
    let prev = angOf(s.intent), maxStep = 0;
    for (let i = 0; i < 70; i++) { await b.wait(50); const a = angOf((await b.snap()).intent); maxStep = Math.max(maxStep, angDiff(a, prev)); prev = a; }
    const goal = headingFor(35, 120, 5);
    assert.ok(maxStep < 9, `maior salto entre leituras a ~50 ms: ${maxStep.toFixed(1)}° (o corte muda o pedido em ${angDiff(goal, 90).toFixed(0)}°)`);
    assert.ok(angDiff(prev, goal) < 2, `3,5 s depois o comando está a ${angDiff(prev, goal).toFixed(1)}° do rumo que o polegar pede com a câmera nova`);
    // decolou: o gesto recomeça e para baixo na tela é flip, com qualquer câmera
    await b.setMock({ phase: 'air' });
    s = await b.snap();
    assert.deepEqual(s.intent, { steerX: 0, steerY: 0, action: false });
    const [px, py] = at(cx, cy, 35, R);
    await b.touch.drag(1, px, py, px, py + R, 4);
    await b.wait(150);                                // o puxão nascido no ar espera 0,12 s de voo (a trava da decolagem)
    assert.deepEqual((await b.snap()).intent, { steerX: 0, steerY: -1, action: false }, 'puxar para baixo no ar');
    await b.touch.drag(1, px, py + R, px - R, py, 4);
    assert.deepEqual((await b.snap()).intent, { steerX: 1, steerY: 0, action: false }, 'arrastar para a esquerda no ar, numa direita');
    await b.setMock({ phase: 'face' });
    await b.touch.up(1);
    // câmera sem eixos válidos: câmera lateral de getSide
    await b.page.evaluate(() => { window.__input.cam.nul = true; });
    await b.touch.down(1, cx, cy);
    await b.touch.drag(1, cx, cy, cx, cy - R, 4);
    assert.deepEqual((await b.snap()).intent, { steerX: 0, steerY: 1, action: false }, 'sem eixos: para cima sobe');
    await b.touch.up(1);
    assert.equal((await b.snap()).counters.pause, 0);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('bancada: mouse no desktop segue os mesmos eixos da câmera; teclado continua como na câmera lateral', async () => {
  const b = await openBench(null, { scheme: 'direcao', static: 1, side: -1, axes: '150,35' });
  try {
    const R = (await b.snap()).debug.radius, cx = 640, cy = 400;
    const go = async (deg) => { await b.page.mouse.move(cx, cy); await b.page.mouse.down(); await b.page.mouse.move(...at(cx, cy, deg, R), { steps: 5 }); const s = await b.snap(); await b.page.mouse.up(); return s.intent; };
    let it = await go(35);
    assert.ok(it.steerY === 1 && Math.abs(it.steerX) <= STEP, `mouse para a crista → (${it.steerX}, ${it.steerY})`);
    it = await go(150);
    assert.ok(it.steerX === 1 && Math.abs(it.steerY) <= STEP, `mouse pela linha → (${it.steerX}, ${it.steerY})`);
    it = await go(215);
    assert.ok(it.steerY === -1 && Math.abs(it.steerX) <= STEP, `mouse para a base → (${it.steerX}, ${it.steerY})`);
    const kb = b.page.keyboard;
    await kb.down('ArrowUp'); assert.deepEqual((await b.snap()).intent, { steerX: 0, steerY: 1, action: false }); await kb.up('ArrowUp');
    await kb.down('ArrowLeft'); assert.deepEqual((await b.snap()).intent, { steerX: 1, steerY: 0, action: false }, 'seta para a esquerda numa direita = seguir a linha'); await kb.up('ArrowLeft');
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
