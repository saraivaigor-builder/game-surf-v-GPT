// MARÉ ALTA — câmera de jogo (src/render/camera.js), sem WebGL: só a pose calculada.
// Rodar: node --test tests/render/render-camera.test.js
//
// Rodada 5: a view passou a entregar o marco da praia (`c.landmark`) em TODO quadro, e a câmera ganhou dois
// parâmetros — `yawLandmark` (retrato: ceder o rumo para o marco; DESLIGADO por padrão, custa a leitura da linha) e
// `liftBig` (paisagem, onda grande: subir a lente; LIGADO, 0,5 m). Os testes fixam: (1) receber o marco não muda a
// pose enquanto `yawLandmark` é 0; (2) cada parâmetro faz o que diz e só onde diz (medidas e decisão em
// docs/relatorios/render.md, rodada 5).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CameraRig } from '../../src/render/camera.js';
import { Wave, makeWaveSpec } from '../../src/sim/wave.js';
import { BEACHES, waveParams, defaultConditions } from '../../src/data/beaches.js';
import { buildScenery } from '../../src/render/scenery.js';

const RETRATO = 390 / 844, PAISAGEM = 844 / 390;

/** Onda, marco (no referencial da simulação) e estado de um surfista no meio da face, numa fração `f` da onda. */
function cena(id, side, f, size) {
  const b = BEACHES.find((x) => x.id === id);
  const g = buildScenery(b, { uniforms: {}, hora: 'manha' }, { res: 1, nivel: 'medio', hour: 'manha' });
  const m = g.userData.landmarks[0];
  const w = new Wave(makeWaveSpec(waveParams(b, { ...defaultConditions(b), ...(size ? { size } : {}) }), 5));
  const t = f * w.duration, s = Math.max(0, w.curlS(t)) + 7;
  const fr = w.frame(s, 0.45, t, {});
  const st = { phase: 'face', pos: { x: fr.x, y: fr.y, z: fr.z }, vel: { x: w.peelSpeed(s), y: 0, z: 0 }, speed: 8, covered: false };
  const shoreZ = Math.max(48, 85 + w.c * (w.duration + 4) - w.c * t);
  const marco = { x: g.userData.geographic ? side * m.x : m.x, y: m.y, z: shoreZ + m.z };
  return { w, t, s, st, marco, side };
}

/** Pose assentada (primeiro quadro, sem amortecimento) da câmera de jogo. */
function pose(c, aspect, { params = {}, marco = c.marco } = {}) {
  const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 9000), rig = new CameraRig(cam);
  Object.assign(rig.params, params);
  rig.snap();
  rig.update(1 / 60, { wave: c.w, state: c.st, side: c.side, t: c.t, aspect, landmark: marco });
  cam.updateMatrixWorld();
  const ndc = (p, dy = 0) => new THREE.Vector3(c.side * p.x, p.y + dy, p.z).project(cam);
  return { cam, rig, p: cam.position.toArray(), q: cam.quaternion.toArray(), fov: cam.fov, marco: ndc(c.marco), surfista: ndc(c.st.pos, 0.9) };
}
const dentro = (v) => v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;

test('padrão: receber o marco em todo quadro não muda a pose (retrato e paisagem, os dois lados, três praias)', () => {
  for (const id of ['arpoador', 'cacimba', 'itauna']) for (const side of [1, -1]) for (const aspect of [RETRATO, PAISAGEM]) for (const f of [0.2, 0.6]) {
    const c = cena(id, side, f);
    const a = pose(c, aspect), b = pose(c, aspect, { marco: null });
    assert.deepEqual(a.p, b.p, `${id} lado ${side} aspecto ${aspect.toFixed(2)}`);
    assert.deepEqual(a.q, b.q);
    assert.equal(a.fov, b.fov);
    assert.equal(a.rig.pull, 0);
    assert.ok(dentro(a.surfista), 'surfista no quadro');
  }
});

test('yawLandmark ligado: em retrato o marco do Arpoador (esquerda) entra no quadro; o surfista continua nele', () => {
  for (const f of [0.15, 0.4, 0.65]) {
    const c = cena('arpoador', 1, f);
    const antes = pose(c, RETRATO), depois = pose(c, RETRATO, { params: { yawLandmark: 22 } });
    assert.ok(!dentro(antes.marco) || Math.abs(antes.marco.x) > 1, 'sem ceder, o marco está fora');
    assert.ok(Math.abs(depois.marco.x) < 1 && depois.marco.z < 1, `f=${f}: marco em x=${depois.marco.x.toFixed(2)}`);
    assert.ok(depois.rig.pull > 5 && depois.rig.pull <= 22 + 1e-9, `cedeu ${depois.rig.pull.toFixed(1)}°`);
    assert.ok(dentro(depois.surfista));
  }
});

test('yawLandmark ligado: marco fora de alcance (ou do lado de trás) não mexe na câmera; em paisagem também não', () => {
  const P = { yawLandmark: 22 };
  for (const [id, side] of [['arpoador', -1], ['cacimba', 1], ['cacimba', -1]]) {
    const c = cena(id, side, 0.4);
    const a = pose(c, RETRATO), b = pose(c, RETRATO, { params: P });
    assert.equal(b.rig.pull, 0, `${id} lado ${side}: cedeu ${b.rig.pull}`);
    assert.deepEqual(a.p, b.p); assert.deepEqual(a.q, b.q);
  }
  const c = cena('arpoador', 1, 0.4);
  const a = pose(c, PAISAGEM), b = pose(c, PAISAGEM, { params: P });
  assert.deepEqual(a.p, b.p); assert.deepEqual(a.q, b.q);
});

test('yawLandmark ligado: o rumo cede aos poucos (amortecido), sem pulo de um quadro para o outro', () => {
  const c = cena('arpoador', 1, 0.4);
  const cam = new THREE.PerspectiveCamera(40, RETRATO, 0.1, 9000), rig = new CameraRig(cam);
  rig.snap();
  rig.update(1 / 60, { wave: c.w, state: c.st, side: 1, t: c.t, aspect: RETRATO, landmark: null });      // assentada sem marco
  rig.params.yawLandmark = 22;
  let ant = rig.pull, maior = 0;
  for (let i = 0; i < 600; i++) {
    rig.update(1 / 60, { wave: c.w, state: c.st, side: 1, t: c.t, aspect: RETRATO, landmark: c.marco });
    maior = Math.max(maior, Math.abs(rig.pull - ant)); ant = rig.pull;
  }
  assert.ok(maior < 0.5, `maior passo ${maior.toFixed(2)}° por quadro`);
  assert.ok(rig.pull > 10, `depois de 10 s cedeu ${rig.pull.toFixed(1)}°`);
});

test('liftBig (ligado por padrão, 0,5 m): sobe a lente só em paisagem e só em face grande; o surfista não sai do lugar', () => {
  const grande = cena('cacimba', 1, 0.5, 'grande'), pequena = cena('arpoador', 1, 0.5, 'pequeno');
  const SEM = { liftBig: 0 };
  assert.equal(new CameraRig(new THREE.PerspectiveCamera()).params.liftBig, 0.5);
  const a = pose(grande, PAISAGEM, { params: SEM }), b = pose(grande, PAISAGEM);
  const sobe = b.p[1] - a.p[1];
  assert.ok(sobe > 0.2 && sobe <= 0.5 + 1e-6, `Cacimba grande: lente subiu ${sobe.toFixed(2)} m`);
  assert.ok(dentro(b.surfista));
  assert.ok(Math.abs(b.surfista.x - a.surfista.x) < 0.02 && Math.abs(b.surfista.y - a.surfista.y) < 0.06,
    `surfista andou (${(b.surfista.x - a.surfista.x).toFixed(3)}, ${(b.surfista.y - a.surfista.y).toFixed(3)}) na tela`);
  // a lente mais alta olha mais de cima: o fundo sobe na tela mais do que a crista, e sobra morro acima dela
  const crista = (P) => { const q = grande.w.frame(grande.s + 6, 1, grande.t, {}); return new THREE.Vector3(grande.side * q.x, q.y, q.z).project(P.cam).y; };
  const antes = a.marco.y - crista(a), depois = b.marco.y - crista(b);
  assert.ok(depois > antes + 0.01, `folga do marco acima da crista: ${antes.toFixed(3)} → ${depois.toFixed(3)} (em meia-altura de tela)`);
  const c = pose(pequena, PAISAGEM, { params: SEM }), d = pose(pequena, PAISAGEM);
  assert.deepEqual(c.p, d.p, 'onda pequena: mesma câmera');
  const e = pose(grande, RETRATO, { params: SEM }), f = pose(grande, RETRATO);
  assert.deepEqual(e.p, f.p, 'retrato: mesma câmera');
});
