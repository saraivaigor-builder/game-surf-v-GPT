// MARÉ ALTA — o surfista: um corpo com velocidade e direção sobre a superfície da onda.
// Simulação pura e determinística (sem DOM). Passo fixo DT. Tudo no referencial da onda.
//
// MODELO (resumo; detalhes em docs/relatorios/fisica.md)
//   A água é uma esteira que sobe a face: W = flow · tu. A prancha é uma lâmina sobre essa esteira.
//   R = V − W é a velocidade da prancha em relação à água. A borda/quilhas produzem uma força lateral L,
//   perpendicular a R (não realiza trabalho sobre R, só o gira); o arrasto age contra R; a gravidade age
//   no plano tangente. Como V = R + W, girar R perto da base (onde W é forte) converte a velocidade que
//   a prancha tem sobre a água em velocidade ao longo da onda: é daí que saem o trim, a cavada que
//   acelera e o pump. No lábio W é fraco: curvar lá em cima cobra velocidade.
//   O jogador aponta para onde quer IR (direção de V); o controlador descobre para onde a prancha
//   precisa apontar (direção de R) para que V = |R|·R̂ + W saia na direção pedida.

import { G } from './wave.js';
import { clamp, lerp, smooth, wrapPi } from '../core/math.js';
import { RNG } from '../core/rng.js';
import { DT, K as K_DEFAULT } from './constants.js';

const PI = Math.PI, TWO_PI = PI * 2, DEG = PI / 180;
const BIG = 1e9;
const _p = {}, _q = {}, _h = {};
const sgn = (x) => (x < 0 ? -1 : 1);

/** Cria um SurferState zerado (ver docs/ARQUITETURA.md §7; campos extras documentados no relatório). */
export function makeSurferState(side = 1, stance = 'regular') {
  return {
    t: 0, phase: 'drop', s: 0, u: 0,
    pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, speed: 0,
    fwd: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 },
    rail: 0, gforce: 1, crouch: 0, slide: 0, turnRate: 0,
    phi: 0, sig: 0, inFoam: false, covered: false, tubeDepth: 0, curlDist: 0,
    airTime: 0, airHeight: 0, spin: 0, flip: 0, grab: false,
    balance: 1, side, stance, frontside: (side === -1) === (stance === 'regular'),
    // ── extras da física ──
    nrm: { x: 0, y: 1, z: 0 },     // normal da superfície (sem a inclinação de borda)
    speedGround: 0,                // velocidade em relação ao fundo (para o HUD em km/h)
    speedWater: 0,                 // velocidade da prancha em relação à água (|V − esteira|): spray, som, sensação
    vs: 0, vu: 0,                  // velocidade ao longo da onda e subindo a face (m/s)
    heading: 0,                    // direção do deslocamento no plano da face (rad; 0 = +s, 90° = subindo)
    boardHeading: 0,               // direção do bico no plano da face (rad)
    faceLen: 5, slope: 0,          // metros de face por unidade de u; seno da inclinação local
    flow: 0,                       // esteira no ponto (m/s)
    foam: 0,                       // 0..1 quanto de espuma há sob a prancha
    foamLine: 1, hollow: 0, lam: 0, feather: 0, lipArc: 0,
    section: 'parede',
    roofClear: 99,                 // folga entre a cabeça e o teto do tubo (m); 99 = sem teto
    tubeTime: 0,                   // tempo coberto no tubo atual (s)
    floatTime: 0,                  // tempo no floater atual (s)
    stall: 0,                      // 0..1 travando
    lineDir: 1,                    // sentido da linha: +1 descendo a linha, −1 voltando para a espuma
    lipIn: 99,                     // tempo estimado até o lábio (s) quando subindo
    armed: 0,                      // 0 nada, 1 vai decolar, 2 vai entrar em floater
    impact: 0,                     // velocidade normal do último pouso (m/s), decai
    grabTime: 0,                   // tempo de grab no aéreo atual (s)
    flipping: false,
    kick: 0,                       // 0..1 progresso da saída por trás
    airKind: '',                   // 'air' | 'float' quando no ar
    closeIn: 99,                   // segundos até a próxima seção que fecha começar a quebrar (99 = nenhuma à vista)
    waveLag: 0,                    // quanto a onda já esperou pelo surfista (s): relógio da onda = t − waveLag
    rescue: 0,                     // > 0: a espuma está empurrando de volta para a face (segundos que restam da janela)
    closeDist: 999,                // metros do surfista até o começo dessa seção
    closeLen: 0,                   // comprimento dela (m)
    exiting: false,                // a onda acabou: endireitando e saindo na espuma
    control: 1,                    // 0..1: quanto do que a prancha anda fazendo é comando do jogador (1) e não assistência ou dedo nervoso (0)
  };
}

export class Surfer {
  /**
   * @param {import('./wave.js').Wave} wave
   * @param {{seed?:number, side?:number, stance?:string, board?:object, surfer?:object, assist?:number,
   *          emit?:(ev:object)=>void, K?:object}} o
   */
  constructor(wave, o = {}) {
    // a simulação consulta a onda crua no relógio da onda (t − lag); o invólucro elástico (ride.wave) só guarda o atraso para quem desenha
    this.el = wave.base ? wave : null; this.wave = wave.base || wave; this.lag = 0;
    const K = this.K = o.K || K_DEFAULT;
    this.assist = clamp(o.assist ?? 0.5, 0, 1);
    this.emit = o.emit || (() => {});
    const b = o.board || {}, p = o.surfer || {};
    const mul = (k) => clamp((b[k] ?? 1) * (p[k] ?? 1), 0.5, 1.6);
    this.mSpeed = mul('speed'); this.mTurn = mul('turn'); this.mAir = mul('air');
    this.mStab = mul('stability'); this.mGrip = mul('grip');
    this.hScale = Math.sqrt(Math.max(0.4, wave.H0) / 2);
    // Coeficientes derivados.
    this.k1 = K.DRAG_LIN / this.mSpeed;
    // trim ∝ k2^(-1/3). Onda maior anda mais: a velocidade de quem surfa acompanha a celeridade da onda (∝ √H),
    // senão o mar grande corre mais do que qualquer prancha e nenhuma seção é alcançável.
    // Onda que corre mais dá mais velocidade: acima de PEEL_REF·c, o trim acompanha parte do peel da onda.
    // Sem isto, as praias rápidas (peel 1,6–1,9·c) passam por cima de qualquer linha e toda onda acaba em espuma.
    const kW = (wave.spec.peel || 0) / wave.c;
    this.vScale = kW > K.PEEL_REF ? Math.pow(kW / K.PEEL_REF, K.PEEL_EXP) : 1;
    const vS = this.vScale;
    this.k2 = K.DRAG_QUAD / (this.mSpeed * this.mSpeed * this.mSpeed * Math.pow(this.hScale, K.DRAG_H_EXP) * vS * vS * vS);
    this.vPumpMax = K.PUMP_VMAX * Math.max(1, Math.pow(this.hScale, K.DRAG_H_EXP / 3)) * vS;
    this.vSoft = K.V_SOFT * vS;
    this.aGrip = K.A_GRIP * this.mTurn;
    this.rFull = K.R_FULL / this.mGrip;
    this.kRail = 1 - Math.exp(-DT / (K.RAIL_TAU / this.mTurn));
    this.kCrouch = 1 - Math.exp(-DT / K.CROUCH_TAU);
    this.kSlideUp = 1 - Math.exp(-DT / 0.045);
    this.kSlideDn = 1 - Math.exp(-DT / 0.14);
    this.kFloat = 1 - Math.exp(-DT / 0.10);
    this.fFloat = Math.exp(-K.FLOAT_FRIC * DT);
    this.fSpin = Math.exp(-K.SPIN_DAMP * DT);
    this.rng = new RNG(((o.seed ?? 1) ^ 0x5F3759DF) >>> 0);

    this.state = makeSurferState(o.side ?? 1, o.stance ?? 'regular');
    this.col = {}; this.colP = {}; this.colM = {};
    this.F = { y: 0, z: 0, J: 1, tuy: 0, tuz: -1, tsx: 1, tsy: 0, tsz: 0, nx: 0, ny: 1, nz: 0, esx: 1, esy: 0, esz: 0 };
    this.colOk = false; this.skipLoad = true;
    // controlador
    this.railI = 0; this.psiB = 0; this.psiVPrev = 0; this.omV = 0; this.omB = 0; this.omR = 0;
    this.uHold = K.SPAWN_HOLD_U; this.lineDir = 1;
    this.snapping = false; this.snapT = 0; this.snapDir = 1; this.snapCool = 0; this.slideT = 0;
    this.jumpHold = 0; this.jumpRel = 9; this.jumpCharge = 0; this.autoCrouch = 0;
    // lábio
    this.lipT = 9; this.kickT = 0; this.climbBeta = 0; this.vyState = 0; this.uTopSince = 0;
    this.lastPumpT = -9; this.lipHitT = -9; this.rdT = 0; this.bankAng = 0; this.bankVy = 0; this.reboundT = 0; this.reboundA = 0; this.pumpT = 0; this.pumpA = 0; this.skipRate = false;
    // tubo / espuma
    this.inTube = false; this.covT = 0; this.uncT = 0; this.tubeT0 = 0; this.tubeDepthMax = 0; this.tubeDepthSum = 0; this.tubeN = 0; this.tubeBusy = 0; this.idleT = 0;
    this.foamT = 0; this.lowT = 0; this.tnx = 0; this.tny = 0; this.tgx = 0; this.tgy = 0; this.turbT = 0;
    // ar
    this.airT = 0; this.airY0 = 0; this.airS0 = 0; this.airPred = 0; this.spinRate = 0; this.flipRate = 0; this.flipOn = false;
    this.flipDone = 0; this.flipLock = false; this.flipHold = 0; this.flipWarned = false; this.flipTime = 0; this.flipFast = 0; this.drift = 0; this.driftBack = 0; this.grabHold = 0; this.grabRelT = -9; this.grabbed = false; this.iyLaunch = 0;
    this.ixLaunch = 0; this.ixNow = 0; this.spinFree = true;
    this.aboveRoof = false; this.launchInfo = null; this.revertT = 0; this.revertFrom = 0;
    // floater
    this.floatSub = 0; this.floatT = 0; this.floatS0 = 0; this.fvx = 0; this.fy = 0; this.fz = 0;
    // queda / fim
    this.inHist = new Float64Array(22); this.inIdx = 0; this.flick = false; this.flickT = 0;
    this.jit = 0; this.iySign = 0; this.iyPeak = 0; this.fJit = Math.exp(-DT / 0.7);
    // intenção: há quanto tempo o dedo aponta para a crista; quanto a assistência anda guiando no lugar do jogador
    this.upT = 0; this.ovr = 0; this.kOvr = 1 - Math.exp(-DT / K.CTL_TAU); this.cx = 0; this.cy = 0; this.cm = 0;
    this.fid = 0; this.kFid = 1 - Math.exp(-DT / K.CTL_FID_TAU); this.fidN = Math.max(2, Math.round(K.CTL_FID_T / DT)); this.fidH = new Float64Array(2 * this.fidN); this.fidI = 0;
    this.ovT = 0; this.lagNeed = 0; this.lagT = 0; this.fupT = 0;
    this.floatBeta = K.FLOAT_BETA + K.FLOAT_BETA_ASSIST * this.assist;
    this.ownGrace = K.OWN_GRACE0 + (K.OWN_GRACE1 - K.OWN_GRACE0) * this.assist;
    this.turnMin = (50 - K.TURN_MIN_EASY * smooth(0.3, 0.8, this.assist)) * DEG;   // curva mínima que vira evento
    this.balCause = 'foam'; this.turbStamp = -1; this.wipeT = 0; this.wipeAir = false; this.done = false; this.t0 = 0;
    this.gSpike = 0; this.gSm = 1; this.gNs = 1;
    this.brakeT = 0; this.brakeA = 0; this.deepT = 0; this.tubeActT = 0; this.ballPhi = K.FOAMBALL_PHI; this.exitT = 0; this.exitReason = ''; this.warned = -1; this.closeIdx = 0; this.warnedTube = -1; this.tubeIdx = 0; this.launchCharge = 0; this.airU = 1; this.autoB = false; this.pushT = 0; this.pushN = 0; this.warnedEnd = false;
    this.caughtT = 0; this.closedOverT = -99; this.cdPrev = 0; this.gainT = 0; this.warnedFoam = -1;
    // curva em curso
    this.turn = { on: false, dir: 1, ang: 0, dur: 0, durA: 0, quiet: 0, fired: false, peak: 0, gPeak: 0, jit: 0, slide: 0, u0: 0, u1: 0, uMin: 0, uMax: 0,
      v0: 0, v1: 0, psi0: 0, psi1: 0, pivot: 0, lip: false, foam: false, t0: 0, slideT: 0, actT: 0, cd0: 0, cdMin: 0, sigMax: 0, gSum: 0,
      own: 0, dis: 0, pend: 0, pendT: 0 };
    this.spawn(o.startTime ?? K.SPAWN_T);
  }

  // ───────────────────────────── geometria local ─────────────────────────────

  /** Referencial local em (s, u, t). Se reuse, a coluna central já está calculada em this.col. */
  _frame(s, u, t, reuse) {
    const w = this.wave, F = this.F;
    t -= this.lag;
    const col = reuse ? this.col : w.column(s, t, this.col);
    const p = w.front(col, u, _p);
    F.y = p.y; F.z = p.z; F.J = p.J;
    const tuy = p.ty, tuz = p.tz;
    const e = 0.6;
    const p1 = w.front(w.column(s + e, t, this.colP), u, _q), y1 = p1.y, z1 = p1.z;
    const p0 = w.front(w.column(s - e, t, this.colM), u, _q);
    const dx = 2 * e, dy = y1 - p0.y, dz = z1 - p0.z, m = Math.hypot(dx, dy, dz);
    const tsx = dx / m, tsy = dy / m, tsz = dz / m;
    // n = ts × tu (para fora da água); es = tu × n (ortogonal a tu, no plano tangente, apontando para +s)
    let nx = tsy * tuz - tsz * tuy, ny = -tsx * tuz, nz = tsx * tuy;
    const mn = Math.hypot(nx, ny, nz) || 1;
    nx /= mn; ny /= mn; nz /= mn;
    F.tuy = tuy; F.tuz = tuz; F.tsx = tsx; F.tsy = tsy; F.tsz = tsz;
    F.nx = nx; F.ny = ny; F.nz = nz;
    F.esx = tuy * nz - tuz * ny; F.esy = tuz * nx; F.esz = -tuy * nx;
    return F;
  }

  /** Projeta o ponto (py, pz) na curva da frente da coluna atual. Devolve u (pode passar de 1: cruzou o lábio). */
  _project(py, pz, u0) {
    const w = this.wave, col = this.col;
    let u = u0;
    for (let i = 0; i < 4; i++) {
      const uc = u < -1 ? -1 : u > 1 ? 1 : u;
      const p = w.front(col, uc, _p);
      const du = ((pz - p.z) * p.tz + (py - p.y) * p.ty) / p.J;
      u = uc + du;
      if (du < 1e-4 && du > -1e-4) break;
      if ((uc === 1 && du > 0) || (uc === -1 && du < 0)) break;
    }
    return u;
  }

  // ───────────────────────────── decolagem ─────────────────────────────

  spawn(t0) {
    const st = this.state, K = this.K, w = this.wave;
    this.t0 = t0;
    st.t = t0; st.phase = 'drop';
    st.s = w.curlS(t0 - this.lag) + K.SPAWN_AHEAD; st.u = K.SPAWN_U;
    const F = this._frame(st.s, st.u, t0, false);
    st.pos.x = st.s; st.pos.y = F.y; st.pos.z = F.z;
    const v0 = K.SPAWN_SPEED * this.hScale, a = K.SPAWN_ANGLE;
    const vx = v0 * Math.sin(a), vy = -v0 * Math.cos(a);
    st.vel.x = vx * F.esx; st.vel.y = vx * F.esy + vy * F.tuy; st.vel.z = vx * F.esz + vy * F.tuz;
    this.psiB = Math.atan2(vy - w.flow(this.col, F.y), vx);
    this.psiVPrev = Math.atan2(vy, vx);
    this.vyState = 0; this.uTopSince = st.u;
    this.colOk = true; this.skipLoad = true;
    this._context(vx, vy, 0, 0);
    this._orientFace(vx, vy, w.flow(this.col, F.y));
    this.emit({ type: 'takeoff', t: t0, s: st.s, u: st.u, speed: v0 });
  }

  // ───────────────────────────── passo ─────────────────────────────

  /** Avança exatamente DT. @param {{steerX:number, steerY:number, action:boolean}} intent */
  step(intent) {
    const st = this.state;
    if (this.done) return;
    let ix = +intent.steerX || 0, iy = +intent.steerY || 0;
    if (ix !== ix) ix = 0; if (iy !== iy) iy = 0;
    let im = Math.hypot(ix, iy);
    if (im > 1) { ix /= im; iy /= im; im = 1; }
    let action = !!intent.action;
    if (this.exitT > 0) { ix = 0; iy = -0.9; im = 0.9; action = false; }   // a onda acabou: endireita para a praia
    this.actHeld = action; this.ixNow = ix;
    // tremedeira: inversões do comando vertical por segundo (média móvel), pesadas pelo tamanho do vaivém:
    // de batente a batente conta 1, correção pequena de linha conta pouco. Dedo nervoso não é pilotar.
    const sg = iy > 0.3 ? 1 : iy < -0.3 ? -1 : 0, aiy = iy < 0 ? -iy : iy;
    this.jit *= this.fJit;
    if (sg !== 0) {
      if (sg === -this.iySign) { this.jit += this.iyPeak < 1 ? this.iyPeak : 1; this.iyPeak = 0; }
      this.iySign = sg;
      if (aiy > this.iyPeak) this.iyPeak = aiy;
    }
    // gesto brusco: a direção do dedo mudou muito em ~90 ms, com pressão cheia antes e depois
    const H = this.inHist, hi = this.inIdx;
    const ox = H[hi], oy = H[hi + 1];
    H[hi] = ix; H[hi + 1] = iy; this.inIdx = (hi + 2) % H.length;
    const om = Math.hypot(ox, oy);
    this.flick = im >= this.K.SNAP_PRESS && om >= 0.6 && (ox * ix + oy * iy) < om * im * this.K.SNAP_FLICK_COS;
    if (this.flick) this.flickT = 0.12; else if (this.flickT > 0) this.flickT -= DT;
    if (iy > 0.3) this.upT += DT; else this.upT = 0;
    if (iy > this.K.FLOAT_UP_Y) this.fupT += DT; else this.fupT = 0;
    this.cx = ix; this.cy = iy; this.cm = im;
    // dedo inquieto: fração do tempo em que o comando está longe de onde estava CTL_FID_T atrás (média de ~1,5 s).
    // Pilotar é segurar direções (uma virada a cada segundo dá ~0,3); batucar é não parar em nenhuma (~0,8).
    {
      const Hf = this.fidH, fi = this.fidI, ddx = ix - Hf[fi], ddy = iy - Hf[fi + 1];
      Hf[fi] = ix; Hf[fi + 1] = iy; this.fidI = (fi + 2) % Hf.length;
      this.fid += ((ddx * ddx + ddy * ddy > this.K.CTL_FID_D * this.K.CTL_FID_D ? 1 : 0) - this.fid) * this.kFid;
    }
    const ph = st.phase;
    if (ph === 'drop' || ph === 'face') this._stepFace(ix, iy, im, action);
    else if (ph === 'air') this._stepAir(ix, iy, im, action);
    else if (ph === 'floater') { if (this.floatSub === 0) this._stepFloat(ix, iy, im, action); else this._stepAir(ix, iy, im, action); }
    else if (ph === 'wipeout') this._stepWipe();
    this._post();
  }

  // ───────────────────────────── na face ─────────────────────────────

  _stepFace(ix, iy, im, action) {
    const st = this.state, K = this.K, w = this.wave, col = this.col, dt = DT, a = this.assist;
    const F = this._frame(st.s, st.u, st.t, this.colOk);
    const V = st.vel;
    let vx = V.x * F.esx + V.y * F.esy + V.z * F.esz;
    let vy = V.y * F.tuy + V.z * F.tuz;
    const vm = Math.hypot(V.x, V.y, V.z), vt = Math.hypot(vx, vy);
    const vnorm = V.x * F.nx + V.y * F.ny + V.z * F.nz;
    if (vt > 1e-6) { const k = vm / vt; vx *= k; vy *= k; }   // a superfície desvia, não freia
    const aN = this.skipLoad ? 0 : -vnorm / dt; this.skipLoad = false;

    const u = st.u, J = F.J, y = F.y;
    const speed = Math.hypot(vx, vy);
    if (vx > 0.8) this.lineDir = 1; else if (vx < -0.8) this.lineDir = -1;

    // ── água sob a prancha ──
    const broke = col.d > 0;
    const fl = broke ? col.foamLine : 2;
    const foamRaw = broke ? smooth(fl - 0.05, fl + 0.10, u) : 0;
    const aer = col.aer < 1 ? col.aer : 1;
    const foam = foamRaw * (0.35 + 0.65 * aer);
    const wf = w.flow(col, y) / (1 - 0.72 * aer) * (1 - 0.72 * foamRaw);

    // ── agachar / travar / carregar o salto ──
    st.crouch += ((action ? 1 : this.autoCrouch) - st.crouch) * this.kCrouch;
    if (action) this.jumpHold += dt;
    else {
      if (this.jumpHold > 0.1) { this.jumpRel = 0; this.jumpCharge = Math.min(1, this.jumpHold / K.JUMP_CHARGE_T); }
      this.jumpHold = 0;
    }
    this.jumpRel += dt;
    const climbing = speed > 1 ? clamp(vy / speed, 0, 1) : 0;
    st.stall = action ? st.crouch * (1 - 0.7 * climbing) : 0;

    // ── velocidade relativa à água ──
    const Rx = vx, Ry = vy - wf;
    const rm = Math.hypot(Rx, Ry), rmS = rm > 0.4 ? rm : 0.4;
    const psiR = rm > 0.25 ? Math.atan2(Ry, Rx) : this.psiB;
    const px = -Math.sin(psiR), py = Math.cos(psiR);          // perpendicular a R (sentido anti-horário)
    const gx = -G * F.esy, gy = -G * F.tuy;                    // gravidade no plano tangente
    const gripSpeed = rm < this.rFull ? rm / this.rFull : 1;
    const grip = this.aGrip * gripSpeed * (1 - (1 - K.FOAM_GRIP) * foam);
    const omAvail = grip / (rm > K.R_MIN ? rm : K.R_MIN);

    // ── direção desejada do deslocamento ──
    let dx, dy, press, qx = 0, qy = 0;
    const neutral = im < 0.02;
    if (neutral) {
      // voltando para a espuma sem tocar em nada: com assistência, rebate e retoma a linha
      if (this.lineDir < 0 && a >= 0.5 && (foam > 0.25 || col.phi > 0.1)) this.lineDir = 1;
      dx = this.lineDir;
      dy = clamp(K.HOLD_GAIN * (this.uHold - u) * J / (speed > 3 ? speed : 3), -0.7, 0.7);
      const m = Math.hypot(dx, dy); dx /= m; dy /= m;
      press = K.NEUTRAL_PRESS;
    } else {
      dx = ix; dy = iy;
      // assistência de linha: quem só arrasta para cima e para baixo ganha um viés descendo a linha
      if (a > 0) dx += a * K.ASSIST_LINE * smooth(-0.25, 0, ix) * (1 - smooth(0.2, 0.7, ix)) * Math.abs(iy);
      { const qm = Math.hypot(dx, dy) || 1; qx = dx / qm; qy = dy / qm; }      // o que o dedo pede (antes de a assistência corrigir)
      // com assistência a espuma rebate: quem aponta para trás já atrás do bolso é devolvido para a linha
      if (a > 0 && dx < 0) {
        const back = Math.max(1 - smooth(-K.REBOUND_D1, -K.REBOUND_D0, st.curlDist), smooth(0.3, 0.7, foam)) * smooth(K.ELASTIC_A0, 1, a);
        if (back > 0) { dx *= 1 - 2 * back; if (back > 0.5) this.lineDir = 1; }
      }
      const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      this.uHold = clamp(u + 0.22 * vy / J, 0.15, 0.86);
      press = K.PRESS_MIN + (1 - K.PRESS_MIN) * Math.pow(im, K.PRESS_EXP);
    }
    this.autoB = false;
    const dirx = ix > 0.3 ? 1 : ix < -0.3 ? -1 : this.lineDir;

    // ── o lábio vem aí? ──
    let armed = 0, tLip = 99, steep = false;
    const wantsUp = iy > 0.3 || this.jumpRel < 0.3;
    const roofy = col.lipArc > K.LIP_ROOF_ARC;
    if (vy > 0.2 && u > 0.35) {
      tLip = (1 - u) * J / vy;
      const beta = Math.atan2(vy, Math.abs(vx));
      if (u > 0.6 && speed > 3 && beta > this.climbBeta) this.climbBeta = beta;
      steep = beta >= K.HIT_BETA;
      const lip = w.front(col, 1, _q);
      const dh = lip.y - y;
      const vyLip = Math.sqrt(Math.max(0, vy * vy - 2 * G * (dh > 0 ? dh : 0)));
      const breaking = col.phi > K.FLOAT_PHI_MIN && col.phi < K.FLOAT_PHI_MAX;
      if (breaking && beta < this.floatBeta && speed > K.FLOAT_VMIN && iy > -0.2 && !(roofy && col.phi > 0.5) && this._floatOK()) armed = 2;
      else if (!roofy && wantsUp && beta >= K.AIR_BETA_MIN && vyLip * lip.ty >= K.AIR_VUP_MIN
        && this._airOK(ix, im, vx, Math.sqrt(Math.max(0, speed * speed - 2 * G * (dh > 0 ? dh : 0))), action)) armed = 1;
    }
    st.lipIn = tLip; st.armed = armed;
    // quem segura o dedo na crista (com assistência, sem decolar) vai reto até o lábio e bate nele: é a batida
    const commit = a >= K.AIR_GATE_A && armed === 0 && iy > K.HIT_Y && this.upT >= K.HIT_T;

    // Na crista sem velocidade vertical não há mais para onde subir: o pedido "para cima" vira "ao longo do lábio".
    if (dy > 0 && armed === 0 && u > K.U_TOP - 0.03 && vy < 0.6) { dx = dirx; dy = 0; qx = dx; qy = 0; }

    // Redirecionamento assistido: no topo (antes de bater no lábio), sob lábio lançando, e na base.
    if (a > 0) {
      // quem segura o dedo na crista vai até o lábio e bate nele (batida); a curva antes do lábio é para quem só deixou a prancha subir
      if (armed === 0 && tLip < 2 && !commit) {
        const elev = Math.atan2(Ry > 0 ? Ry : 0, Math.abs(Rx) + 1e-3);
        const need = (elev + Math.asin(clamp(wf / rmS, 0, 1)) * 0.5) / (omAvail > 0.5 ? omAvail : 0.5) + K.RAIL_TAU;
        if (tLip < need) this.rdT = K.REDIRECT_T;
      }
      if (col.lam > 0.03 && col.hl > 0.3 && u > 0.74 && vy > -1 && col.phi < 1) this.rdT = Math.max(this.rdT, 0.1);
      // parado na crista segurando para cima: a assistência desce e retoma a velocidade (nada de sair da onda sem querer)
      if (a >= 0.34 && iy > 0.3 && u > 0.88 && vy < 0.6 && speed < K.KICK_SPEED * this.hScale + 1.2 && armed === 0) this.rdT = K.REDIRECT_T * 1.6;
      if (this.rdT > 0) {
        this.rdT -= dt;
        if (iy < -0.2 || armed !== 0) this.rdT = 0;
        dx = lerp(dx, dirx * 0.94, a); dy = lerp(dy, -0.34, a);
        const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
        if (press < 0.92 * a) press = 0.92 * a;
      } else if (dy < 0 && u < K.BOTTOM_U && !neutral) {
        // com assistência a cavada fecha sozinha no pé da onda: quem aponta para a base não vai parar no flat
        // (cheia do Intermediário para cima; no flat a prancha já aponta de volta para a face)
        // (na face baixa, proporcional à assistência, como sempre; bem no pé da onda, cheia do Intermediário para cima)
        let f = a * smooth(K.BOTTOM_U, K.BOTTOM_U0, u);
        const foot = Math.min(1, a / K.BOTTOM_A) * smooth(K.BOTTOM_FOOT, 0, u);
        if (foot > f) f = foot;
        this.autoB = f > 0.3;                    // quem guia aqui é a assistência (não conta como guiar o tubo)
        dx = lerp(dx, dirx, f); dy = lerp(dy, K.BOTTOM_UP, f);
        const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      }
    }

    // quem está guiando: o ângulo entre o que o dedo pede e o que a assistência manda fazer (média de alguns segundos)
    // Um atraso de reação não conta (CTL_GRACE); a espuma empurrando e a onda esperando contam sempre.
    if (a > 0) {
      let ov = 0;
      if (!neutral) { const c = qx * dx + qy * dy; ov = c >= K.CTL_COS0 ? 0 : c <= K.CTL_COS1 ? 1 : (K.CTL_COS0 - c) / (K.CTL_COS0 - K.CTL_COS1); }
      if (ov > 0.5) this.ovT += dt; else this.ovT = 0;
      if (this.ovT < K.CTL_GRACE) ov = 0;
      // a onda esperando: só conta quem ficou para trás por um tempo (o cutback e o roundhouse passam por lá de propósito)
      if (this.lagNeed > K.CTL_LAG) this.lagT += dt; else if (this.lagNeed < 0.2) this.lagT = 0;
      if (this.lagT > K.CTL_LAG_T) ov = 1; else if (this.pushT > 0 && ov < K.CTL_PUSH) ov = K.CTL_PUSH;
      this.ovr += (ov - this.ovr) * this.kOvr;
    }

    // ── para onde a prancha precisa apontar (R̂*) para V sair na direção (dx, dy) ──
    const b = dy * wf, disc = b * b - wf * wf + rm * rm;
    let tt = disc >= 0 ? b + Math.sqrt(disc) : 0;
    if (tt < K.T_MIN) tt = K.T_MIN;
    const psiT = Math.atan2(tt * dy - wf, tt * dx);
    const delta = wrapPi(psiT - psiR);
    const ad = delta < 0 ? -delta : delta;

    // ── snap: inversão brusca em pressão cheia no topo solta a rabeta ──
    if (this.snapCool > 0) this.snapCool -= dt;
    if (!this.snapping && this.flickT > 0 && im >= K.SNAP_PRESS && ad > K.SNAP_ANGLE && dy < 0.35 && u > K.SNAP_U && speed > 2.2 && foam < 0.5 && this.snapCool <= 0
      && (vx * dx + vy * dy) < speed * 0.42) {
      this.snapping = true; this.snapT = 0; this.snapDir = sgn(delta);
    }
    if (this.snapping) {
      this.snapT += dt;
      if (ad < 0.3 || im < 0.4 || this.snapT > K.SNAP_MAX_T || sgn(delta) !== this.snapDir) { this.snapping = false; this.snapCool = 0.22; }
    }
    const slT = this.snapping || this.revertT > 0 ? 1 : 0;
    st.slide += (slT - st.slide) * (slT > st.slide ? this.kSlideUp : this.kSlideDn);
    if (st.slide > 0.5) this.slideT += dt; else this.slideT = 0;
    if (this.revertT > 0) this.revertT -= dt;

    // ── força lateral: mantém a direção (compensa a gravidade) + curva pedida, através da borda ──
    const gmax = grip * (1 + K.SNAP_BOOST * st.slide);
    const lim = gmax * press;
    let Lt = K.KP * delta * (rm > K.R_MIN ? rm : K.R_MIN);
    if (Lt > lim) Lt = lim; else if (Lt < -lim) Lt = -lim;
    let Lc = -(gx * px + gy * py) + Lt;
    if (Lc > gmax) Lc = gmax; else if (Lc < -gmax) Lc = -gmax;
    this.railI += (Lc / this.aGrip - this.railI) * this.kRail;
    let L = this.railI * this.aGrip;
    if (L > gmax) L = gmax; else if (L < -gmax) L = -gmax;

    // ── arrasto ──
    const atTop = u > K.U_TOP - 0.015 && this.lipT < 0.2;
    let dc = (this.k1 + this.k2 * rm) * (1 + K.FOAM_DRAG * foam) + K.FOAM_LIN * foam
      + K.DRAG_IND * L * L / ((rm + 3) * (rm > 0.6 ? rm : 0.6))
      + K.STALL_DRAG * st.stall + K.SNAP_DRAG * st.slide + (atTop ? K.LIP_DRAG : 0);
    if (speed > this.vSoft) dc += K.V_SOFT_K * (speed - this.vSoft);

    // ── o lábio como parede inclinada: se a prancha não vai virar antes da crista, a crista vira por ela ──
    let ax = gx + L * px, ay = gy + L * py;
    let bank = 0;
    if (vy > 0.5 && armed === 0 && u > (commit && steep ? K.HIT_U : 0.6) && speed > 1) {
      const dist = (K.U_TOP - u) * J;
      const req = vy * vy / (2 * (dist > 0 ? dist : 0) + 0.12);
      if (req > K.LIP_BANK_ON) {
        const hx = Math.abs(vx) < 0.35 * speed ? this.lineDir * 0.35 * speed : vx;
        const hm = Math.hypot(hx, vy);
        bank = req * hm / Math.abs(hx);
        if (bank > K.LIP_BANK_MAX) bank = K.LIP_BANK_MAX;
        ax += bank * sgn(hx) * vy / hm; ay -= bank * Math.abs(hx) / hm;
        dc += K.LIP_BANK_LOSS * (1 - 0.5 * a) * bank / speed;
        if (this.bankAng === 0) {
          this.bankVy = vy;
          // a crista começou a virar a prancha: a curva de baixo acabou aqui (a de cima começa a ser medida já)
          if (commit && this.turn.on && this.turn.dir === sgn(hx)) this._closeTurn();
        }
        this.bankAng += bank / speed * dt;
      }
    }
    // rebote da crista: depois de virar, o lábio devolve a prancha para baixo
    if (this.reboundT > 0) { this.reboundT -= dt; ay -= this.reboundA; }
    // freio do pivô no lábio
    if (this.brakeT > 0) {
      this.brakeT -= dt;
      if (speed > 1) { ax -= this.brakeA * vx / speed; ay -= this.brakeA * vy / speed; }
    }
    // bola de espuma: quem está fundo no tubo é empurrado para a frente (e paga em equilíbrio, ver _tube)
    if (st.covered && col.phi > K.FOAMBALL_PHI) ax += K.FOAMBALL_PUSH * smooth(K.FOAMBALL_PHI, 1.05, col.phi);
    // extensão de pernas da bombada (impulso curto ao longo do deslocamento)
    if (this.pumpT > 0) {
      this.pumpT -= dt;
      if (speed > 0.5) { ax += this.pumpA * vx / speed; ay += this.pumpA * vy / speed; }
    }

    // ── integra R (arrasto implícito) e volta para V ──
    const inv = 1 / (1 + dc * dt);
    const Rx1 = (Rx + ax * dt) * inv;
    const Ry1 = (Ry + ay * dt) * inv;
    let vx1 = Rx1, vy1 = Ry1 + wf;
    const rm1 = Math.hypot(Rx1, Ry1);
    this.omR = rm > 0.8 && rm1 > 0.8 ? wrapPi(Math.atan2(Ry1, Rx1) - psiR) / dt : 0;

    // ── espuma: empurrão turbulento determinístico ──
    if (foam > 0.02) {
      this._turb();
      const amp = K.FOAM_PUSH * this.hScale * foam * dt;
      vx1 += this.tnx * amp; vy1 += this.tny * amp;
    }
    // a espuma empurra de volta para a face (janela de resgate, proporcional à assistência)
    if (this.pushT > 0 && vx1 < w.peelSpeed(st.s) + K.PUSH_V) vx1 += K.PUSH_ACC * smooth(K.ELASTIC_A0, 1, a) * dt;

    // ── transições verticais: fundo (pump) e topo (batida) ──
    if (u > this.uTopSince) this.uTopSince = u;
    let lipHit = false;
    if (this.vyState === -1 && vy1 >= 0) {
      this.vyState = 0;
      this._trough(u, vx1, vy1, L, col, foam);
    } else if (this.vyState === 1 && vy1 <= 0) {
      this.vyState = 0;
      lipHit = this._apex(u, speed);
    }
    if (vy1 < -0.4) this.vyState = -1; else if (vy1 > 0.4) this.vyState = 1;

    // ── move e reprojeta na superfície (que mudou: é isso que faz a onda carregar o surfista) ──
    const P = st.pos;
    V.x = vx1 * F.esx; V.y = vx1 * F.esy + vy1 * F.tuy; V.z = vx1 * F.esz + vy1 * F.tuz;
    const pxn = P.x + V.x * dt, pyn = P.y + V.y * dt, pzn = P.z + V.z * dt;
    const t1 = st.t + dt;
    w.column(pxn, t1 - this.lag, col);
    let un = this._project(pyn, pzn, u);
    this.lipT += dt;

    if (un > K.U_TOP && vy1 > 0) {
      // Chegou ao lábio subindo: floater, aéreo, ou a prancha vira e volta.
      const sp1 = Math.hypot(vx1, vy1), beta = Math.atan2(vy1, Math.abs(vx1));
      const lip = w.front(col, 1, _q);
      const breaking = col.phi > K.FLOAT_PHI_MIN && col.phi < K.FLOAT_PHI_MAX;
      const roof = col.lipArc > K.LIP_ROOF_ARC;
      if (breaking && beta < this.floatBeta && sp1 > K.FLOAT_VMIN && iy > -0.2 && !(roof && col.phi > 0.5) && this._floatOK()) {
        st.t = t1; P.x = pxn; P.y = lip.y; P.z = lip.z; st.s = pxn; st.u = 1;
        this._closeTurn();
        this._enterFloater(vx1, vy1);
        return;
      }
      if (!roof && wantsUp && beta >= K.AIR_BETA_MIN && vy1 * lip.ty >= K.AIR_VUP_MIN && this._airOK(ix, im, vx1, sp1, action)) {
        st.t = t1; P.x = pxn; P.y = pyn > lip.y ? pyn : lip.y; P.z = lip.z; st.s = pxn; st.u = 1;
        this._closeTurn();
        this._launch(vx1, vy1, lip, iy, action);
        return;
      }
    }
    if (un > K.U_TOP) {
      un = K.U_TOP;
      if (vy1 > 0) {
        // A prancha vira no topo. Primeiro contato devolve parte da energia vertical; raspar a crista cobra.
        const keep = this.lipT > 0.5 ? K.LIP_KEEP + (0.95 - K.LIP_KEEP) * a : 0;
        const d = this.lineDir;
        const psiPre = Math.atan2(vy1, vx1), spPre = Math.hypot(vx1, vy1);
        // o lábio vira a prancha na hora, mas a velocidade perdida sai em ~0,1 s (freio), não num passo só
        const spPost = Math.sqrt(vx1 * vx1 + keep * vy1 * vy1);
        vx1 = d * spPre; vy1 = 0;
        this.brakeT = K.LIP_BRAKE_T; this.brakeA = (spPre - spPost) / K.LIP_BRAKE_T;
        this._pivotTurn(psiPre, d > 0 ? 0 : PI, K.U_TOP, spPre);
        this.lipT = 0;
        V.x = vx1 * F.esx; V.y = vx1 * F.esy; V.z = vx1 * F.esz;
        this.skipRate = true;
        if (roof_hit(col, K) && this.climbBeta >= K.LIPHIT_BETA) this._drain(0.18 * (1 - a) / this.mStab, 'lip');
        if (this.vyState === 1) { this.vyState = 0; if (this._apex(K.U_TOP, Math.abs(vx1))) lipHit = true; }
        this.vyState = 0;
      }
    } else if (un < -1) {
      un = -1;
      if (vy1 < 0) { V.x = vx1 * F.esx; V.y = vx1 * F.esy; V.z = vx1 * F.esz; vy1 = 0; }
    }
    const p = w.front(col, un, _p);
    P.x = pxn; P.y = p.y; P.z = p.z;
    st.s = pxn; st.u = un; st.t = t1; this.colOk = true;

    // ── sair por trás: segurar a subida no lábio, devagar, por um tempo claro ──
    const sp = Math.hypot(vx1, vy1);
    if (iy > 0.7 && un > 0.9 && sp < K.KICK_SPEED * this.hScale && armed === 0 && this.rdT <= 0) this.kickT += dt;
    else if (this.kickT > 0) this.kickT = Math.max(0, this.kickT - 2 * dt);
    const kickNeed = K.KICK_TIME * (1 + 1.5 * a);
    st.kick = clamp(this.kickT / kickNeed, 0, 1);

    // ── carga, orientação, contexto ──
    const gN = F.ny + aN / G;
    const gTot = Math.hypot(gN > 0 ? gN : 0, L / G);
    this.gSm += (gTot - this.gSm) * 0.2;
    st.rail = clamp(this.railI, -1, 1);
    this._orientFace(vx1, vy1, wf);
    this._trackTurn(vx1, vy1, sp, L, un, lipHit, foam);
    this._context(vx1, vy1, foam, wf);
    st.slope = F.tuy; st.faceLen = J;
    if (st.phase === 'drop' && st.t - this.t0 > 0.3 && (vy1 >= 0 || un < 0.3 || st.t - this.t0 > 1.3)) st.phase = 'face';

    // ── equilíbrio ──
    this.gNs += (gN - this.gNs) * 0.1;
    if (this.gNs > K.G_BUCKLE) this._drain(K.G_BUCKLE_BAL * (this.gNs - K.G_BUCKLE) * dt / this.mStab, 'nose');
    if (this.slideT > K.SLIDE_BAL_T) this._drain(K.SLIDE_BAL * dt / this.mStab, 'slide');
    if (foam > 0.05) {
      const turb = Math.abs(this.tnx) + Math.abs(this.tny);
      this._drain(K.FOAM_BAL * foam * turb * (0.2 + 1.3 * Math.abs(st.rail) + st.slide) * dt / this.mStab, 'foam');
    }
    this._tube(un, a, (!neutral && !this.autoB) || action);
    if (this.kickT >= kickNeed) { this._closeAll(false); this._end('kickout'); return; }
    this._balance(1 - 0.6 * foam);
  }

  /**
   * Com assistência, bater no lábio não é decolar. Um dedo só voa quando mostra que quer voar: sobe em diagonal
   * (o dedo com um bom tanto para a frente, no sentido em que a prancha anda), segurando, com velocidade. Subir
   * reto e bater vira batida. O segundo dedo (ação segurada ou salto carregado) decola sempre; sem assistência, nada muda.
   */
  _airOK(ix, im, vx, spLip, action) {
    const K = this.K;
    if (this.assist < K.AIR_GATE_A || action || this.jumpRel < 0.3) return true;
    if (this.upT < K.AIR_GATE_T || this.jit > K.AIR_GATE_JIT) return false;
    const diag = im > 0.1 ? ix * sgn(vx) / im : 0;
    if (diag < K.AIR_DIAG0) return false;
    const need = K.AIR_GATE_V1 + (K.AIR_GATE_V0 - K.AIR_GATE_V1) * smooth(K.AIR_DIAG0, K.AIR_DIAG1, diag);
    return spLip >= need * this.hScale * this.vScale;
  }

  /** Com assistência, só passa por cima da espuma (floater) quem vinha apontando para a crista: a onda não põe ninguém lá em cima. */
  _floatOK() { return this.assist < this.K.AIR_GATE_A || this.fupT >= this.K.FLOAT_UP_T; }

  /** O giro em curso é do jogador? O dedo pede rotação neste sentido, ou a prancha já aponta para onde o dedo aponta. */
  _owns(dir, psiV) {
    if (this.assist <= 0) return true;       // sem assistência não há o que conferir: tudo o que a prancha faz é do jogador
    if (this.cm < 0.1) return false;
    const d = wrapPi(Math.atan2(this.cy, this.cx) - psiV), ad = d < 0 ? -d : d;
    return ad < this.K.OWN_ALIGN || ad > this.K.OWN_FLIP || sgn(d) === dir;
  }

  /** Giro feito sem o comando do jogador (o lábio ou a assistência virou): vale se o comando chegar logo depois. */
  _adopt() {
    const T = this.turn, g = this.ownGrace;
    const k = 1 - smooth(g, 1.7 * g, this.state.t - T.pendT);
    T.own += T.pend * k; T.dis += T.pend * (1 - k); T.pend = 0;
  }

  /** Topo do arco (vy cruzou de subindo para descendo): batida no lábio e rebote. Devolve true se houve batida. */
  _apex(u, speed) {
    const st = this.state, K = this.K, col = this.col;
    let hit = false, dv = 0;
    if (u >= 0.88 && (this.climbBeta >= K.LIPHIT_BETA || this.bankAng > 0.3) && col.phi > -0.14 && col.phi < 1.05 && st.t - this.lipHitT > 0.5) {
      const q = smooth(-0.14, 0.04, col.phi) * (1 - smooth(0.42, 0.85, col.phi));
      const late = smooth(0.45, 0.9, col.phi) * (0.4 + 0.6 * col.hl);
      dv += K.LIPHIT_GAIN * q * this.hScale;
      if (late > 0) this._drain(K.LIPHIT_BAL * late / this.mStab, 'lip');
      this.lipHitT = st.t; hit = true;
      this.emit({ type: 'lip', t: st.t, quality: q, late, phi: col.phi, u, beta: this.climbBeta / DEG, bank: this.bankAng / DEG, speed, s: st.s });
    }
    if (this.bankAng > 0.25 && u >= 0.85) dv += K.LIP_REBOUND * (0.6 + 0.4 * clamp(col.sig, 0, 1)) * this.bankVy;
    if (dv > 0) { this.reboundT = 0.1; this.reboundA = dv / 0.1; }
    this.climbBeta = 0; this.bankAng = 0;
    return hit;
  }

  /** Fundo do arco (vy cruzou de descendo para subindo): bombada. Agenda um impulso curto proporcional ao tempo certo. */
  _trough(u, vx, vy, L, col, foam) {
    const st = this.state, K = this.K;
    const drop = this.uTopSince - u;
    this.uTopSince = u;
    if (K.PUMP_GAIN <= 0 || drop < K.PUMP_MIN_DROP || foam > 0.3 || u > 0.62) return;
    const sp = Math.hypot(vx, vy);
    const load = clamp(Math.abs(L) / (0.55 * this.aGrip), 0, 1);
    const since = st.t - this.lastPumpT;
    const rhythm = since > 3 ? 0.8 : smooth(0.35, 0.7, since);
    const q = smooth(K.PUMP_MIN_DROP, 0.42, drop) * (0.25 + 0.75 * smooth(0.15, 0.7, col.sig)) * (0.4 + 0.6 * load) * rhythm;
    if (q < 0.05) return;
    const gain = K.PUMP_GAIN * q * this.mSpeed * this.hScale * (1 - smooth(this.vPumpMax - 4, this.vPumpMax, sp));
    this.lastPumpT = st.t;
    if (gain <= 0 || sp < 0.5) return;
    this.pumpT = K.PUMP_T; this.pumpA = gain / K.PUMP_T;
    this.emit({ type: 'pump', t: st.t, quality: q, gain, u, drop, speed: sp });
  }

  /** Orientação da prancha na face: bico na direção de (V − κ·W) + ataque + derrapagem do snap. */
  _orientFace(vx, vy, wf) {
    const st = this.state, K = this.K, F = this.F, dt = DT;
    const sp = Math.hypot(vx, vy);
    const psiV = sp > 0.3 ? Math.atan2(vy, vx) : this.psiVPrev;
    const rx = vx, ry = vy - wf, rm = Math.hypot(rx, ry);
    let target = rm > 0.3 ? Math.atan2(ry, rx) : this.psiB;
    if (rm < 2.5 && sp > 0.3) target = psiV + wrapPi(target - psiV) * smooth(0.6, 2.5, rm);
    target += clamp(this.railI * 0.22, -K.ATTACK_MAX, K.ATTACK_MAX);
    if (this.revertT > 0) target += this.revertFrom * (this.revertT / K.REVERT_T);
    else target += st.slide * K.SNAP_SLIP * this.snapDir;
    // quase parado (levado pela espuma): o bico não tem direção própria; aponta devagar para a praia
    const mv = rm > sp ? rm : sp;
    let rate = 9;
    if (mv < 2.5) {
      const k = smooth(0.8, 2.5, mv);
      target = this.psiB + wrapPi(target - this.psiB) * k + wrapPi(-PI / 2 - this.psiB) * (1 - k) * 0.5;
      rate = 0.8 + 8.2 * k;
    }
    let d = wrapPi(target - this.psiB);
    const maxStep = rate * dt;
    if (d > maxStep) d = maxStep; else if (d < -maxStep) d = -maxStep;
    this.psiB = wrapPi(this.psiB + d);
    this.omB += (d / dt - this.omB) * 0.3;
    st.turnRate = this.omB;
    st.heading = psiV; st.boardHeading = this.psiB;
    const c = Math.cos(this.psiB), s = Math.sin(this.psiB);
    const fx = c * F.esx, fy = c * F.esy + s * F.tuy, fz = c * F.esz + s * F.tuz;
    st.fwd.x = fx; st.fwd.y = fy; st.fwd.z = fz;
    st.nrm.x = F.nx; st.nrm.y = F.ny; st.nrm.z = F.nz;
    // deck: normal inclinada para o lado da curva (lat = n × fwd)
    const lx = F.ny * fz - F.nz * fy, ly = F.nz * fx - F.nx * fz, lz = F.nx * fy - F.ny * fx;
    const roll = clamp(this.railI, -1.3, 1.3) * 0.82, cr = Math.cos(roll), sr = Math.sin(roll);
    st.up.x = F.nx * cr + lx * sr; st.up.y = F.ny * cr + ly * sr; st.up.z = F.nz * cr + lz * sr;
  }

  /** Detector de curvas: mede a mudança de direção do deslocamento e emite `turn` (efeitos) e `turnEnd` (dados). */
  _trackTurn(vx, vy, sp, L, u, lipHit, foam) {
    const st = this.state, T = this.turn, dt = DT;
    const psiV = sp > 0.6 ? Math.atan2(vy, vx) : this.psiVPrev;
    this.psiVPrev = psiV;
    let om = this.omR;   // giro da prancha em relação à água: é o que o corpo faz e o que o spray mostra
    if (sp < 1.2 || this.skipRate) om = 0;
    this.skipRate = false;
    this.omV += (om - this.omV) * 0.22;
    om = this.omV;
    const ao = om < 0 ? -om : om;
    if (!T.on) {
      if (ao > 1.0) {
        T.on = true; T.dir = sgn(om); T.ang = 0; T.dur = 0; T.durA = 0; T.quiet = 0; T.fired = false; T.peak = 0; T.gPeak = 0; T.slide = 0; T.jit = this.jit;
        T.u0 = T.u1 = T.uMin = T.uMax = u; T.v0 = T.v1 = sp; T.psi0 = T.psi1 = psiV; T.pivot = 0; T.lip = false; T.foam = false; T.t0 = st.t;
        T.slideT = 0; T.actT = 0; T.cd0 = T.cdMin = st.curlDist; T.sigMax = st.sig; T.gSum = 0; T.own = 0; T.dis = 0; T.pend = 0; T.pendT = st.t;
      }
      return;
    }
    T.dur += dt;
    if (sgn(om) === T.dir && ao > 0.6) {
      // girando no sentido da curva: só aqui se mede (o começo da curva seguinte não contamina esta)
      T.quiet = 0; T.ang += om * dt; T.durA = T.dur; T.psi1 = psiV; T.u1 = u; T.v1 = sp;
      // de quem é este giro: do dedo, ou da assistência / do lábio (que vale se o dedo chegar logo depois)
      if (this._owns(T.dir, psiV)) { if (T.pend > 0) this._adopt(); T.own += ao * dt; }
      else { if (T.pend === 0) T.pendT = st.t; T.pend += ao * dt; }
      if (ao > T.peak) T.peak = ao;
      if (sgn(this.omR) === T.dir) {
        const gl = (L < 0 ? -L : L) / G;
        if (gl > T.gPeak) T.gPeak = gl;
        if (this.jit > T.jit) T.jit = this.jit;
        if (st.slide > T.slide) T.slide = st.slide;
        if (st.slide > 0.5) T.slideT += dt;
        T.gSum += gl * dt;
      }
      if (this.actHeld) T.actT += dt;
      if (st.curlDist < T.cdMin) T.cdMin = st.curlDist;
      if (st.sig > T.sigMax) T.sigMax = st.sig;
      if (u < T.uMin) T.uMin = u; if (u > T.uMax) T.uMax = u;
      if (foam > 0.4) T.foam = true;
    } else {
      T.quiet += dt;
      if (T.pend > 0 && this._owns(T.dir, psiV)) this._adopt();
    }
    if (lipHit) T.lip = true;
    if (!T.fired && (T.ang > 0.8 || T.ang < -0.8)) {
      T.fired = true;
      const F = this.F, P = st.pos;
      // o spray sai para fora da curva: oposto à força lateral
      const psiR = st.boardHeading, sx = Math.sin(psiR) * T.dir, sy = -Math.cos(psiR) * T.dir;
      const load = Math.max(T.gPeak / 1.9, Math.min(1, Math.abs(T.pivot) / 1.5));
      this.emit({
        type: 'turn', t: st.t, power: clamp(load * (0.45 + 0.55 * Math.min(sp / 8, 1.3)) + 0.25 * T.slide, 0, 1),
        pos: { x: P.x, y: P.y, z: P.z }, dir: { x: sx * F.esx, y: sx * F.esy + sy * F.tuy, z: sx * F.esz + sy * F.tuz },
        rot: T.dir, u, speed: sp, slide: T.slide,
      });
    }
    // um giro que ainda espera o comando do jogador não fecha antes de a espera acabar
    if (T.quiet > 0.09 && !(T.pend > 0 && T.quiet < this.K.OWN_HOLD && st.t - T.pendT < 1.7 * this.ownGrace)) this._closeTurn();
  }

  _closeTurn() {
    const T = this.turn, st = this.state;
    if (!T.on) return;
    T.on = false;
    const ang = T.ang < 0 ? -T.ang : T.ang;
    // curva pequena não é evento — salvo, com assistência, a virada lá em cima que sai descendo (quem reage devagar deixa
    // a crista fazer o começo dela: o que se mede é só o fim)
    if (ang < 50 * DEG && !(ang >= this.turnMin && T.uMax >= this.K.TURN_EASY_U && Math.sin(T.psi1) < this.K.TURN_EASY_OUT)) return;
    if (T.pend > 0) { if (this._owns(T.dir, T.psi1)) this._adopt(); else { T.dis += T.pend; T.pend = 0; } }
    const own = T.own + T.dis > 1e-6 ? T.own / (T.own + T.dis) : 1;
    const psi1 = T.psi1, s0 = Math.sin(T.psi0), c0 = Math.cos(T.psi0), s1 = Math.sin(psi1), c1 = Math.cos(psi1);
    const reverse = c0 * c1 < 0 && Math.abs(c0) > 0.3 && Math.abs(c1) > 0.3;
    let kind = 'carve';
    if (reverse && ang > 70 * DEG) kind = 'cutback';
    else if (s0 < -0.25 && s1 > 0.1) kind = 'bottom';
    else if (s0 > 0.25 && s1 < 0.1) kind = 'top';
    this.emit({
      type: 'turnEnd', t: st.t, kind, rot: T.dir, angle: ang / DEG, pathAngle: Math.abs(wrapPi(psi1 - T.psi0)) / DEG, reverse,
      dirIn: c0, dirOut: c1, upIn: s0, upOut: s1,
      duration: T.durA, peakRate: T.peak, gPeak: T.gPeak, pivot: Math.abs(T.pivot) / DEG, jitter: T.jit,
      slide: T.slide, slideTime: T.slideT, action: T.durA > 0 ? Math.min(1, T.actT / T.durA) : 0, gAvg: T.durA > 0 ? T.gSum / T.durA : 0,
      u0: T.u0, u1: T.u1, uMin: T.uMin, uMax: T.uMax, speedIn: T.v0, speedOut: T.v1,
      lip: T.lip, foam: T.foam, s: st.s, phi: st.phi, sig: st.sig, sigMax: T.sigMax, curlDist: st.curlDist, curlDist0: T.cd0, curlDistMin: T.cdMin, t0: T.t0,
      own,
    });
  }

  /**
   * O lábio virou a prancha num pivô (batida). Um pivô pequeno (que sozinho não abriria curva) no fim de uma curva que
   * já girava para esse lado é parte dela: o contato com o lábio fica registrado. Senão fecha a que vinha e abre a de cima.
   */
  _pivotTurn(psi0, psi1, u, sp) {
    const T = this.turn, d = wrapPi(psi1 - psi0), ad = d < 0 ? -d : d, st = this.state;
    // raspar a crista de novo sem virar nada (o dedo ainda não desceu): a curva em curso continua, e continua à espera do comando
    if (this.assist > 0 && T.on && ad <= 0.02) { this.omV = 0; return; }
    if (this.assist > 0 && T.on && ad < 0.3 && sgn(T.ang) === sgn(d) && T.dir === sgn(d)) {
      T.ang += d; T.pivot += d; T.lip = true; T.psi1 = psi1; T.u1 = u; T.v1 = sp; T.quiet = 0; T.durA = T.dur;
      if (u > T.uMax) T.uMax = u;
      if (this._owns(T.dir, psi1)) { if (T.pend > 0) this._adopt(); T.own += ad; } else { if (T.pend === 0) T.pendT = st.t; T.pend += ad; }
      this.omV = 0;
      return;
    }
    this._closeTurn();
    if (d > -0.3 && d < 0.3) return;
    T.on = true; T.dir = sgn(d); T.ang = d; T.dur = 0; T.durA = 0; T.quiet = 0; T.fired = false; T.peak = 0; T.gPeak = 0; T.slide = 0; T.jit = this.jit;
    T.u0 = T.u1 = T.uMin = T.uMax = u; T.v0 = T.v1 = sp; T.psi0 = psi0; T.psi1 = psi1; T.pivot = d; T.lip = true; T.foam = false; T.t0 = st.t;
    T.slideT = 0; T.actT = 0; T.cd0 = T.cdMin = st.curlDist; T.sigMax = st.sig; T.gSum = 0;
    // o pivô é do jogador se o dedo já pedia a volta; senão fica à espera do comando (ver _adopt)
    T.own = 0; T.dis = 0; T.pend = 0; T.pendT = st.t;
    if (this._owns(T.dir, psi1)) T.own = ad; else T.pend = ad;
    this.omV = 0;
  }

  // ───────────────────────────── tubo ─────────────────────────────

  _tube(u, a, busy) {
    const st = this.state, K = this.K, w = this.wave, col = this.col, F = this.F, P = st.pos, dt = DT;
    let cov = false, clear = 99, need = 0;
    if (col.covered) {
      const rf = w.roofAt(col, P.z);
      cov = rf < BIG && rf > P.y + 0.15;
      const hb = lerp(K.BODY_STAND, K.BODY_CROUCH, st.crouch);
      // o corpo fica quase na vertical (a prancha é que inclina): só um quarto da inclinação da face
      const ky = 1 - K.BODY_LEAN * (1 - F.ny), kz = K.BODY_LEAN * F.nz;
      const rh = w.roofAt(col, P.z + hb * kz);
      if (rh < BIG) clear = rh - (P.y + hb * ky);
      const rs = w.roofAt(col, P.z + K.BODY_STAND * kz);
      if (rs < BIG) need = smooth(0.5, 0.12, rs - (P.y + K.BODY_STAND * ky));
    }
    // quem está pilotando se abaixa sob o teto (é reflexo, não decisão; o botão trava e agacha de vez);
    // quem soltou a tela fica em pé, e em tubo pequeno bate a cabeça
    if (busy) this.idleT = 0; else this.idleT += dt;
    this.autoCrouch = this.idleT < 0.6 ? need * (K.TUBE_DUCK + (1 - K.TUBE_DUCK) * a) : 0;
    st.covered = cov; st.roofClear = clear;
    // quem não entrou no tubo de propósito não cai "de tubo": o lábio acertou, ou a espuma alcançou
    const own = this._ownTube();
    if (clear < K.TUBE_HEAD_CLEAR) this._drain(K.TUBE_HEAD_BAL * smooth(K.TUBE_HEAD_CLEAR, K.TUBE_HEAD_CLEAR - 0.4, clear) * dt / this.mStab, u < 0.03 || !own ? 'lip' : 'tube');
    // a bola de espuma vem vindo: quanto mais tempo lá dentro, mais perto da saída ela está
    // (o relógio só anda com o surfista fundo: quem segura uma linha rasa e rápida pode ficar; quem fica lá atrás, não)
    if (cov && col.phi > K.TUBE_DEEP_PHI) this.deepT += dt; else if (this.deepT > 0) this.deepT = Math.max(0, this.deepT - (cov ? 1.5 : 4) * dt);
    const ball = K.FOAMBALL_PHI - K.TUBE_CLOSE * smooth(K.TUBE_CLOSE_T0, K.TUBE_CLOSE_T1, this.deepT);
    this.ballPhi = ball;
    if (cov && col.phi > ball) {
      this._turb();
      this._drain(K.FOAMBALL_BAL * (own ? 1 : 0.6) * clamp((col.phi - ball) / (1 - K.FOAMBALL_PHI), 0, 1.5) * dt / this.mStab, own ? 'tube' : 'foam');
      if (col.phi > K.FOAMBALL_EAT - (K.FOAMBALL_PHI - ball)) {
        // com assistência a espuma engole mas não derruba — sai reto na espuma, a onda acabou para ele
        if (this.pushT > 0) { /* janela de resgate: a espuma empurra */ }
        else if (this._spared() && this.exitT <= 0) { if (st.balance < 0.3) st.balance = 0.3; if (!this._rescue()) this._finish(this._lostTo(), false); }
        else if (this.exitT <= 0) { st.balance = 0; this.balCause = own ? 'tube' : 'foam'; }
      }
    }
    if (col.lam > 0.04 && col.hl > 0.3 && u > K.PITCH_U && col.phi < 0.9) {
      this._drain(K.PITCH_BAL * (1 - K.ASSIST_PITCH * a) * col.hl * smooth(K.PITCH_U, 0.97, u) * dt / this.mStab, 'lip');
    }
    if (cov) {
      this.covT += dt; this.uncT = 0;
      if (this.actHeld) this.tubeActT += dt;
      if (!this.inTube && this.covT > 0.12 && this.exitT <= 0 && this.pushT <= 0) {      // saindo na espuma (ou empurrado por ela) não se abre tubo novo
        this.inTube = true; this.tubeActT = this.actHeld ? 0.12 : 0; this.tubeT0 = st.t - 0.12; this.tubeDepthMax = 0; this.tubeDepthSum = 0; this.tubeN = 0; this.tubeBusy = 0;
        this.emit({ type: 'tubeIn', t: st.t, s: st.s, u, depth: col.phi });
      }
      if (this.inTube) {
        if (col.phi > this.tubeDepthMax) this.tubeDepthMax = col.phi;
        this.tubeDepthSum += col.phi; this.tubeN++;
        if (busy && this.jit < K.TUBE_JITTER && this.exitT <= 0) this.tubeBusy++;       // comando nervoso (zigue-zague) não conta como guiar o tubo
      }
    } else {
      this.uncT += dt; this.covT = 0;
      if (this.inTube && this.uncT > 0.1) this._tubeOut(col.phi < 0.62 && st.balance > 0);
    }
    st.tubeDepth = cov ? col.phi : 0;
    st.tubeTime = this.inTube ? st.t - this.tubeT0 : 0;
  }

  _tubeOut(clean) {
    const st = this.state;
    this.inTube = false;
    this.emit({
      type: 'tubeOut', t: st.t, time: st.t - this.tubeT0 - 0.1, clean,
      depthMax: this.tubeDepthMax, depthAvg: this.tubeN ? this.tubeDepthSum / this.tubeN : 0,
      active: this.tubeN ? this.tubeBusy / this.tubeN : 0, s: st.s, speed: st.speed,
    });
  }

  // ───────────────────────────── aéreo ─────────────────────────────

  _launch(vx, vy, lip, iy, action) {
    const st = this.state, K = this.K, w = this.wave, col = this.col, F = this.F, V = st.vel;
    const foamTop = col.d > 0 ? smooth(col.foamLine - 0.05, col.foamLine + 0.1, 1) * (0.35 + 0.65 * Math.min(col.aer, 1)) : 0;
    const rampQ = clamp(col.sig, 0, 1) * smooth(-0.75, -0.3, col.phi) * (1 - smooth(0.3, 0.75, col.phi)) * (1 - 0.7 * foamTop);
    const charge = (action && this.jumpHold > 0.1) ? Math.min(1, this.jumpHold / K.JUMP_CHARGE_T) : (this.jumpRel < 0.35 ? this.jumpCharge : 0);
    const am = Math.sqrt(this.mAir);
    const vUpRaw = vy * lip.ty;
    let vUp = (vUpRaw * (1 + K.RAMP_BOOST * rampQ) + K.RAMP_POP * rampQ + K.JUMP_POP * charge) * am;
    const cap = K.AIR_VUP_CAP * this.hScale * am;
    vUp = cap * Math.tanh(vUp / cap);
    // O lábio projeta para a frente o bastante para a queda natural cair no meio da face.
    const tgt = w.front(col, K.AIR_LAND_U, _p);
    const dropH = Math.max(0.1, lip.y - tgt.y), dz = tgt.z - lip.z;
    const g = G * K.G_AIR;
    const T = (vUp + Math.sqrt(vUp * vUp + 2 * g * dropH)) / g;
    const vz = clamp(dz / T, 0.15, 4.5);
    V.x = vx * F.esx; V.y = vUp; V.z = vz;
    this.driftBack = Math.min(K.AIR_DRIFT_MAX, vz * (1 - 0.5 * Math.min(1, this.assist / 0.34)));
    st.phase = 'air'; st.airKind = 'air'; this.floatSub = 0;
    this.airT = 0; this.airY0 = st.pos.y; this.airS0 = st.s; this.airPred = T;
    st.airTime = 0; st.airHeight = 0; st.flip = 0; st.grab = false; st.grabTime = 0; st.flipping = false;
    st.spin = 0;
    this.spinRate = clamp(K.SPIN_INHERIT * st.turnRate, -4.5, 4.5);
    this.flipOn = false; this.flipDone = 0; this.flipRate = 0; this.drift = 0;
    this.flipLock = iy < K.FLIP_REARM; this.launchCharge = charge; this.airU = 1; this.flipHold = 0; this.flipWarned = false; this.flipTime = 0; this.flipFast = 0;
    this.grabHold = 0; this.grabRelT = -9; this.grabbed = false; this.iyLaunch = iy; this.aboveRoof = false;
    this.ixLaunch = this.ixNow || 0; this.spinFree = false;
    this.snapping = false; this.jumpHold = 0; this.jumpRel = 9; this.kickT = 0;
    this.railI *= 0.3;
    const beta = Math.atan2(vy, Math.abs(vx));
    this.launchInfo = { speed: Math.hypot(vx, vy), vUp, beta: beta / DEG, ramp: rampQ, charge, s: st.s, phi: col.phi, sig: col.sig, pred: T };
    this.emit({ type: 'launch', t: st.t, ...this.launchInfo, preSpin: this.spinRate, pos: { x: st.pos.x, y: st.pos.y, z: st.pos.z } });
    this._orientAir();
  }

  _stepAir(ix, iy, im, action) {
    const st = this.state, K = this.K, w = this.wave, col = this.col, dt = DT, a = this.assist;
    const V = st.vel, P = st.pos;
    const isAir = st.airKind === 'air';
    const g = G * K.G_AIR;
    this.airT += dt;
    if (isAir) {
      // backflip: puxar para baixo, decidido, depois de sair do lábio. É compromisso: uma vez iniciado, completa.
      // O gesto tem de nascer no ar: o comando que já vinha descendo na decolagem (batida atrasada, dedo que ia
      // voltar para a base) não conta enquanto não voltar acima de FLIP_REARM. A volta se encaixa no voo que resta:
      // dura de FLIP_T_MIN (corpo grupado; com grab, um pouco menos) a FLIP_T_MAX. Se nem a volta mais rápida
      // cabe, o flip não começa e sai um aviso.
      if (this.airT <= K.FLIP_ARM) { if (iy < K.FLIP_REARM) this.flipLock = true; }
      else if (this.flipLock && iy >= K.FLIP_REARM) this.flipLock = false;
      if (!this.flipOn && this.flipDone === 0) {
        const win = Math.max(K.FLIP_WINDOW, K.FLIP_WINDOW_FRAC * this.airPred);
        if (this.airT > K.FLIP_ARM && this.airT <= win && !this.flipLock && (action || this.launchCharge >= K.FLIP_CHARGE) && iy <= K.FLIP_Y && ix < K.FLIP_X && ix > -K.FLIP_X) this.flipHold += dt;
        else this.flipHold = 0;
        if (this.flipHold >= K.FLIP_HOLD) {
          const rem = this.airPred - this.airT - K.FLIP_MARGIN;
          const tMin = K.FLIP_T_MIN * (action ? K.FLIP_GRAB_MUL : 1) / this.mAir, tMax = K.FLIP_T_MAX / this.mAir;
          if (rem >= tMin) {
            const D = rem < tMax ? rem : tMax;
            this.flipOn = true; this.flipRate = TWO_PI / D; this.flipTime = D;
            // 0 = volta lenta e folgada; 1 = a mais rápida que o corpo dá (com grab)
            this.flipFast = clamp((tMax - D) / (tMax - K.FLIP_T_MIN * K.FLIP_GRAB_MUL / this.mAir), 0, 1);
            this.emit({ type: 'flipStart', t: st.t, time: D, fast: this.flipFast, airLeft: rem + K.FLIP_MARGIN });
          } else if (!this.flipWarned) {
            this.flipWarned = true; this.flipHold = 0;
            this.emit({ type: 'warn', t: st.t, kind: 'flip', text: 'Sem altura para o flip', airLeft: rem + K.FLIP_MARGIN, need: tMin + K.FLIP_MARGIN });
          }
        }
      }
      if (this.flipOn) {
        st.flip += this.flipRate * dt;
        if (st.flip >= TWO_PI) { st.flip = TWO_PI; this.flipOn = false; this.flipDone = 1; }
      } else {
        // deriva: para baixo = cair mais à frente (flat); para cima = segurar perto do lábio
        let want = -iy * K.AIR_DRIFT_MAX;
        if (want < -this.driftBack) want = -this.driftBack;   // com assistência não se cai por trás da onda sem querer
        // …nem se vai parar no flat: quem puxa para baixo já em cima da transição só ajusta a descida
        if (a > 0 && want > 0) want *= 1 - Math.min(1, a / K.AIR_SAFE_A) * (1 - smooth(K.AIR_SAFE_U0, K.AIR_SAFE_U1, this.airU));
        let dd = want - this.drift; const mx = K.AIR_DRIFT * dt;
        if (dd > mx) dd = mx; else if (dd < -mx) dd = -mx;
        this.drift += dd; V.z += dd;
      }
      // giro: steerX comanda com aceleração angular limitada; dedo solto amortece
      // o dedo que ficou onde estava na decolagem não é um pedido de giro: girar é um gesto novo no ar
      // (o comando andou de lado desde a decolagem, ou o dedo soltou e voltou)
      const dead = 0.15 + K.ASSIST_SPIN_DEAD * a, aix = ix < 0 ? -ix : ix;
      if (!this.spinFree) {
        const dx = ix - this.ixLaunch;
        if (dx > K.SPIN_LATCH || dx < -K.SPIN_LATCH || im < 0.1) this.spinFree = true;
      }
      if (aix > dead && this.spinFree) {
        const target = -sgn(ix) * (0.35 + 0.65 * (aix - dead) / (1 - dead)) * K.SPIN_MAX * this.mAir;
        let dw = target - this.spinRate; const mw = K.SPIN_ACC * this.mAir * dt;
        if (dw > mw) dw = mw; else if (dw < -mw) dw = -mw;
        this.spinRate += dw;
      } else this.spinRate *= this.fSpin;
      // grab
      if (action) {
        this.grabHold += dt;
        if (this.grabHold >= K.GRAB_T) {
          if (!st.grab) { st.grab = true; this.grabbed = true; this.emit({ type: 'grab', t: st.t }); }
          st.grabTime += dt;
        }
      } else { if (st.grab) this.grabRelT = this.airT; st.grab = false; this.grabHold = 0; }
      // ajuda de alinhamento no fim da queda
      if (a > 0 && V.y < 0 && !this.flipOn && this.flipDone === 0) {
        const hNow = w.heightAt(col, P.z, _h).y;
        const tl = (P.y - hNow) / (-V.y + 0.5);
        if (tl < 0.3) {
          const e = wrapPi(st.spin), tgt = e > PI / 2 ? PI : e < -PI / 2 ? -PI : 0;
          let d = tgt - e; const mx = a * 5.5 * dt;
          if (d > mx) d = mx; else if (d < -mx) d = -mx;
          st.spin += d; this.spinRate *= 1 - a * 0.08;
        }
      }
      st.spin += this.spinRate * dt;
    }
    V.y -= g * dt;
    P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
    st.t += dt; st.s = P.x;
    st.airTime = this.airT;
    const hAbove = P.y - this.airY0;
    if (hAbove > st.airHeight) st.airHeight = hAbove;

    w.column(P.x, st.t - this.lag, col); this.colOk = false;
    // pousou em cima do lábio lançado?
    if (isAir && col.covered) {
      const rf = w.roofAt(col, P.z);
      if (rf < BIG) {
        if (P.y > rf + 0.12) this.aboveRoof = true;
        else if (this.aboveRoof && V.y < 0) { P.y = rf + 0.12; this._land(null, true); return; }
      } else this.aboveRoof = false;
    }
    const h = w.heightAt(col, P.z, _h);
    this.airU = h.region === 'back' ? 1 : h.u;
    if (P.y <= h.y && this.airT > 0.05) { P.y = h.y; this._land(h, false); return; }
    this._orientAir();
    this._contextAir();
    if (this.airT > 6) { this._wipeout('landing'); }
  }

  /** Orientação no ar: o bico acompanha a trajetória (como uma flecha) + giro + flip. */
  _orientAir() {
    const st = this.state, V = st.vel;
    const sp = Math.hypot(V.x, V.y, V.z) || 1;
    // base: f0 ao longo da velocidade (suavizada pelo horizontal para não virar no ápice vertical)
    let fx = V.x, fy = V.y * 0.8, fz = V.z;
    const hm = Math.hypot(fx, fz);
    if (hm < 1.2) { fx += this.lineDir * (1.2 - hm); }
    let m = Math.hypot(fx, fy, fz) || 1; fx /= m; fy /= m; fz /= m;
    // up de referência: entre a vertical e a praia (inclinação típica da face onde se pousa)
    let ux = 0, uy = 0.8, uz = 0.6;
    const d = ux * fx + uy * fy + uz * fz; ux -= d * fx; uy -= d * fy; uz -= d * fz;
    m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m;
    // lateral = up × fwd
    let lx = uy * fz - uz * fy, ly = uz * fx - ux * fz, lz = ux * fy - uy * fx;
    // giro em torno de up
    const cs = Math.cos(st.spin), sn = Math.sin(st.spin);
    let gx = fx * cs + lx * sn, gy = fy * cs + ly * sn, gz = fz * cs + lz * sn;
    // flip em torno do eixo lateral (bico sobe e vai para trás)
    if (st.flip !== 0 && st.flip < TWO_PI) {
      const cf = Math.cos(st.flip), sf = Math.sin(st.flip);
      const hx = gx * cf + ux * sf, hy = gy * cf + uy * sf, hz = gz * cf + uz * sf;
      const vx = ux * cf - gx * sf, vy = uy * cf - gy * sf, vz = uz * cf - gz * sf;
      gx = hx; gy = hy; gz = hz; ux = vx; uy = vy; uz = vz;
    }
    st.fwd.x = gx; st.fwd.y = gy; st.fwd.z = gz;
    st.up.x = ux; st.up.y = uy; st.up.z = uz;
    st.nrm.x = 0; st.nrm.y = 1; st.nrm.z = 0;
    st.turnRate = this.spinRate; st.flipping = this.flipOn;
    st.speed = sp;
  }

  _contextAir() {
    const st = this.state, col = this.col, V = st.vel;
    st.phi = col.phi; st.sig = col.sig; st.curlDist = st.s - this.wave.curlS(st.t - this.lag);
    st.inFoam = false; st.foam = 0; st.covered = false; st.tubeDepth = 0; st.roofClear = 99;
    st.vs = V.x; st.vu = V.y; st.rail *= 0.9; st.slide *= 0.9; st.stall = 0; st.lipIn = 99; st.armed = 0;
    st.speed = Math.hypot(V.x, V.y, V.z);
    st.speedGround = Math.hypot(V.x, V.y, V.z + this.wave.c);
    st.speedWater = st.speed;
    st.heading = Math.atan2(V.y, V.x);
    st.hollow = col.hl; st.lam = col.lam; st.foamLine = col.foamLine; st.feather = col.feather; st.lipArc = col.lipArc;
    this.gSm += (0 - this.gSm) * 0.3;
  }

  /** Toque na água. h = resultado de heightAt (ou null se pousou em cima do lábio). */
  _land(h, onLip) {
    const st = this.state, K = this.K, w = this.wave, col = this.col, V = st.vel, P = st.pos, a = this.assist;
    const isAir = st.airKind === 'air';
    const info = this.launchInfo || {};
    const base = {
      airTime: this.airT, airHeight: st.airHeight, spin: st.spin / DEG, flip: st.flip / DEG, flips: this.flipDone,
      flipTime: this.flipTime, flipFast: this.flipFast,
      grab: this.grabbed, grabTime: st.grabTime, dist: Math.abs(st.s - this.airS0), s: st.s,
    };
    if (onLip) {
      // Caiu em cima do lábio lançado: se ainda está firme vira floater; se já desabou, é queda.
      const q = isAir ? this._landQuality(0, 2.5, 'lip', false) : null;
      if (isAir) {
        if (q.fail || col.phi > 1.05) {
          this.emit({ type: 'land', t: st.t, quality: 0, zone: 'lip', ...base, misalign: q.e / DEG, impact: 2.5, reverse: false });
          this._wipeout(q.fail && q.cause ? q.cause : 'lip'); return;
        }
        this.emit({ type: 'land', t: st.t, quality: q.q, zone: 'lip', ...base, misalign: q.e / DEG, impact: 2.5, reverse: q.rev });
        this._drain((1 - q.q) * K.LAND_BAL * 0.6 / this.mStab, 'landing');
        st.spin = 0; st.flip = 0; st.grab = false;
      }
      st.u = 1; st.airKind = '';
      this._enterFloater(V.x, 0);
      return;
    }
    if (h.region === 'back') {
      if (isAir) this.emit({ type: 'land', t: st.t, quality: 0, zone: 'back', ...base, misalign: 0, impact: 0, reverse: false });
      else this.emit({ type: 'floaterOut', t: st.t, time: this.floatT, dist: Math.abs(st.s - this.floatS0), clean: false, quality: 0 });
      st.airKind = '';
      this._end('kickout'); return;
    }
    const u = clamp(h.u, -1, K.U_TOP);
    const F = this._frame(P.x, u, st.t, true);
    const vn = V.x * F.nx + V.y * F.ny + V.z * F.nz;
    let vx = V.x * F.esx + V.y * F.esy + V.z * F.esz;
    let vy = V.y * F.tuy + V.z * F.tuz;
    const broke = col.d > 0, fl = broke ? col.foamLine : 2;
    const inFoam = u > fl - 0.03;
    const zone = inFoam ? 'foam' : u < 0.04 ? 'flat' : u < 0.3 ? 'transition' : 'face';
    const impact = (vn < 0 ? -vn : 0) * (inFoam ? 0.6 : 1);
    st.u = u; st.s = P.x; P.y = F.y; P.z = F.z;
    st.impact = impact; this.gSpike = 1 + impact * 0.35;
    this.skipLoad = true; this.colOk = true;
    this.railI = 0; this.snapping = false; this.vyState = 0; this.uTopSince = u; this.climbBeta = 0;
    this.uHold = clamp(u, 0.2, 0.7);

    if (!isAir) {
      // descida do floater
      const qI = impact <= K.LAND_VN_SOFT ? 1 : lerp(1, 0.3, clamp((impact - K.LAND_VN_SOFT) / (K.LAND_VN_HARD - K.LAND_VN_SOFT), 0, 1));
      const q = qI * (inFoam ? 0.9 : zone === 'flat' ? 0.78 : 1);
      this._setTangent(vx, vy, 0.82 + 0.18 * q, 0);
      st.phase = 'face'; st.airKind = '';
      this._drain((1 - q) * K.LAND_BAL * 0.7 / this.mStab, 'landing');
      const ok = st.balance > 0 && impact < K.LAND_VN_HARD * 1.15;
      this.emit({ type: 'floaterOut', t: st.t, time: this.floatT, dist: Math.abs(st.s - this.floatS0), clean: ok && q > 0.45, quality: ok ? q : 0, zone, impact });
      st.floatTime = 0;
      if (!ok) this._wipeout('landing');
      return;
    }

    const Q = this._landQuality(0, impact, zone, st.grab || (this.airT - this.grabRelT < 0.07));
    const ev = { type: 'land', t: st.t, quality: Q.fail ? 0 : Q.q, zone, ...base, misalign: Q.e / DEG, impact, reverse: Q.rev,
      launch: info, u, phi: col.phi };
    st.airKind = '';
    if (Q.fail) {
      this._setTangent(vx, vy, 0.5, 0);
      this.emit(ev); this._wipeout(Q.cause); return;
    }
    this._setTangent(vx, vy, (0.78 + 0.22 * Q.q) * (Q.rev ? 0.92 : 1), Q.q >= 0.8 ? K.LAND_BONUS * (Q.q - 0.8) / 0.2 : 0);
    st.phase = 'face';
    // pousar a volta rápida do flip cobra equilíbrio (a assistência absorve a maior parte)
    this._drain(((1 - Q.q) * K.LAND_BAL + (this.flipDone > 0 ? K.FLIP_LAND_BAL * (0.3 + 0.7 * this.flipFast) * (1 - K.FLIP_ASSIST * this.assist) : 0)) / this.mStab, 'landing');
    this.emit(ev);
    if (st.balance <= 0) {
      // com assistência, pouso decente não derruba quem já vinha sem equilíbrio: quem cai é quem pousa mal
      // (qualidade exigida: 0,45 no Iniciante, ≈ 0,68 no Intermediário, sem perdão a partir de 0,3; flip não tem perdão)
      const eA = smooth(K.ELASTIC_A0, 1, this.assist);
      if (eA > 0 && this.flipDone <= 0 && Q.q >= lerp(K.LAND_SPARE_Q0, K.LAND_SPARE_Q1, eA)) st.balance = K.LAND_SPARE_BAL;
      else { this._wipeout('landing'); return; }
    }
    if (Q.rev) {
      // pouso de costas: a prancha completa a volta deslizando (air reverse)
      this.revertT = K.REVERT_T; this.revertFrom = st.spin > 0 ? PI : -PI;
      this.emit({ type: 'revert', t: st.t });
    }
    st.spin = 0; st.flip = 0; st.grab = false; st.flipping = false;
    const wf = w.flow(col, F.y);
    this.psiB = Math.atan2(vy - wf, vx);
    this.psiVPrev = Math.atan2(vy, vx);
  }

  /** Qualidade contínua do pouso (0..1) e causa da queda, se houver. Janelas largas e legíveis. */
  _landQuality(_unused, impact, zone, grabHeld) {
    const st = this.state, K = this.K, a = this.assist;
    // risco proporcional: quanto mais rápida a volta do flip, mais estreita a janela do pouso (giro e flip)
    const flipped = this.flipOn || this.flipDone > 0;
    // (o flip é manobra avançada: a assistência não alarga a janela de quem virou de cabeça para baixo)
    const wide = (1 + (flipped ? 0 : 0.25 * a) + 0.2 * (this.mStab - 1) + (zone === 'foam' ? 0.15 : 0)) * (flipped ? 1 - K.FLIP_RISK * this.flipFast : 1);
    const clean = K.LAND_CLEAN * wide, sloppy = K.LAND_SLOPPY * wide, rev = K.LAND_REV * wide;
    const e = Math.abs(wrapPi(st.spin));
    let qA, isRev = false, fail = false, cause = 'landing';
    if (e <= clean) qA = lerp(1, 0.74, e / clean);
    else if (e <= sloppy) qA = lerp(0.74, 0.14, (e - clean) / (sloppy - clean));
    else if (PI - e <= rev) { isRev = true; const er = PI - e; qA = er <= clean ? lerp(0.96, 0.7, er / clean) : lerp(0.7, 0.14, (er - clean) / (rev - clean)); }
    else { qA = 0; fail = true; }
    // flip: precisa estar perto de em pé
    let qF = 1;
    if (this.flipOn || (st.flip > 0 && st.flip < TWO_PI)) {
      const ef = Math.abs(wrapPi(st.flip)), fc = K.FLIP_CLEAN * wide, fs = K.FLIP_SLOPPY * wide;
      if (ef <= fc) qF = lerp(1, 0.75, ef / fc);
      else if (ef <= fs) qF = lerp(0.75, 0.16, (ef - fc) / (fs - fc));
      else { qF = 0; fail = true; cause = 'nose'; }
    }
    // impacto
    let qI = 1;
    if (impact > K.LAND_VN_SOFT) {
      qI = lerp(1, 0.25, clamp((impact - K.LAND_VN_SOFT) / (K.LAND_VN_HARD - K.LAND_VN_SOFT), 0, 1));
      if (impact > K.LAND_VN_HARD * (0.95 + 0.15 * a)) { fail = true; cause = 'landing'; }
    }
    const qZ = zone === 'foam' ? 0.86 : zone === 'flat' ? 0.74 : zone === 'lip' ? 0.7 : 1;
    const qG = grabHeld ? (0.32 + 0.3 * a) : 1;
    const q = clamp(qA * qF * qI * qZ * qG, 0, 1);
    if (!fail && q < 0.1) { fail = true; }
    return { q, e: isRev ? PI - e : e, rev: isRev, fail, cause };
  }

  _setTangent(vx, vy, keep, bonus) {
    const st = this.state, F = this.F, V = st.vel;
    const m = Math.hypot(vx, vy);
    const k = m > 1e-6 ? (m * keep + bonus) / m : 0;
    vx *= k; vy *= k;
    V.x = vx * F.esx; V.y = vx * F.esy + vy * F.tuy; V.z = vx * F.esz + vy * F.tuz;
  }

  // ───────────────────────────── floater ─────────────────────────────

  _enterFloater(vx, vy) {
    const st = this.state;
    st.phase = 'floater'; this.floatSub = 0; this.floatT = 0; this.floatS0 = st.s;
    const d = Math.abs(vx) > 0.5 ? sgn(vx) : this.lineDir;
    this.fvx = d * Math.hypot(vx, vy * 0.7);
    this.fy = st.pos.y; this.fz = st.pos.z;
    this.snapping = false; this.kickT = 0; this.railI *= 0.4;
    if (this.inTube) this._tubeOut(false);
    this.emit({ type: 'floaterIn', t: st.t, s: st.s, speed: Math.abs(this.fvx), phi: this.col.phi });
  }

  _stepFloat(ix, iy, im, action) {
    const st = this.state, K = this.K, w = this.wave, col = this.col, dt = DT, P = st.pos, V = st.vel;
    this.floatT += dt; st.t += dt; st.floatTime = this.floatT;
    let vx = this.fvx * this.fFloat + ix * 1.2 * dt;
    this.fvx = vx;
    const s1 = st.s + vx * dt;
    w.column(s1, st.t - this.lag, col); this.colOk = false;
    // topo do que houver ali: lábio lançado, crista ou pilha de espuma
    const th = col.lipArc > 0.02 ? (col.thTop < PI ? col.thTop : PI) : col.thF;
    const zt = col.zc - col.A * Math.sin(th), yt = -col.dip + col.B * (1 - Math.cos(th));
    const oy = this.fy, oz = this.fz;
    this.fy += (yt - this.fy) * this.kFloat; this.fz += (zt - this.fz) * this.kFloat;
    P.x = s1; P.y = this.fy + 0.05; P.z = this.fz;
    V.x = vx; V.y = (this.fy - oy) / dt; V.z = (this.fz - oz) / dt;
    st.s = s1; st.u = 1;
    st.crouch += ((action ? 1 : 0.35) - st.crouch) * this.kCrouch;
    // orientação: prancha ao longo da crista, levemente virada para a praia
    const d = vx < 0 ? -1 : 1;
    st.fwd.x = d * 0.97; st.fwd.y = 0; st.fwd.z = 0.24;
    st.up.x = 0; st.up.y = 0.97; st.up.z = 0.24; st.nrm.x = 0; st.nrm.y = 1; st.nrm.z = 0;
    this.psiB = d > 0 ? -0.2 : PI + 0.2; this.psiVPrev = d > 0 ? 0 : PI;
    st.turnRate = 0; st.rail *= 0.9; st.slide *= 0.9;
    this._contextAir();
    st.vs = vx; st.vu = 0; st.speed = Math.abs(vx); st.inFoam = col.d > 0 && col.foamLine < 0.9; st.heading = d > 0 ? 0 : PI;
    this._turb();
    this._drain((K.FLOAT_BAL + 0.5 * smooth(0.95, 1.25, col.phi)) * (0.5 + Math.abs(this.tnx)) * dt / this.mStab, 'foam');

    if (this.floatT > 0.1 && col.phi < 0.03) {
      // chegou na parede que ainda não quebrou: reentra por cima, sem queda
      const F = this._frame(s1, 0.97, st.t, true);
      P.y = F.y; P.z = F.z; st.u = 0.97;
      const vy = -1.4;
      V.x = vx * F.esx; V.y = vx * F.esy + vy * F.tuy; V.z = vx * F.esz + vy * F.tuz;
      st.phase = 'face'; this.colOk = true; this.skipLoad = true; this.vyState = 0; this.uTopSince = 0.97; this.uHold = 0.6;
      this.emit({ type: 'floaterOut', t: st.t, time: this.floatT, dist: Math.abs(st.s - this.floatS0), clean: true, quality: 0.9, zone: 'face', impact: 0 });
      st.floatTime = 0;
      return;
    }
    if (this.floatT > 0.15 && (iy < -0.35 || col.phi > 1.12 || Math.abs(vx) < 2.2 || this.floatT > K.FLOAT_MAX_T)) {
      // desce pela frente
      this.floatSub = 1; st.airKind = 'float'; this.airT = 0; this.airY0 = P.y; this.airS0 = st.s; st.airTime = 0; st.airHeight = 0;
      const edge = col.covered ? Math.max(0, col.zTip + 0.3 - P.z) : 0;
      V.x = vx; V.y = -0.4; V.z = Math.max(K.FLOAT_DROP_FWD, edge / 0.28);
      this.aboveRoof = false;
    }
    if (st.balance <= 0) this._wipeout(this.balCause);
  }

  // ───────────────────────────── queda e fim ─────────────────────────────

  _drain(amount, cause) {
    if (amount <= 0 || this.exitT > 0) return;
    if (this.pushT > 0 && (cause === 'foam' || cause === 'lip' || cause === 'tube')) return;      // janela de resgate: a espuma empurra, não derruba
    const st = this.state;
    st.balance -= amount;
    if (amount > 0.0015 || st.balance < 0.5) this.balCause = cause;
  }

  /**
   * Engolido dentro do tubo sem cair? Iniciante (assist ≥ 0,9): sempre. Intermediário (≥ 0,65): só quem não travou
   * com o botão dentro deste tubo — quem foi alcançado pela onda sai na espuma; quem escolheu ficar fundo, cai.
   */
  _spared() { return this.assist >= 0.9 || (this.assist >= this.K.ASSIST_EXIT && this.tubeActT < 0.25); }

  /** A onda engoliu o surfista: está coberto pelo lábio ou ficou bem para trás da linha de quebra (onde já seria dado como alcançado). */
  _swallowed() { const st = this.state; return st.covered || st.curlDist < -this.K.CAUGHT_DIST; }

  /** Quem levou o surfista que terminou em pé: a seção que fechou ('closed') ou a espuma que alcançou ('foam'). */
  /**
   * A espuma empurra em vez de encerrar (proporcional à assistência): um empurrão de volta para a linha e uma janela
   * para voltar à face. Devolve true se abriu a janela; false se não há perdão (sem assistência, já usou os empurrões
   * desta onda, ou a onda fechou de vez).
   */
  _rescue() {
    const K = this.K, st = this.state, eA = smooth(K.ELASTIC_A0, 1, this.assist);
    if (eA <= 0 || this.pushT > 0 || this.exitT > 0 || this.pushN >= Math.round(K.PUSH_MAX * eA) || this._lostTo() !== 'foam' || st.s <= -20) return false;
    if (this.inTube) this._tubeOut(false);                 // tubo de que a espuma teve de tirar não é tubo completado
    this.pushT = K.PUSH_T0 + (K.PUSH_T1 - K.PUSH_T0) * eA; this.pushN++; this.caughtT = 0; this.foamT = 0; this.lineDir = 1;
    if (st.balance < K.PUSH_BAL) st.balance = K.PUSH_BAL;
    this.emit({ type: 'warn', t: st.t, kind: 'espuma', text: 'A espuma te empurra: volte para a face', dist: st.curlDist, push: true, window: this.pushT, left: Math.round(K.PUSH_MAX * eA) - this.pushN });
    return true;
  }

  _lostTo() { const st = this.state, w = this.wave; return st.t - this.lag > w.duration || st.s > w.length || st.t - this.closedOverT < 8 ? 'closed' : 'foam'; }

  /** O tubo é do jogador (entrou de propósito): está numa seção de tubo, ou travou/agachou lá dentro. */
  _ownTube() { return this.tubeActT >= 0.25 || this.state.section === 'tubo'; }

  _balance(recoverMul) {
    const st = this.state;
    if (st.phase === 'wipeout' || st.phase === 'out') return;
    if (st.balance <= 0) {
      // Iniciante engolido dentro do tubo: a espuma leva, ele não cai
      if ((this.balCause === 'tube' || this._swallowed()) && this._spared() && this.exitT <= 0) { st.balance = 0.3; if (!this._rescue()) this._finish(this._lostTo(), false); return; }
      this._wipeout(this.balCause); return;
    }
    if (st.balance < 1) {
      st.balance += this.K.BAL_RECOVER * this.mStab * recoverMul * (0.75 + 0.5 * st.crouch) * DT;
      if (st.balance > 1) st.balance = 1;
    }
  }

  _closeAll(clean) {
    this._closeTurn();
    if (this.inTube) this._tubeOut(clean);
  }

  _wipeout(cause) {
    const st = this.state;
    if (st.phase === 'wipeout' || st.phase === 'out') return;
    // engolido pelo tubo com assistência: sai na espuma em vez de cair (ver _spared)
    if ((cause === 'tube' || (this._swallowed() && (cause === 'foam' || cause === 'lip'))) && (st.phase === 'face' || st.phase === 'drop') && (this.exitT > 0 || this._spared())) {
      st.balance = 0.3;
      if (this.exitT <= 0 && !this._rescue()) this._finish(this._lostTo(), false);
      return;
    }
    // a onda já acabou e fechou em cima dele: com assistência isso é fim de onda, não queda
    if (this.assist >= this.K.ASSIST_EXIT && cause !== 'landing' && (st.phase === 'face' || st.phase === 'drop') && st.t - this.lag > this.wave.duration) {
      st.balance = 0.3;
      if (this.exitT <= 0) this._finish('closed', false);
      return;
    }
    const wasAir = st.phase === 'air' || (st.phase === 'floater');
    this._closeTurn();
    if (this.inTube) this._tubeOut(false);
    if (st.phase === 'floater' && this.floatSub === 0) {
      this.emit({ type: 'floaterOut', t: st.t, time: this.floatT, dist: Math.abs(st.s - this.floatS0), clean: false, quality: 0 });
    }
    st.balance = 0; st.phase = 'wipeout'; st.airKind = '';
    this.wipeT = 0; this.wipeAir = wasAir; this.colOk = false;
    this.emit({ type: 'wipeout', t: st.t, cause, pos: { x: st.pos.x, y: st.pos.y, z: st.pos.z }, speed: st.speed });
  }

  _stepWipe() {
    const st = this.state, K = this.K, w = this.wave, col = this.col, dt = DT, V = st.vel, P = st.pos;
    this.wipeT += dt; st.t += dt;
    w.column(P.x, st.t - this.lag, col);
    const h = w.heightAt(col, P.z, _h);
    if (P.y > h.y + 0.05) {
      V.y -= G * dt; V.x *= 0.995; V.z *= 0.995;
      P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
    } else {
      // na água: a espuma leva
      const f = Math.exp(-3.2 * dt);
      V.x *= f; V.z = V.z * f + 0.6 * dt; V.y = 0;
      P.x += V.x * dt; P.z += V.z * dt;
      P.y = w.heightAt(col, P.z, _h).y - 0.15;
    }
    st.s = P.x; st.speed = Math.hypot(V.x, V.y, V.z);
    st.rail *= 0.9; st.slide = 0; st.crouch = 1;
    st.phi = col.phi; st.sig = col.sig; st.curlDist = st.s - w.curlS(st.t - this.lag);
    st.covered = false; st.tubeDepth = 0; st.grab = false;
    if (this.wipeT >= K.WIPE_TIME) this._end('wipeout');
  }

  _end(reason) {
    const st = this.state;
    if (this.done) return;
    this._closeTurn();
    if (this.inTube) this._tubeOut(reason !== 'wipeout' && reason !== 'foam');
    this.done = true; st.phase = 'out';
    this.emit({ type: 'end', t: st.t, reason });
  }

  // ───────────────────────────── utilidades ─────────────────────────────

  /** Ruído suave determinístico para a turbulência da espuma. */
  _turb() {
    if (this.turbStamp === this.state.t) return;
    this.turbStamp = this.state.t;
    this.turbT -= DT;
    if (this.turbT <= 0) {
      this.turbT = 0.10 + 0.10 * this.rng.next();
      this.tgx = this.rng.next() * 2 - 1; this.tgy = this.rng.next() * 2 - 1;
    }
    this.tnx += (this.tgx - this.tnx) * 0.12; this.tny += (this.tgy - this.tny) * 0.12;
  }

  /** Preenche o contexto da onda no ponto do surfista (na face). */
  _context(vx, vy, foam, wf) {
    const st = this.state, col = this.col, w = this.wave, V = st.vel;
    st.phi = col.phi; st.sig = col.sig; st.curlDist = st.s - w.curlS(st.t - this.lag);
    st.foam = foam; st.inFoam = foam > 0.35;
    st.vs = vx; st.vu = vy; st.speed = Math.hypot(vx, vy);
    st.speedGround = Math.hypot(V.x, V.y, V.z + w.c);
    st.speedWater = Math.hypot(vx, vy - wf);
    st.flow = wf; st.lineDir = this.lineDir;
    st.control = this.assist > 0 ? (1 - smooth(this.K.CTL_OVR0, this.K.CTL_OVR1, this.ovr)) * (1 - smooth(this.K.CTL_FID0, this.K.CTL_FID1, this.fid)) : 1;
    st.hollow = col.hl; st.lam = col.lam; st.foamLine = col.foamLine; st.feather = col.feather; st.lipArc = col.lipArc;
  }

  /** Fecha o passo: suavizações, seção, fim da onda, guarda contra NaN. */
  _post() {
    const st = this.state, K = this.K, w = this.wave;
    if (this.done) return;
    // carga
    if (this.gSpike > 0.01) { this.gSm = Math.max(this.gSm, this.gSpike); this.gSpike *= 0.9; }
    st.gforce = this.gSm;
    if (st.impact > 0.01) st.impact *= 0.94; else st.impact = 0;
    if (st.phase !== 'air' && !(st.phase === 'floater' && this.floatSub === 1)) { st.airTime = 0; }
    const P = st.pos, V = st.vel;
    if (!(P.x === P.x && P.y === P.y && P.z === P.z && V.x === V.x && V.y === V.y && V.z === V.z && st.u === st.u)) {
      // nunca deveria acontecer; se acontecer, encerra em vez de espalhar NaN
      P.x = st.s === st.s ? st.s : 0; P.y = 0; P.z = 0; V.x = V.y = V.z = 0; st.u = 0; st.speed = 0;
      this.emit({ type: 'error', t: st.t, what: 'nan' });
      this._end('wipeout'); return;
    }
    if (st.phase === 'wipeout') return;
    const sec = w.sectionAt(st.s); st.section = sec.kind;
    this._lookAhead();
    // fim da onda
    const onFace = st.phase === 'face' || st.phase === 'drop';
    if (onFace) {
      const col = this.col;
      if (this.exitT > 0) {
        st.exiting = true;
        this.exitT -= DT;
        if (this.exitT <= 0) { this._closeAll(false); this._end(this.exitReason); }
        return;
      }
      if (st.foam > 0.6 && col.phi > 1.25) this.foamT += DT; else if (this.foamT > 0) this.foamT = Math.max(0, this.foamT - 2 * DT);
      if (st.speed < 1.2) this.lowT += DT; else this.lowT = 0;
      const tw = st.t - this.lag;                // relógio da onda (ela atrasa quando espera o surfista)
      const over = tw > w.duration;
      // teto de duração: a onda completa termina em pé
      if (st.t >= K.RIDE_MAX - K.WARN_T && !this.warnedEnd) { this.warnedEnd = true; this.emit({ type: 'warn', t: st.t, kind: 'fechando', text: 'Última seção', in: K.RIDE_MAX - st.t, dist: 0, len: 0, last: true }); }
      if (st.t >= K.RIDE_MAX - (this.assist >= K.ASSIST_EXIT ? K.EXIT_T : 0)) {
        this._finish('time', true);
        if (this.exitT > 0) this.exitT = clamp(K.RIDE_MAX - st.t, 0.3, K.EXIT_T);      // quem estava no ar na hora do teto pousa e sai logo
        return;
      }
      // a espuma vem ganhando: avisa uma vez por seção (quem está no tubo sabe disso)
      const dcd = (st.curlDist - this.cdPrev) / DT; this.cdPrev = st.curlDist;
      if (st.curlDist < 2.5 && st.curlDist > -4 && dcd < -0.8 && !st.covered && st.foam < 0.4) this.gainT += DT; else this.gainT = 0;
      if (this.gainT > 0.45) {
        this.gainT = 0;
        const si = w.sectionIndex(st.s);
        if (this.warnedFoam !== si && sec.kind !== 'fechada') { this.warnedFoam = si; this.emit({ type: 'warn', t: st.t, kind: 'espuma', text: 'A espuma vem vindo', dist: st.curlDist }); }
      }
      // pego pela espuma, com a onda indo embora: com assistência não fica apanhando, endireita e sai
      const eA = smooth(K.ELASTIC_A0, 1, this.assist);       // perdão: 1 no Iniciante, 0,5 no Intermediário, 0 do Avançado para baixo
      // a onda espera quem ficou para trás do bolso (não espera quem está no tubo nem depois de acabar)
      //  — no tubo ela não espera (tubo se faz por conta própria); espera quem a espuma está empurrando
      if (eA > 0 && !over) {
        const need = this.pushT > 0 ? 1 : st.covered ? 0 : 1 - smooth(-K.ELASTIC_D, 1, st.curlDist);
        this.lagNeed = this.pushT > 0 || st.phase !== 'face' ? 0 : need;
        if (need > 0) { this.lag += K.ELASTIC * eA * need * DT; st.waveLag = this.lag; if (this.el) this.el.lag = this.lag; }
      }
      if (this.assist >= K.ASSIST_EXIT) {
        if (st.foam > 0.5 && st.curlDist < -K.CAUGHT_DIST && dcd < 0.3 && !st.covered) this.caughtT += DT; else this.caughtT = 0;
      }
      const lost = over || st.s > w.length || st.t - this.closedOverT < 8 ? 'closed' : 'foam';
      let endR = null, hard = false;
      if (this.assist >= K.ASSIST_EXIT && this.caughtT >= K.CAUGHT_T) endR = lost;
      else if (this.foamT >= K.FOAM_END_T) endR = lost;
      // ficou para trás: se já estava na espuma, foi a espuma que pegou; senão, a onda foi embora
      else if (st.curlDist < -K.BEHIND_DIST || st.s < -25) { endR = over ? 'closed' : this.foamT > 1 ? 'foam' : 'behind'; hard = true; }
      // a espuma empurra em vez de encerrar: um empurrão e uma janela para voltar à face; só encerra quem fica lá dentro
      st.rescue = this.pushT > 0 ? this.pushT : 0;
      if (this.pushT > 0) {
        this.pushT -= DT;
        if (st.curlDist > -K.PUSH_BACK && st.foam < 0.3) { this.pushT = 0; this.caughtT = 0; this.foamT = 0; }      // voltou
        else if (this.pushT > 0) endR = null;
        else if (!endR && ((st.curlDist < -K.CAUGHT_DIST && !st.covered) || st.foam > 0.5)) endR = lost;             // acabou a janela e continua lá
      } else if (endR && this._rescue()) endR = null;
      if (endR) { if (hard) { this._closeAll(false); this._end(endR); } else this._finish(endR, false); return; }
      if (over && (col.H < 0.3 * w.H0 || tw > w.duration + K.CLOSED_GRACE || (this.lowT > 1.5 && st.s > w.length))) {
        this._finish('closed', true); return;
      }
    }
    if (st.t - this.lag > w.duration + 3 * K.CLOSED_GRACE) { this._closeAll(false); this._end('closed'); }
  }

  /** A onda acabou para quem está em pé. Com assistência, endireita e sai na espuma antes de encerrar. */
  _finish(reason, cleanTube) {
    this._closeAll(cleanTube);
    if (this.assist >= this.K.ASSIST_EXIT && this.exitT <= 0) { this.exitT = this.K.EXIT_T; this.exitReason = reason; this.state.exiting = true; return; }
    this._end(reason);
  }

  /** Próxima seção que fecha à frente (ou o fim da onda, se ela fecha): tempo, distância, e o aviso `warn`. */
  _lookAhead() {
    const st = this.state, w = this.wave, K = this.K, secs = w.spec.sections, n = secs.length;
    // seção de tubo chegando: avisa uma vez por seção (quem não quer o tubo desce a linha; quem quer, encaixa)
    const tw = st.t - this.lag;
    let i = this.tubeIdx;
    while (i < n && (secs[i].kind !== 'tubo' || w.kt[i] <= tw - 0.2 || w.ks[i] <= st.s)) i++;
    this.tubeIdx = i;
    if (i < n && this.warnedTube !== i && w.kt[i] - tw <= K.WARN_T && w.ks[i] - st.s < K.WARN_DIST && (st.phase === 'face' || st.phase === 'drop')) {
      this.warnedTube = i;
      this.emit({ type: 'warn', t: st.t, kind: 'tubo', text: 'Tubo à frente', in: w.kt[i] - tw, dist: w.ks[i] - st.s, len: secs[i].len });
    }
    let j = this.closeIdx;
    // avança até a primeira seção fechada que ainda não terminou de quebrar e que o surfista ainda não passou
    while (j < n && (secs[j].kind !== 'fechada' || w.kt[j + 1] <= tw || w.ks[j + 1] <= st.s)) j++;
    this.closeIdx = j;
    let tC, sC, len;
    if (j < n) { tC = w.kt[j]; sC = w.ks[j]; len = secs[j].len; }
    else if (w.spec.ending === 'fecha') { tC = w.duration; sC = w.length; len = 40; }
    else { st.closeIn = 99; st.closeDist = 999; st.closeLen = 0; return; }
    st.closeIn = tC - tw; st.closeDist = sC - st.s; st.closeLen = len;
    if (st.closeIn <= 0 && st.s < sC + len) this.closedOverT = st.t;      // a seção fechou com o surfista dentro ou atrás dela
    if (this.warned !== j && st.closeIn <= K.WARN_T && st.closeIn > -0.2 && st.closeDist < K.WARN_DIST && st.phase !== 'wipeout') {
      this.warned = j;
      this.emit({ type: 'warn', t: st.t, kind: 'fechando', text: j < n ? 'Seção fechando' : 'A onda vai fechar', in: st.closeIn, dist: st.closeDist, len, last: j >= n });
    }
  }
}

function roof_hit(col, K) { return col.lam > 0.05 && col.lipArc > K.LIP_ROOF_ARC * 0.6; }
