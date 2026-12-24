// Surfista do MARÉ ALTA: corpo humano com skinning (malha base MakeHuman, CC0), roupas por casca,
// prancha paramétrica e animação procedural dirigida pelo SurferState.
//
//   await loadSurferAssets();
//   const surfer = createSurfer({ body: 'f', skin, lycra, shorts, hair, stance, board: { model, colors, size } });
//   scene.add(surfer.group);
//   surfer.update(state, dt, events);
import * as THREE from 'three';
import { loadSurferAssets, surferAssetsReady } from './assets.js';
import { SurferBody } from './body.js';
import { Board, BOARD_MODELS } from './board.js';
import { Animator } from './animator.js';

export { loadSurferAssets, surferAssetsReady, BOARD_MODELS };

const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _m = new THREE.Matrix4();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c1 = new THREE.Vector3(), _c2 = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _bn = new THREE.Vector3();
const _q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
const LN = 16, LR = 5;

function makeLeash() {
  const pos = new Float32Array((LN + 1) * LR * 3), idx = [];
  for (let i = 0; i < LN; i++) for (let j = 0; j < LR; j++) { const a = i * LR + j, b = i * LR + (j + 1) % LR, c = a + LR, d = b + LR; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.45 }));
  mesh.frustumCulled = false; mesh.name = 'leash';
  return mesh;
}

/**
 * @param {{body?: 'm'|'f', skin?: string, lycra?: string|null, shorts?: string|object, hair?: string|object, hairStyle?: string,
 *   top?: string|null, bottom?: string, suit?: 'shortjohn'|null, stance?: 'regular'|'goofy',
 *   board?: {model?: string, colors?: {deck?: string, rail?: string, accent?: string}, size?: string|number}, place?: boolean}} [opts]
 *   `place: false` deixa a posição do grupo por conta de quem chama (o padrão repete a conta da GameView).
 */
export function createSurfer(opts = {}) {
  const group = new THREE.Group();
  group.name = 'surfista+prancha';
  const body = new SurferBody(opts);
  const board = new Board(opts.board || {});
  const anim = new Animator(body, board, { stance: opts.stance });
  const leash = makeLeash();
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.036, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.8, side: THREE.DoubleSide }));
  cuff.castShadow = true;
  group.add(board.group, body.group, leash, cuff);
  const place = opts.place !== false;
  let stance = opts.stance === 'goofy' ? 'goofy' : 'regular';

  function updateLeash() {
    const rig = anim.rig, goofy = rig.mirror, s = goofy ? 'L' : 'R';
    rig.pos('foot.' + s, _a); rig.pos('shin.' + s, _b);
    _t.copy(_b).sub(_a).normalize();
    cuff.position.copy(_a).addScaledVector(_t, 0.045); cuff.quaternion.setFromUnitVectors(Y, _t);
    _a.addScaledVector(_t, 0.045); _a.z -= 0.05;
    _b.copy(board.leashPlug).applyQuaternion(board.group.quaternion).add(board.group.position);
    const free = anim.bw.on && anim.phase === 'wipeout';
    if (free) { const d = _a.distanceTo(_b), sag = 0.5 * Math.max(0, 1 - d / 2.1) + 0.05; _c1.copy(_a).lerp(_b, 0.33); _c1.y -= sag; _c2.copy(_a).lerp(_b, 0.66); _c2.y -= sag; }
    else { _c1.copy(_a); _c1.y = Math.max(_b.y - 0.02, _a.y - 0.12); _c1.z -= 0.22; _c2.copy(_b); _c2.z -= 0.55; _c2.y -= 0.06; }
    const pa = leash.geometry.attributes.position, na = leash.geometry.attributes.normal;
    _bn.set(1, 0, 0);
    for (let i = 0; i <= LN; i++) {
      const t = i / LN, k = 1 - t;
      _p.set(0, 0, 0).addScaledVector(_a, k * k * k).addScaledVector(_c1, 3 * k * k * t).addScaledVector(_c2, 3 * k * t * t).addScaledVector(_b, t * t * t);
      _t.set(0, 0, 0).addScaledVector(_a, -3 * k * k).addScaledVector(_c1, 3 * k * k - 6 * k * t).addScaledVector(_c2, 6 * k * t - 3 * t * t).addScaledVector(_b, 3 * t * t);
      if (_t.lengthSq() < 1e-8) _t.set(0, 0, -1);
      _t.normalize();
      _n.crossVectors(_t, _bn); if (_n.lengthSq() < 1e-6) _n.set(0, 1, 0); _n.normalize(); _bn.crossVectors(_n, _t).normalize();
      for (let j = 0; j < LR; j++) {
        // a normal de um tubo é a direção radial: sai da mesma conta (computeVertexNormals alocava ~10 kB por quadro)
        const a = (j / LR) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), c = ca * 0.0045, s2 = sa * 0.0045, v = i * LR + j;
        pa.setXYZ(v, _p.x + _n.x * c + _bn.x * s2, _p.y + _n.y * c + _bn.y * s2, _p.z + _n.z * c + _bn.z * s2);
        na.setXYZ(v, _n.x * ca + _bn.x * sa, _n.y * ca + _bn.y * sa, _n.z * ca + _bn.z * sa);
      }
    }
    pa.needsUpdate = true; na.needsUpdate = true;
  }

  const api = {
    group, body, board, animator: anim,
    /**
     * Pose e posição a partir do SurferState (referencial da onda; o espelhamento por `side` é feito aqui,
     * igual ao da GameView). @param {object} state @param {number} dt @param {object[]} [events]
     */
    update(state, dt, events) {
      if (!state) return;
      if (events) for (const ev of events) anim.onEvent(ev);
      if (place && state.pos && state.fwd && state.up) {
        const s = state.side || 1;
        group.position.set(s * state.pos.x, state.pos.y, state.pos.z);
        _f.set(s * state.fwd.x, state.fwd.y, state.fwd.z);
        _u.set(s * state.up.x, state.up.y, state.up.z).normalize();
        _r.crossVectors(_u, _f); if (_r.lengthSq() < 1e-8) _r.set(1, 0, 0);
        _r.normalize(); _f.crossVectors(_r, _u).normalize();
        group.quaternion.setFromRotationMatrix(_m.makeBasis(_r, _u, _f));
      }
      anim.stance = state.stance || stance;
      anim.update(state, Math.min(0.1, Math.max(0, dt || 0)), group);
      updateLeash();
    },
    /** Eventos da simulação (opcional; `update` também aceita a lista). */
    onEvent(ev) { anim.onEvent(ev); },
    /** Recomeço de onda: zera molas e devolve a prancha aos pés. */
    reset() { anim.reset(); },
    /**
     * Troca visual, base ou prancha: { body, skin, lycra, shorts, hair, hairStyle, top, bottom, suit, stance, board }.
     * Só refaz o que mudou de verdade. O jogo chama isto a cada onda com a aparência de quem está na água; repetir a
     * mesma não reconstrói geometria, material nem a arte da prancha — logo não compila shader nem reenvia textura.
     * (Prancha: modelo, tamanho e cores. Corpo: o visual normalizado. Base: só a pose, nunca reconstrói.)
     */
    setLook(o = {}) {
      if (o.stance) { stance = o.stance === 'goofy' ? 'goofy' : 'regular'; anim.stance = stance; }
      if (o.board) {
        const bo = board.opts;
        if (o.board.model) bo.model = o.board.model;
        if (o.board.size !== undefined) bo.size = o.board.size;
        if (o.board.colors) bo.colors = { ...bo.colors, ...o.board.colors };
        board.sync();
      }
      const { board: _ignore, stance: _s, ...look } = o;
      if (Object.keys(look).length && body.setLook(look)) { group.add(body.group); anim.setBody(body); anim.reset(); }
    },
    /** Molhado 0..1 (brilho da pele e tecido escurecido). */
    setWet(w) { body.setWet(w); },
    dispose() { body.dispose(); board.dispose(); leash.geometry.dispose(); leash.material.dispose(); cuff.geometry.dispose(); cuff.material.dispose(); },
    debug: {
      get height() { return body.height; },
      point(name) { group.updateMatrixWorld(true); return anim.rig.pos(name).applyMatrix4(group.matrixWorld); },
      chestDir() { const r = anim.rig, q = r.qw[r.ix.chest1]; const v = new THREE.Vector3(0, 0, 1).applyQuaternion(q); if (r.mirror) v.x = -v.x; return v.applyQuaternion(group.quaternion); },
      info() { const i = anim.info; return `${i.phase} c=${(i.c || 0).toFixed(2)} tau=${(i.tau || 0).toFixed(2)} wy=${(i.wy || 0).toFixed(2)} ${i.grab || ''}`; },
      triangles() { let n = 0; group.traverse((o) => { if (o.isMesh && o.geometry.index) n += o.geometry.index.count / 3; }); return n; },
      stats() { return { ...anim.info, bodyTriangles: body.triangles, bones: body.bones.length }; },
    },
  };
  void _q;
  return api;
}
