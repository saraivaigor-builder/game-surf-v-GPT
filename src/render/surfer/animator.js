// Animação procedural dirigida pela física. Não há clipes: a cada quadro a pose é montada a partir do
// SurferState em camadas (base, compressão, inclinação, antecipação, braços, tubo, aéreo, queda…),
// com molas para dar peso e atraso. Tudo é calculado no espaço da prancha (X esquerda, Y deck, Z bico)
// para a base regular; a goofy é o espelho.
import * as THREE from 'three';
import { Rig } from './rig.js';

const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** ruído suave −1..1, determinístico */
const noise = (t, seed) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return (hash(i + seed * 17.3) * (1 - u) + hash(i + 1 + seed * 17.3) * u) * 2 - 1; };

class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  step(target, dt, w, z = 1) { this.v += (w * w * (target - this.x) - 2 * z * w * this.v) * dt; this.x += this.v * dt; return this.x; }
  set(x) { this.x = x; this.v = 0; }
}
class Spring3 {
  constructor() { this.x = new THREE.Vector3(); this.v = new THREE.Vector3(); this.ok = false; }
  step(target, dt, w, z = 1) {
    if (!this.ok) { this.x.copy(target); this.v.set(0, 0, 0); this.ok = true; return this.x; }
    const k = w * w * dt, c = 2 * z * w * dt;
    this.v.x += k * (target.x - this.x.x) - c * this.v.x; this.v.y += k * (target.y - this.x.y) - c * this.v.y; this.v.z += k * (target.z - this.x.z) - c * this.v.z;
    this.x.addScaledVector(this.v, dt);
    return this.x;
  }
}

const V3 = () => new THREE.Vector3(), Q4 = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _v = V3(), _v2 = V3(), _v3 = V3(), _t = V3(), _q = Q4(), _q2 = Q4(), _qF = Q4(), _qInv = Q4(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
const _mx = V3(), _my = V3(), _mz = V3(), _cu = V3(), _hu = V3(), _dn = new THREE.Vector3(0, -1, 0);

function makePose() {
  return { hips: V3(), qH: Q4(), qC: Q4(), qHd: Q4(), ankL: V3(), ankR: V3(), qFL: Q4(), qFR: Q4(), kneeL: V3(), kneeR: V3(), handL: V3(), handR: V3(), elbL: V3(), elbR: V3(), palmL: V3(), palmR: V3(), curlL: 0.3, curlR: 0.3, toeL: 0, toeR: 0 };
}
function blendPose(a, b, t) {
  if (t <= 0) return a;
  for (const k of ['hips', 'ankL', 'ankR', 'kneeL', 'kneeR', 'handL', 'handR', 'elbL', 'elbR', 'palmL', 'palmR']) a[k].lerp(b[k], t);
  for (const k of ['qH', 'qC', 'qHd', 'qFL', 'qFR']) a[k].slerp(b[k], t);
  for (const k of ['curlL', 'curlR', 'toeL', 'toeR']) a[k] = lerp(a[k], b[k], t);
  return a;
}
/** q = inclinação(up) · Ry(yaw) · Rx(pitch) · Rz(roll) */
function orient(out, up, yaw, pitch, roll) {
  out.setFromUnitVectors(Y, up);
  _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
  return out.multiply(_q);
}
/** quaternion com +Z = dir e +Y ≈ up */
function lookQuat(out, dir, up) {
  _mz.copy(dir).normalize(); _mx.crossVectors(up, _mz);
  if (_mx.lengthSq() < 1e-8) _mx.set(1, 0, 0);
  _mx.normalize(); _my.crossVectors(_mz, _mx);
  return out.setFromRotationMatrix(_m.makeBasis(_mx, _my, _mz));
}

const GRABS = ['indy', 'mute', 'stalefish', 'slob'];

export class Animator {
  /**
   * @param {import('./body.js').SurferBody} body @param {import('./board.js').Board} board
   * @param {{stance?: 'regular'|'goofy'}} [opts]
   */
  constructor(body, board, opts = {}) {
    this.board = board;
    this.stance = opts.stance === 'goofy' ? 'goofy' : 'regular';
    this.A = makePose(); this.B = makePose();
    this.d = {};
    this.sp = { c: new Spring(0.3), g: new Spring(1), tau: new Spring(0), wy: new Spring(0), twist: new Spring(0), land: new Spring(0), look: new Spring(0), fa: new Spring(0) };
    this.up = new Spring3(); this.hL = new Spring3(); this.hR = new Spring3();
    this.qPrev = Q4(); this.pPrev = V3();
    /** prancha solta na queda (espaço do mundo) */
    this.bw = { on: false, p: V3(), q: Q4(), v: V3(), w: V3(), water: 0 };
    this.info = {};
    this.setBody(body);
    this.reset();
  }

  setBody(body) { this.body = body; this.rig = new Rig(body); }
  setBoard(board) { this.board = board; }

  reset() {
    this.T = 0; this.phase = ''; this.hasPrev = false;
    this.tPhase = 0; this.tDrop = -9; this.tAir = 0; this.tWipe = 0; this.tEnd = -9; this.tLand = -9;
    this.w = { air: 0, tube: 0, stall: 0, slide: 0, float: 0, flail: 0, grab: 0, prone: 0, claim: 0, wipe: 0, lay: 0, pop: 0, inWater: 0 };
    this.cause = ''; this.endReason = ''; this.airN = 0; this.grabKind = 'indy'; this.pending = {};
    for (const k of Object.keys(this.sp)) this.sp[k].set(k === 'c' ? 0.3 : k === 'g' ? 1 : 0);
    this.up.ok = false; this.hL.ok = false; this.hR.ok = false;
    this.bw.on = false;
    if (this.board) { this.board.group.position.set(0, 0, 0); this.board.group.quaternion.identity(); }
  }

  /** Eventos da simulação: só trazem informação extra; as transições de fase já disparam as reações. */
  onEvent(ev) {
    if (!ev) return;
    if (ev.type === 'wipeout') { this.pending.cause = ev.cause || ''; if (this.phase === 'wipeout' && this.tWipe < 0.15) this.cause = this.pending.cause; }
    else if (ev.type === 'land') { this.pending.impact = ev.impact; this.pending.quality = ev.quality; }
    else if (ev.type === 'end') { this.endReason = ev.reason || 'fim'; }
    else if (ev.type === 'turn') this.sp.land.v += 0.6 * clamp(ev.power || 0.5, 0, 1.5);
    else if (ev.type === 'floaterOut' && ev.impact) this.sp.land.v += clamp(ev.impact / 5, 0, 1) * 3;
  }

  _enter(phase, st, group) {
    const prev = this.phase;
    if (prev === 'wipeout') this.reset();
    this.phase = phase; this.tPhase = 0;
    if (phase === 'drop' && prev !== 'drop') this.tDrop = this.T;
    if (phase === 'air') {
      this.tAir = 0; this.w.pop = 1; this.airN++;
      // tipo de grab: nome vindo do estado, ou escolhido pelo contexto (variedade determinística)
      this.grabKind = typeof st.grab === 'string' && GRABS.includes(st.grab) ? st.grab : GRABS[(this.airN + (st.frontside ? 0 : 2)) % 4];
    }
    if (prev === 'air' && phase !== 'wipeout' && phase !== 'air') {
      const imp = this.pending.impact != null ? this.pending.impact : (st.impact || 2.5), q = this.pending.quality != null ? this.pending.quality : 0.7;
      this.sp.land.v += clamp(imp / 5, 0.25, 1) * (1.5 - 0.6 * q) * 7;
      this.tLand = this.T; this.pending.impact = null; this.pending.quality = null;
    }
    if (phase === 'wipeout') { this.tWipe = 0; this.cause = this.pending.cause || st.cause || this.cause || ''; this.pending.cause = ''; this._releaseBoard(st, group); }
    if (phase === 'out') this.tEnd = this.T;
  }

  /** Solta a prancha: passa a ter física própria no mundo, presa pelo leash. */
  _releaseBoard(st, group) {
    const b = this.bw, s = st.side || 1;
    b.on = true; b.p.copy(group.position); b.q.copy(group.quaternion);
    b.v.set(s * (st.vel ? st.vel.x : 0), st.vel ? st.vel.y : 0, st.vel ? st.vel.z : 0).multiplyScalar(0.55);
    _v.set(0, 1, 0).applyQuaternion(group.quaternion); b.v.addScaledVector(_v, 2.2); b.v.y += 2.4;
    const k = this.cause === 'landing' ? 1 : -1;
    b.w.set(5.5 * k, 1.5 + 2 * hash(this.airN + 3), 3.2 * (hash(this.airN + 7) - 0.5)).applyQuaternion(group.quaternion);
    b.water = group.position.y;
  }

  _boardPhysics(dt, group, ankleW) {
    const b = this.bw;
    // nível da água: a simulação afunda o surfista 0,15 m quando ele está na água
    const wy = group.position.y + 0.15 * this.w.inWater;
    b.water += (wy - b.water) * Math.min(1, dt * (this.w.inWater > 0.5 ? 6 : 0.5));
    if (b.p.y > b.water + 0.04) { b.v.y -= 9.81 * dt; b.v.multiplyScalar(1 - 0.25 * dt); b.w.multiplyScalar(1 - 0.5 * dt); }
    else {
      // na água: flutua, perde giro e deita
      b.v.y += ((b.water - b.p.y) * 60 - b.v.y * 9) * dt; b.v.x *= 1 - 3 * dt; b.v.z = b.v.z * (1 - 3 * dt) + 1.2 * dt;
      b.w.multiplyScalar(1 - 6 * dt);
      _v.set(0, 1, 0).applyQuaternion(b.q);
      _q.setFromUnitVectors(_v, _v.y >= 0 ? Y : _dn); _q2.identity().slerp(_q, Math.min(1, 5 * dt)); b.q.premultiply(_q2);
    }
    b.p.addScaledVector(b.v, dt);
    const wl = b.w.length();
    if (wl > 1e-4) { _q.setFromAxisAngle(_v.copy(b.w).multiplyScalar(1 / wl), wl * dt); b.q.premultiply(_q).normalize(); }
    // leash: 2,1 m a partir do tornozelo
    _v.copy(this.board.leashPlug).applyQuaternion(b.q).add(b.p);
    _v2.copy(ankleW).sub(_v); const dist = _v2.length(), max = 2.1;
    if (dist > max) { _v2.multiplyScalar((dist - max) / dist); b.p.add(_v2); b.v.addScaledVector(_v2, 4).multiplyScalar(0.9); }
    // mundo → local do grupo
    _qInv.copy(group.quaternion).invert();
    this.board.group.position.copy(b.p).sub(group.position).applyQuaternion(_qInv);
    this.board.group.quaternion.copy(_qInv).multiply(b.q);
  }

  /**
   * @param {object} st SurferState @param {number} dt @param {THREE.Object3D} group já posicionado (espaço do mundo)
   */
  update(st, dt, group) {
    const rig = this.rig, goofy = (st.stance || this.stance) === 'goofy', mx = goofy ? -1 : 1, side = st.side || 1;
    if (st.phase === 'bind') { rig.rest(); rig.apply(false); return; }
    if (st.phase !== this.phase) this._enter(st.phase, st, group);
    this.T += dt; this.tPhase += dt;
    // mundo no referencial da prancha (canônico: regular)
    _qInv.copy(group.quaternion).invert();
    const upL = _v.set(0, 1, 0).applyQuaternion(_qInv); upL.x *= mx;
    let tauRaw = null; const nrmL = _v2;
    if (st.nrm) { nrmL.set(side * st.nrm.x, st.nrm.y, st.nrm.z).applyQuaternion(_qInv); nrmL.x *= mx; tauRaw = nrmL.x; } else nrmL.copy(upL);
    let wyRaw = 0;
    if (this.hasPrev && this.pPrev.distanceToSquared(group.position) < 9) {
      if (dt > 1e-5) {
        _q.copy(this.qPrev).invert().multiply(group.quaternion); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
        wyRaw = clamp((2 * _q.y / dt) * mx, -14, 14);
      } else wyRaw = this.sp.wy.x;                                   // jogo pausado: mantém
    } else { this.up.ok = false; this.hL.ok = false; this.hR.ok = false; }   // primeiro quadro ou teleporte
    this.qPrev.copy(group.quaternion); this.pPrev.copy(group.position); this.hasPrev = true;
    const ph = st.phase, air = ph === 'air', wipe = ph === 'wipeout';
    if (tauRaw === null) tauRaw = clamp(-wyRaw * 0.3, -0.9, 0.9);
    if (air) tauRaw = 0;

    // ── molas e pesos (em subpassos, para qualquer dt) ──
    const n = Math.max(1, Math.ceil(dt / (1 / 90))), h = dt / n, sp = this.sp, w = this.w, d = this.d;
    const g = st.gforce == null ? 1 : st.gforce, bal = st.balance == null ? 1 : st.balance, slide = st.slide || 0;
    const tDrop = this.T - this.tDrop, grab = !!st.grab;
    const cT = ph === 'out' ? 0.18 : clamp((st.crouch == null ? 0.3 : st.crouch) + (st.covered ? 0.25 : 0) + (ph === 'drop' ? 0.4 * (1 - smooth(0.35, 1.0, tDrop)) : 0), 0, 1);
    // alvo do corpo: vertical do mundo + inclinação da borda em relação à superfície
    const tn = clamp(Math.max(Math.abs(tauRaw) * 1.2, (g - 1) / 1.3), 0, 1);
    // em trim o corpo fica quase na vertical; sob carga (curva) acompanha o deck inclinado
    // eixo do corpo no arco entre a normal do deck e a vertical: no máximo ~48° fora da vertical e ~55°
    // fora do deck (as pernas dobradas dão a folga); no ar e na queda acompanha a prancha
    const th = Math.acos(clamp(upL.y, -1, 1)), sth = Math.sin(th);
    if (air || wipe || sth < 1e-3) _t.set(0, 1, 0);
    else {
      const phi = Math.min(Math.max(th * (1 - clamp(0.15 + 0.5 * tn, 0, 0.65)), th - 48 * DEG), 55 * DEG), k = phi / th;
      const s0 = Math.sin((1 - k) * th) / sth, s1 = Math.sin(k * th) / sth;
      _t.set(upL.x * s1, s0 + upL.y * s1, upL.z * s1).normalize();
    }
    const to = (k, target, rate) => { w[k] += (target - w[k]) * Math.min(1, rate * h); };
    for (let i = 0; i < n; i++) {
      sp.c.step(cT, h, 13, 0.9); sp.g.step(clamp(g, 0, 3.5), h, 16, 0.8);
      sp.tau.step(tauRaw, h, 15, 0.85); sp.wy.step(wyRaw, h, 12, 1);
      sp.twist.step(clamp(sp.wy.x * 0.2 - sp.tau.x * 0.32, -0.7, 0.7), h, 11, 0.6);
      sp.land.step(0, h, 13, 0.55);
      sp.look.step(clamp(sp.wy.x * 0.3 - sp.tau.x * 0.25, -0.95, 0.95), h, 9, 1);
      sp.fa.step((st.stall || 0) * -0.11 + slide * 0.07 - (st.kick || 0) * 0.08 + (ph === 'floater' ? -0.03 : 0.015), h, 10, 0.9);
      this.up.step(_t, h, 13, 0.9);
      to('air', air ? 1 : 0, air ? 14 : 18); to('tube', st.covered ? 1 : 0, 7); to('stall', st.stall || 0, 8);
      to('slide', slide, 14); to('float', ph === 'floater' ? 1 : 0, 9); to('flail', ph === 'out' ? 0 : smooth(0.62, 0.15, bal), 10);
      to('grab', grab ? 1 : 0, grab ? 16 : 10); to('claim', ph === 'out' && this.T - this.tEnd < 2.2 && !/wipe|queda|caiu|fall/.test(this.endReason) ? 1 : 0, 7);
      to('lay', slide > 0.6 && sp.tau.x < -0.45 ? 1 : 0, 8); to('pop', 0, 9);
      to('inWater', wipe && this.tWipe > 0.25 && (!st.vel || Math.abs(st.vel.y) < 0.01) ? 1 : 0, 6);
    }
    this.up.x.normalize();
    if (air) this.tAir += dt;
    if (wipe) this.tWipe += dt;
    w.prone = ph === 'paddle' ? 1 : ph === 'drop' ? 1 - smooth(0.06, 0.42, tDrop) : 0;
    // agachamento efetivo: comando + carga + impacto do pouso + aéreo (encolhe, estica para pousar)
    let c = sp.c.x + 0.12 * (sp.g.x - 1) + sp.land.x + 0.1 * Math.abs(sp.tau.x) + 0.15 * w.float;
    c = Math.min(c, 0.86 + 0.14 * w.tube + sp.land.x);
    if (w.air > 0) {
      const fall = st.vel && st.vel.y < -1 && (st.airHeight == null || st.airHeight < 1.2) ? smooth(-1, -4.5, st.vel.y) : 0;
      const tuck = lerp(0.62 + 0.26 * w.grab, 0.34, fall * (1 - w.grab)) - 0.38 * w.pop;
      c = lerp(c, tuck, w.air);
    }
    d.c = clamp(c, 0, 1); d.tau = sp.tau.x; d.wy = sp.wy.x; d.twist = sp.twist.x; d.look = sp.look.x; d.fa = sp.fa.x; d.upL = upL; d.nrmL = nrmL;
    d.front = st.frontside == null ? true : !!st.frontside; d.speed = st.speed || 0; d.st = st;

    // ── pose ──
    const P = this.A;
    if (wipe) this._wipe(P, st);
    else {
      this._stand(P, st);
      if (w.prone > 0) { this._prone(this.B, st, w.prone); blendPose(P, this.B, w.prone); }
      // mãos com atraso (inércia dos braços); mais firmes quando agarram a borda
      const k = 17 + 22 * w.grab + 14 * w.prone;
      for (let i = 0; i < n; i++) { this.hL.step(P.handL, h, k, 0.82); this.hR.step(P.handR, h, k, 0.82); }
      P.handL.copy(this.hL.x); P.handR.copy(this.hR.x);
    }
    rig.fitHips(P.hips, P.qH, P.ankL, P.ankR, wipe ? 2 : 0.992, wipe ? 0 : 0.34);
    rig.torso(P.hips, P.qH, P.qC, P.qHd);
    rig.leg('L', P.ankL, P.qFL, P.kneeL, P.toeL); rig.leg('R', P.ankR, P.qFR, P.kneeR, P.toeR);
    rig.arm('L', P.handL, P.elbL, P.palmL, P.curlL); rig.arm('R', P.handR, P.elbR, P.palmR, P.curlR);
    rig.apply(goofy);
    // prancha solta na queda
    if (this.bw.on && wipe) {
      rig.pos(goofy ? 'foot.L' : 'foot.R', _v3).applyQuaternion(group.quaternion).add(group.position);
      for (let i = 0; i < n; i++) this._boardPhysics(h, group, _v3);
    }
    const I = this.info; I.c = d.c; I.tau = d.tau; I.wy = d.wy; I.air = w.air; I.grab = w.grab > 0.5 ? this.grabKind : ''; I.phase = ph;
  }

  // ── em pé: base, compressão, inclinação, braços, tubo, aéreo, floater, desequilíbrio ──
  _stand(P, st) {
    const rig = this.rig, S = rig.scale, bd = this.board, d = this.d, w = this.w, T = this.T;
    const c = d.c, tau = d.tau, up = this.up.x, upL = d.upL, nrmL = d.nrmL;
    const toeW = smooth(0.2, 0.8, tau), heelW = smooth(0.2, 0.8, -tau);
    // pés travados no deck
    const sw = clamp(bd.params.stance * S, 0.5, 0.74), ah = rig.ankleH + 0.005;
    const foot = (ank, q, z, yawDeg, lift) => {
      const yaw = yawDeg * DEG, tx = Math.sin(yaw), tz = Math.cos(yaw), cx = -0.012;
      ank.set(cx - tx * 0.082 * S, 0, z - tz * 0.082 * S);
      ank.y = bd.deckY(cx, z) + ah + Math.sin(lift) * 0.2 * S;
      q.setFromEuler(_e.set(lift, yaw, 0, 'YXZ'));
      return _t.set(tx, 0, tz);
    };
    const tuck = clamp(smooth(0.55, 1, c) * 0.8 + w.tube * (d.front ? 0.2 : 0.7), 0, 1);       // joelho de trás caído
    const tF = foot(P.ankL, P.qFL, sw / 2, -52, 0);
    P.kneeL.copy(tF).add(_v3.set(0.05, 0, -0.15 + 0.2 * heelW));
    const tB = foot(P.ankR, P.qFR, -sw / 2, -84 + 12 * w.slide, tuck * 0.55);
    P.kneeR.copy(tB).add(_v3.set(0, -0.35 * tuck, 0.5 + 0.55 * c + 0.4 * tuck));
    P.toeR = tuck * 0.5; P.toeL = 0;
    // quadril: sobre a base, na direção do equilíbrio
    const hipH = lerp(0.86, 0.385, Math.pow(c, 0.92)) * S;
    const wob = w.flail, n1 = noise(T * 3.1, 1), n2 = noise(T * 2.7, 2), n3 = noise(T * 3.7, 3);
    P.hips.set((0.03 + 0.11 * c) * (1 - 0.5 * toeW) * S - tau * 0.07 * S + wob * n1 * 0.07, bd.deckY(0, 0), d.fa * S + wob * n2 * 0.06 - w.lay * 0.08 * S).addScaledVector(up, hipH);
    // tronco
    const open = (32 - 8 * c + 10 * w.air) * DEG + d.twist * 0.38;
    const yawH = -90 * DEG + open, yawC = yawH + 12 * DEG + d.twist + wob * n3 * 0.35;
    const chestUp = _cu.copy(up).lerp(upL, 0.22 * (1 - w.air)).normalize();
    orient(P.qH, up, yawH, (4 + 22 * c - 8 * w.lay) * DEG + wob * n2 * 0.12, -d.fa * 0.7 + wob * n1 * 0.16);
    orient(P.qC, chestUp, yawC, (11 + 45 * c + 9 * toeW - 4 * heelW - 24 * w.lay - 8 * w.claim) * DEG + wob * n2 * 0.25, -d.fa * 0.9 + wob * n1 * 0.3 + 0.1 * w.lay);
    // cabeça: olha para onde vai (antecipa a curva)
    const ly = d.look * (1 - 0.5 * w.tube) + 0.25 * w.lay;
    _t.set(Math.sin(ly), -0.1 - 0.12 * c + 0.1 * w.tube - 0.25 * w.air * (1 - w.grab * 0.5), Math.cos(ly));
    lookQuat(P.qHd, _t, _hu.copy(chestUp).lerp(upL, 0.45 * (1 - w.air)).normalize());
    // braços: alvos no referencial do peito (x = para fora, y = cima, z = frente do corpo)
    rig.fitHips(P.hips, P.qH, P.ankL, P.ankR);
    rig.torso(P.hips, P.qH, P.qC, P.qHd);
    _qF.setFromUnitVectors(Y, chestUp); _q.setFromAxisAngle(Y, yawC); _qF.multiply(_q);
    const arm = (out, s, x, y, z) => out.set(s === 'L' ? x : -x, y, z).multiplyScalar(S).applyQuaternion(_qF).add(rig.shoulder[s]);
    const spread = clamp(Math.abs(tau) * 0.8 + w.slide * 0.8 + w.float * 0.5 + w.flail * 0.6 + smooth(8, 14, d.speed) * 0.2 + w.air * 0.3, 0, 1);
    arm(P.handL, 'L', 0.24 + 0.17 * spread, -0.27 + 0.2 * spread + 0.1 * toeW, 0.2 - 0.22 * heelW + 0.1 * toeW);
    arm(P.handR, 'R', 0.19 + 0.18 * spread - 0.2 * heelW, -0.3 + 0.2 * spread, 0.24 + 0.16 * heelW - 0.14 * w.slide);
    arm(P.elbL, 'L', 0.5, -0.5, -0.8).sub(rig.shoulder.L); arm(P.elbR, 'R', 0.5, -0.5, -0.8).sub(rig.shoulder.R);
    P.palmL.copy(up).negate(); P.palmR.copy(up).negate(); P.curlL = 0.25; P.curlR = 0.25;
    // plano da água em volta da prancha (no referencial da prancha)
    const waterY = (x, z) => clamp(-(nrmL.x * x + nrmL.z * z) / Math.max(0.3, nrmL.y), -0.3, 0.75);
    const mix = (out, x, y, z, k) => { if (k > 0) out.lerp(_t.set(x, y, z), clamp(k, 0, 1)); };
    // curva de frente (borda dos dedos): mão de trás busca a água
    mix(P.handR, -0.56 * S, waterY(-0.56, -0.2) + 0.03, -0.22 * S, toeW * 0.85 * (1 - w.air));
    // desequilíbrio: braços girando
    if (w.flail > 0.01) {
      const f = T * 11;
      mix(P.handL, P.handL.x + 0.1 * Math.cos(f), P.handL.y + 0.32 + 0.22 * Math.sin(f), P.handL.z + 0.2 * Math.sin(f + 1), w.flail);
      mix(P.handR, P.handR.x + 0.1 * Math.cos(f * 0.9 + 2), P.handR.y + 0.3 + 0.24 * Math.sin(f * 0.9 + 2.4), P.handR.z + 0.2 * Math.sin(f * 0.9), w.flail);
    }
    // travada: mão de trás na água do lado da parede
    const wall = d.front ? -1 : 1;
    if (w.stall > 0.01 && w.tube < 0.5) mix(P.handR, wall * 0.5 * S, waterY(wall * 0.5, -0.4) + 0.04, -0.42 * S, w.stall * 0.85 * (1 - w.air));
    // tubo: de frente, a mão de trás risca a parede; de costas, segura a borda de fora (pig dog)
    if (w.tube > 0.01) {
      if (d.front) { mix(P.handR, -0.6 * S, waterY(-0.6, -0.15) + 0.3, -0.18 * S, w.tube * 0.9); if (w.tube > 0.5) P.palmR.set(-1, 0, 0); }
      else {
        bd.railPoint(0.06 * S, -1, _t); mix(P.handR, _t.x - 0.02, _t.y + 0.05, _t.z, w.tube); P.curlR = lerp(P.curlR, 0.9, w.tube);
        mix(P.handL, 0.42 * S, waterY(0.5, 0.3) + 0.45, 0.42 * S, w.tube * 0.8); if (w.tube > 0.5) P.palmL.set(1, 0, 0);
      }
    }
    // layback: mão de trás apoia na água atrás
    mix(P.handR, 0.5 * S, waterY(0.5, -0.4) + 0.04, -0.4 * S, w.lay * 0.9);
    // aéreo: grab por IK na borda
    if (w.grab > 0.01) {
      const k = this.grabKind, hand = k === 'indy' || k === 'stalefish' ? 'R' : 'L';
      const z = (k === 'indy' ? -0.06 : k === 'mute' ? 0.08 : k === 'stalefish' ? -0.14 : 0.5 * sw + 0.16) * (k === 'slob' ? 1 : S);
      bd.railPoint(z, k === 'stalefish' ? 1 : -1, _t); _t.y += 0.035; _t.x *= 0.96;
      if (hand === 'R') { P.handR.lerp(_t, w.grab); P.curlR = lerp(P.curlR, 0.95, w.grab); P.palmR.set(0, -1, 0); arm(_t, 'L', 0.42, 0.22, 0.05); P.handL.lerp(_t, w.grab * 0.8); }
      else { P.handL.lerp(_t, w.grab); P.curlL = lerp(P.curlL, 0.95, w.grab); P.palmL.set(0, -1, 0); arm(_t, 'R', 0.4, 0.2, -0.05); P.handR.lerp(_t, w.grab * 0.8); }
    }
    // comemoração na saída: punho da frente para o alto
    if (w.claim > 0.01) { arm(_t, 'L', 0.16, 0.5, 0.12); P.handL.lerp(_t, w.claim); P.curlL = lerp(P.curlL, 1, w.claim); P.palmL.lerp(_v3.set(0, 0, 1).applyQuaternion(_qF), w.claim); }
  }

  // ── deitado: remada e começo do pop-up ──
  _prone(P, st, k) {
    const rig = this.rig, S = rig.scale, bd = this.board, T = this.T;
    const push = st.phase === 'drop' ? 1 : 0;                      // empurrando o deck para levantar
    const z0 = -0.1 * S, dy = bd.deckY(0, z0);
    P.hips.set(0, dy + (0.115 + 0.1 * push * (1 - k)) * S, z0);
    P.qH.setFromEuler(_e.set((90 - 6 * push) * DEG, 0, 0));
    P.qC.setFromEuler(_e.set((66 - 26 * push) * DEG, 0, 0));
    P.qHd.setFromEuler(_e.set(22 * DEG, 0, 0));
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, kick = push ? 0 : 0.05 * Math.sin(T * 5 + (sg > 0 ? 0 : Math.PI));
      P['ank' + s].set(sg * 0.1 * S, dy + 0.07 * S + kick, z0 - 0.84 * S);
      P['qF' + s].setFromEuler(_e.set(158 * DEG, 0, 0));
      P['knee' + s].set(sg * 0.1, -1, 0.1);
      P['toe' + s] = 0;
      const hand = P['hand' + s], f = T * 4.4 + (sg > 0 ? 0 : Math.PI), sn = Math.sin(f);
      if (push) { hand.set(sg * 0.2 * S, bd.deckY(0.2, 0.3) + 0.03, z0 + 0.4 * S); P['elb' + s].set(sg * 0.8, 0.5, -0.3); P['curl' + s] = 0.1; }
      else { hand.set(sg * (bd.halfWidth(0.4) + 0.1), dy + 0.1 - (sn > 0 ? 0.36 : 0.2) * sn, z0 + (0.58 + 0.34 * Math.cos(f)) * S); P['elb' + s].set(sg * 0.7, 0.7, -0.2); P['curl' + s] = 0.15; }
      P['palm' + s].set(0, -1, -0.4);
    }
  }

  // ── queda: solta da prancha, gira conforme a causa, afunda e volta à tona ──
  _wipe(P, st) {
    const rig = this.rig, S = rig.scale, T = this.T, t = this.tWipe, w = this.w, upL = this.d.upL;
    const cause = this.cause, inW = w.inWater;
    // eixo do tombo no referencial da prancha: de bico (pouso), para trás (tubo), de lado (espuma/desequilíbrio)
    const axis = cause === 'landing' || cause === 'nose' ? _v3.set(1, 0, 0.15) : cause === 'tube' ? _v3.set(-1, 0, 0.2) : _v3.set(0.25, 0, this.d.tau >= 0 ? 1 : -1);
    axis.normalize();
    const ang = (7.5 * t - 3.2 * t * t * (t < 1.1 ? 1 : 0)) * (t < 1.1 ? 1 : 0) + (t >= 1.1 ? 4.38 : 0);
    orient(P.qH, Y, -65 * DEG, 30 * DEG, 0); _q.setFromAxisAngle(axis, ang); P.qH.premultiply(_q);
    // na água: corpo na vertical, só cabeça e ombros de fora
    orient(_q2, upL, -65 * DEG + 0.4 * Math.sin(T * 0.9), 8 * DEG, 0.1 * Math.sin(T * 1.7));
    P.qH.slerp(_q2, inW);
    P.qC.copy(P.qH); _q.setFromAxisAngle(X, (25 - 20 * inW) * DEG + 0.3 * noise(T * 2.2, 5) * (1 - inW)); P.qC.multiply(_q);
    P.qHd.copy(P.qC); _q.setFromAxisAngle(X, -15 * DEG * inW); P.qHd.multiply(_q);
    const dunk = inW * (0.8 - 0.62 * smooth(0.5, 1.3, t - 0.5));
    P.hips.set(0, lerp(0.75, 0.3, smooth(0, 0.3, t)) * S, 0).addScaledVector(upL, -(dunk + 0.42 * inW) * S + 0.03 * Math.sin(T * 2.4) * inW);
    rig.torso(P.hips, P.qH, P.qC, P.qHd);
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, o = sg > 0 ? 0 : 3, f = T * 2.6 + o;
      const a1 = noise(T * 2.3, 7 + o), a2 = noise(T * 2.9, 8 + o), a3 = noise(T * 2.1, 9 + o);
      // braços: lançados para fora no ar; remando de leve na superfície depois
      _t.set(sg * (0.36 + 0.14 * a1), 0.22 + 0.3 * a2, 0.16 + 0.26 * a3).multiplyScalar(S).applyQuaternion(P.qC);
      _v3.set(sg * (0.4 + 0.07 * Math.sin(f)), 0.02 + 0.05 * Math.cos(f), 0.24 + 0.1 * Math.cos(f)).multiplyScalar(S).applyQuaternion(P.qC);
      P['hand' + s].copy(rig.shoulder[s]).add(_t.lerp(_v3, inW));
      P['elb' + s].set(sg * 0.5, -0.6, -0.6).applyQuaternion(P.qC); P['palm' + s].set(0, -1, 0).applyQuaternion(P.qC); P['curl' + s] = 0.15;
      // pernas: soltas no ar, pedalando na água
      const hj = rig.hipJoint[s];
      _t.set(hj.x + sg * (0.08 + 0.12 * a2), -0.6 + 0.16 * a3, 0.22 + 0.26 * a1);
      _v3.set(hj.x + sg * 0.06, -0.74 + 0.07 * Math.sin(f * 1.3), 0.1 + 0.18 * Math.cos(f * 1.3));
      P['ank' + s].copy(_t.lerp(_v3, inW)).multiplyScalar(S).applyQuaternion(P.qH).add(P.hips);
      P['knee' + s].set(sg * 0.25, 0, 1).applyQuaternion(P.qH);
      P['qF' + s].copy(P.qH); _q.setFromAxisAngle(X, 0.6); P['qF' + s].multiply(_q); P['toe' + s] = 0;
    }
  }
}
