// Solucionador de pose: recebe alvos no espaço da prancha (quadril, tronco, cabeça, pés, mãos) e
// escreve as rotações locais dos ossos. Os ossos têm referencial de repouso alinhado ao mundo, então a
// rotação "de mundo" de cada osso é simplesmente a rotação em relação à pose de repouso.
// Tudo é resolvido para a base regular; a base goofy sai por espelhamento (troca E/D e reflete em X),
// o que mantém a anatomia intacta.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _n = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const ID = new THREE.Quaternion();

/** Quaternion do referencial ortonormal com x = dir e y ≈ n. */
function frameQuat(dir, n, out) {
  _x.copy(dir).normalize();
  _z.crossVectors(_x, n);
  if (_z.lengthSq() < 1e-10) _z.crossVectors(_x, Math.abs(_x.y) < 0.9 ? _y.set(0, 1, 0) : _y.set(1, 0, 0));
  _z.normalize();
  _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}

const SIDES = ['L', 'R'];

export class Rig {
  /** @param {import('./body.js').SurferBody} body */
  constructor(body) {
    this.body = body;
    const ix = body.index, R = body.rest;
    this.ix = ix; this.n = body.bones.length;
    /** rotação de mundo (em relação ao repouso) de cada osso */
    this.qw = body.bones.map(() => new THREE.Quaternion());
    /** posição de mundo (espaço do grupo) de cada osso */
    this.pw = body.bones.map((_, i) => R[i].clone());
    this.off = body.bones.map((_, i) => (body.parent[i] < 0 ? R[i].clone() : R[i].clone().sub(R[body.parent[i]])));
    this.scale = body.height / 1.759;
    // pares para o espelhamento
    this.pair = body.bones.map((b, i) => { const nm = b.name; if (nm.endsWith('.L')) return ix[nm.slice(0, -2) + '.R']; if (nm.endsWith('.R')) return ix[nm.slice(0, -2) + '.L']; return i; });
    const J = body.asset.json;
    this.limb = {};
    for (const s of SIDES) {
      // perna: coxa → joelho → tornozelo
      const hip = R[ix['thigh.' + s]], knee = R[ix['shin.' + s]], ank = R[ix['foot.' + s]];
      const d1 = knee.clone().sub(hip), d2 = ank.clone().sub(knee), nx = new THREE.Vector3(1, 0, 0);
      this.limb['leg' + s] = { l1: d1.length(), l2: d2.length(), q1: frameQuat(d1, nx, new THREE.Quaternion()).invert(), q2: frameQuat(d2, nx, new THREE.Quaternion()).invert() };
      // braço: ombro → cotovelo → punho
      const sh = R[ix['upperarm.' + s]], el = R[ix['forearm.' + s]], wr = R[ix['hand.' + s]];
      const a1 = el.clone().sub(sh), a2 = wr.clone().sub(el), an = new THREE.Vector3().crossVectors(a1, a2).normalize();
      const H = J.landmarks.hands[s];
      this.limb['arm' + s] = {
        l1: a1.length(), l2: a2.length(), q1: frameQuat(a1, an, new THREE.Quaternion()).invert(), q2: frameQuat(a2, an, new THREE.Quaternion()).invert(),
        axis1: a1.clone().normalize(), axis2: a2.clone().normalize(),
        palm: new THREE.Vector3().fromArray(H.palm), knuckle: new THREE.Vector3().fromArray(H.knuckle), fingers: new THREE.Vector3().fromArray(H.fingers),
        clavDir: sh.clone().sub(R[ix['clavicle.' + s]]).normalize(),
      };
    }
    this.legLen = this.limb.legL.l1 + this.limb.legL.l2;
    this.armLen = this.limb.armL.l1 + this.limb.armL.l2;
    this.ankleH = R[ix['foot.L']].y;
    this.hipJoint = { L: this.off[ix['thigh.L']].clone(), R: this.off[ix['thigh.R']].clone() };
    /** pontos úteis depois de torso(): ombros, cabeça, peito */
    this.shoulder = { L: new THREE.Vector3(), R: new THREE.Vector3() };
    this.mid = { L: new THREE.Vector3(), R: new THREE.Vector3() };
    this.curl = { L: 0.3, R: 0.3 };
    this.mirror = false;
  }

  _fk(name) { const i = this.ix[name], p = this.body.parent[i]; this.pw[i].copy(this.off[i]).applyQuaternion(this.qw[p]).add(this.pw[p]); return i; }

  /** Pose de repouso (bancada). */
  rest() {
    const b = this.body;
    for (let i = 0; i < this.n; i++) { b.bones[i].quaternion.identity(); this.qw[i].identity(); this.pw[i].copy(b.rest[i]); }
    b.bones[this.ix.hips].position.copy(this.off[this.ix.hips]);
  }

  /**
   * Tronco: quadril, coluna, pescoço e cabeça. Depois disso `shoulder.L/R`, `pos('head')` etc. valem.
   * @param {THREE.Vector3} hips posição do osso do quadril @param {THREE.Quaternion} qHips
   * @param {THREE.Quaternion} qChest @param {THREE.Quaternion} qHead
   */
  torso(hips, qHips, qChest, qHead) {
    const ix = this.ix, qw = this.qw;
    qw[ix.root].identity(); this.pw[ix.root].copy(this.off[ix.root]);
    this.pw[ix.hips].copy(hips); qw[ix.hips].copy(qHips);
    qw[ix.spine].copy(qHips).slerp(qChest, 0.22); this._fk('spine');
    qw[ix.spine1].copy(qHips).slerp(qChest, 0.5); this._fk('spine1');
    qw[ix.chest].copy(qHips).slerp(qChest, 0.8); this._fk('chest');
    qw[ix.chest1].copy(qChest); this._fk('chest1');
    // pescoço: no máximo ~75° entre peito e cabeça
    _q.copy(qChest).rotateTowards(qHead, 1.3);
    qw[ix.neck].copy(qChest).slerp(_q, 0.3); this._fk('neck');
    qw[ix.neck1].copy(qChest).slerp(_q, 0.62); this._fk('neck1');
    qw[ix.head].copy(_q); this._fk('head');
    for (const s of SIDES) {
      const ci = this._fk('clavicle.' + s); qw[ci].copy(qChest);
      this.shoulder[s].copy(this.off[ix['upperarm.' + s]]).applyQuaternion(qChest).add(this.pw[ci]);
    }
  }

  /** Aproxima o quadril dos pés quando as pernas não alcançam (e afasta quando dobram demais). */
  fitHips(hips, qHips, ankleL, ankleR, maxK = 0.992, minD = 0.34) {
    const max = this.legLen * maxK;
    for (let it = 0; it < 3; it++) {
      for (const s of SIDES) {
        const ank = s === 'L' ? ankleL : ankleR;
        _a.copy(this.hipJoint[s]).applyQuaternion(qHips).add(hips);
        _d.copy(ank).sub(_a); const d = _d.length();
        if (d > max) hips.addScaledVector(_d, (d - max) / d);
        else if (d < minD && d > 1e-5) hips.addScaledVector(_d, (d - minD) / d);
      }
    }
    return hips;
  }

  _ik(L, a, target, pole, out1, out2, mid) {
    _d.copy(target).sub(a);
    let d = _d.length();
    const max = (L.l1 + L.l2) * 0.9995, min = Math.abs(L.l1 - L.l2) + 0.02;
    if (d < 1e-6) { _d.set(0, -1, 0); d = min; }
    _d.normalize();
    if (d > max) d = max; else if (d < min) d = min;
    const x = (L.l1 * L.l1 - L.l2 * L.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L.l1 * L.l1 - x * x));
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_p.lengthSq() < 1e-8) { _p.set(0, 0, 1).addScaledVector(_d, -_d.z); if (_p.lengthSq() < 1e-8) _p.set(1, 0, 0); }
    _p.normalize();
    _b.copy(a).addScaledVector(_d, x).addScaledVector(_p, h);
    _c.copy(a).addScaledVector(_d, d);
    _n.crossVectors(_p, _d).normalize();
    mid.copy(_b);
    const b = _a.copy(_b).sub(a);
    frameQuat(b, _n, out1).multiply(L.q1);
    b.copy(_c).sub(_b);
    frameQuat(b, _n, out2).multiply(L.q2);
    return _c;
  }

  /**
   * Perna por IK. @param {'L'|'R'} s @param {THREE.Vector3} ankle @param {THREE.Quaternion} qFoot
   * @param {THREE.Vector3} kneeDir direção para onde o joelho aponta @param {number} [toeBend] rad, dedos dobrados para cima
   */
  leg(s, ankle, qFoot, kneeDir, toeBend = 0) {
    const ix = this.ix, qw = this.qw, L = this.limb['leg' + s];
    const ti = this._fk('thigh.' + s), t2 = ix['thigh2.' + s], si = ix['shin.' + s], fi = ix['foot.' + s], oi = ix['toes.' + s];
    this._ik(L, this.pw[ti], ankle, kneeDir, qw[ti], qw[si], this.mid[s]);
    qw[t2].copy(qw[ti]);
    this._fk('thigh2.' + s); this._fk('shin.' + s); this._fk('foot.' + s);
    qw[fi].copy(qFoot);
    qw[oi].copy(qFoot);
    if (toeBend) { _q.setFromAxisAngle(_x.set(1, 0, 0), -toeBend); qw[oi].multiply(_q); }
    this._fk('toes.' + s);
  }

  /**
   * Braço por IK. @param {'L'|'R'} s @param {THREE.Vector3} wrist @param {THREE.Vector3} elbowDir
   * @param {THREE.Vector3|null} palmDir para onde a palma deve olhar (ou null: neutra) @param {number} curl 0..1 dedos fechados
   */
  arm(s, wrist, elbowDir, palmDir, curl = 0.3) {
    const ix = this.ix, qw = this.qw, L = this.limb['arm' + s];
    const ci = ix['clavicle.' + s], qChest = qw[ix.chest1];
    // clavícula acompanha um pouco a direção do alvo
    _a.copy(wrist).sub(this.pw[ci]).normalize();
    _q.copy(qChest).invert(); _a.applyQuaternion(_q);
    _q2.setFromUnitVectors(L.clavDir, _a);
    _q3.copy(ID).slerp(_q2, 0.2);
    qw[ci].copy(qChest).multiply(_q3);
    const ui = this._fk('upperarm.' + s), u2 = ix['upperarm2.' + s], fi = ix['forearm.' + s], f2 = ix['forearm2.' + s], hi = ix['hand.' + s];
    this._ik(L, this.pw[ui], wrist, elbowDir, qw[u2], qw[fi], this.mid[s]);
    // torção do braço: o trecho de cima leva só parte dela
    const q1 = qw[u2];
    const ax = L.axis1, dt = q1.x * ax.x + q1.y * ax.y + q1.z * ax.z;
    _q.set(ax.x * dt, ax.y * dt, ax.z * dt, q1.w);
    if (_q.lengthSq() < 1e-8) _q.identity(); else _q.normalize();
    if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
    _q2.copy(_q).invert(); _q3.copy(q1).multiply(_q2);          // balanço puro
    _q2.copy(ID).slerp(_q, 0.45);
    qw[ui].copy(_q3).multiply(_q2);
    this._fk('upperarm2.' + s); this._fk('forearm.' + s);
    // punho: gira o antebraço para a palma olhar para onde foi pedido
    const q2 = qw[fi];
    let phi = 0;
    if (palmDir) {
      _a.copy(L.axis2).applyQuaternion(q2);                      // eixo do antebraço na pose
      _b.copy(L.palm).applyQuaternion(q2); _b.addScaledVector(_a, -_b.dot(_a));
      _c.copy(palmDir); _c.addScaledVector(_a, -_c.dot(_a));
      if (_b.lengthSq() > 1e-6 && _c.lengthSq() > 1e-4) {
        _b.normalize(); _c.normalize();
        phi = Math.atan2(_n.crossVectors(_b, _c).dot(_a), _b.dot(_c));
        phi = Math.max(-1.5, Math.min(1.5, phi));
      }
    }
    _a.copy(L.axis2).applyQuaternion(q2);
    qw[f2].setFromAxisAngle(_a, phi * 0.7).multiply(q2);
    qw[hi].setFromAxisAngle(_a, phi).multiply(q2);
    _q.setFromAxisAngle(_a, phi * 0.25).multiply(q2); qw[fi].copy(_q);
    this._fk('forearm2.' + s); this._fk('hand.' + s);
    this.curl[s] = curl;
    for (const nm of ['thumb1.', 'thumb2.', 'fingers1.', 'fingers2.']) { const i = ix[nm + s]; qw[i].copy(qw[hi]); }
  }

  /** Posição de um osso depois da solução (espaço do grupo; já espelhada se goofy). */
  pos(name, out = new THREE.Vector3()) {
    let i = this.ix[name];
    if (this.mirror) { i = this.pair[i]; out.copy(this.pw[i]); out.x = -out.x; return out; }
    return out.copy(this.pw[i]);
  }

  /** Converte as rotações de mundo em rotações locais dos ossos. `mirror` = base goofy. */
  apply(mirror) {
    this.mirror = mirror;
    const b = this.body, qw = this.qw, par = b.parent;
    for (let i = 0; i < this.n; i++) {
      const bone = b.bones[i], p = par[i];
      if (p < 0) { bone.quaternion.identity(); continue; }
      if (!mirror) { _q.copy(qw[p]).invert(); bone.quaternion.copy(_q).multiply(qw[i]); }
      else {
        const s = qw[this.pair[i]], sp = qw[this.pair[p]];
        _q.set(-sp.x, sp.y, sp.z, sp.w);                         // inverso do pai refletido
        _q2.set(s.x, -s.y, -s.z, s.w);
        bone.quaternion.copy(_q).multiply(_q2);
      }
    }
    const hp = this.pw[this.ix.hips], hb = b.bones[this.ix.hips];
    hb.position.set(mirror ? -hp.x : hp.x, hp.y, hp.z).sub(this.off[this.ix.root]);
    // dedos: fecham em torno do eixo dos nós
    for (const s of SIDES) {
      const L = this.limb['arm' + s], c = this.curl[mirror ? (s === 'L' ? 'R' : 'L') : s], sg = s === 'L' ? 1 : -1;
      b.bones[this.ix['fingers1.' + s]].quaternion.setFromAxisAngle(L.knuckle, sg * (0.1 + c * 1.15));
      b.bones[this.ix['fingers2.' + s]].quaternion.setFromAxisAngle(L.knuckle, sg * (0.1 + c * 1.25));
      b.bones[this.ix['thumb1.' + s]].quaternion.setFromAxisAngle(L.fingers, -sg * c * 0.5);
      b.bones[this.ix['thumb2.' + s]].quaternion.setFromAxisAngle(L.knuckle, sg * c * 0.5);
    }
  }
}
