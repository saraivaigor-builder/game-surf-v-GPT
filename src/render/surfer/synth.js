// Estados sintéticos para a bancada do personagem (e para testes sem a simulação): produzem um
// SurferState no mesmo referencial e com as mesmas contas de orientação da física (docs/ARQUITETURA.md §7).
// Não substituem a simulação: são roteiros curtos e determinísticos de cada situação-chave.
const G = 9.81, PI = Math.PI;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ramp = (t, keys) => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return a[1] + (b[1] - a[1]) * smooth(a[0], b[0], t); } return keys[keys.length - 1][1]; };

function baseState(side, stance) {
  return {
    t: 0, phase: 'face', s: 0, u: 0.5, pos: { x: 0, y: 1.2, z: 0 }, vel: { x: 8, y: 0, z: 0 }, speed: 8,
    fwd: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, nrm: { x: 0, y: 1, z: 0 },
    rail: 0, gforce: 1, crouch: 0.3, slide: 0, turnRate: 0, phi: 0, sig: 0, inFoam: false, covered: false, tubeDepth: 0, curlDist: 4,
    airTime: 0, airHeight: 0, spin: 0, flip: 0, grab: false, balance: 1, side, stance, frontside: (side === -1) === (stance === 'regular'),
    stall: 0, kick: 0, impact: 0, roofClear: 99,
  };
}

/**
 * Roteiros. Cada um recebe (c, t): c.psi = direção do bico no plano da face (0 = ao longo da onda,
 * + = subindo), c.speed, c.slope (inclinação da face, rad) e os campos do estado em c.st.
 */
export const SITUATIONS = {
  bind: { label: 'pose de repouso', fn: (c) => { c.st.phase = 'bind'; } },
  trim: { label: 'trim / bombeando', fn: (c, t) => { c.psi = 0.1 + 0.26 * Math.sin(t * 4.2); c.st.crouch = 0.32 + 0.12 * Math.sin(t * 4.2 + 1.2); c.speed = 8.5; } },
  parado: { label: 'base neutra', fn: (c) => { c.psi = 0.05; c.speed = 7; c.slope = 0.35; c.st.crouch = 0.25; } },
  cavada: { label: 'cavada forte', fn: (c, t) => { c.psi = ramp(t, [[0.4, -0.95], [1.5, 1.05]]); c.speed = 10.5; c.st.crouch = ramp(t, [[0.3, 0.35], [0.8, 0.7], [1.6, 0.4]]); } },
  batida: { label: 'batida (snap)', fn: (c, t) => { c.psi = ramp(t, [[0.2, 1.0], [0.9, 1.15], [1.3, -0.75]]); c.speed = 8.5; c.slope = 0.72; c.st.slide = ramp(t, [[0.9, 0], [1.08, 0.9], [1.5, 0.15]]); c.st.crouch = 0.45; } },
  cutback: { label: 'cutback', fn: (c, t) => { c.psi = ramp(t, [[0.3, 0.3], [1.7, -2.5]]); c.speed = 9; c.slope = 0.45; c.st.crouch = 0.5; } },
  rabeta: { label: 'rabeta derrapando', fn: (c, t) => { c.psi = ramp(t, [[0.3, 0.9], [1.0, -0.4], [1.6, -1.6]]); c.speed = 8; c.slope = 0.9; c.st.slide = ramp(t, [[0.4, 0], [0.8, 1], [1.7, 0.6]]); } },
  layback: { label: 'layback', fn: (c, t) => { c.psi = ramp(t, [[0.3, 0.6], [1.2, -1.5]]); c.speed = 8; c.slope = 0.8; c.st.slide = ramp(t, [[0.5, 0], [0.8, 0.95], [1.7, 0.7]]); } },
  tubo: { label: 'tubo', fn: (c, t) => { c.psi = 0.05 + 0.03 * Math.sin(t * 3); c.speed = 9; c.slope = 1.05; c.st.covered = true; c.st.tubeDepth = 0.6; c.st.crouch = 0.85; c.st.roofClear = 0.25; } },
  travada: { label: 'travada (stall)', fn: (c, t) => { c.psi = 0.15; c.speed = 5; c.st.stall = smooth(0.2, 0.6, t); c.st.crouch = 0.3 + 0.4 * c.st.stall; } },
  floater: { label: 'floater', fn: (c, t) => { c.psi = 0.05; c.speed = 8; c.slope = 0.12; c.st.phase = 'floater'; c.st.crouch = 0.4; } },
  aereo: { label: 'aéreo com grab', air: { t0: 0.7, vy: 5.6, spin: 0.5, grab: [0.22, 0.8] } },
  aereo360: { label: 'aéreo 360', air: { t0: 0.7, vy: 6.2, spin: 2 * PI, grab: [0.2, 0.7] } },
  flip: { label: 'backflip', air: { t0: 0.7, vy: 6.6, spin: 0, flip: 1, grab: [0.25, 0.75] } },
  desequilibrio: { label: 'quase caindo', fn: (c, t) => { c.psi = 0.1 + 0.3 * Math.sin(t * 6); c.speed = 7; c.st.balance = 0.28 + 0.12 * Math.sin(t * 5); } },
  queda: { label: 'queda de bico', wipe: { t0: 0.9, cause: 'landing' } },
  'queda-espuma': { label: 'queda na espuma', wipe: { t0: 0.9, cause: 'foam' } },
  'queda-tubo': { label: 'queda no tubo', wipe: { t0: 0.9, cause: 'tube' } },
  remada: { label: 'remada e pop-up', fn: (c, t, ev) => {
    const st = c.st;
    if (t < 1.6) { st.phase = 'paddle'; c.psi = -0.5; c.speed = 2 + 2 * t; c.slope = 0.15 + 0.2 * t; st.crouch = 0.3; }
    else { if (st.phase === 'paddle') ev.push({ type: 'takeoff', t }); st.phase = t < 2.7 ? 'drop' : 'face'; c.psi = ramp(t, [[1.6, -0.9], [2.4, -1.1], [3.4, 0.3]]); c.speed = 6 + 2 * (t - 1.6); c.slope = 0.75; st.crouch = 0.4; }
  } },
  saida: { label: 'saída e comemoração', fn: (c, t, ev) => {
    const st = c.st; c.psi = ramp(t, [[0.3, 0.2], [1.2, 1.5]]); c.speed = ramp(t, [[0.3, 7], [1.6, 1.5]]); c.slope = ramp(t, [[0.3, 0.5], [1.4, 0.05]]); st.kick = smooth(0.4, 1.2, t);
    if (t >= 1.3) { if (st.phase !== 'out') ev.push({ type: 'end', t, reason: 'kickout' }); st.phase = 'out'; st.crouch = 0.1; }
  } },
};

/**
 * @param {string} name @param {{side?: 1|-1, stance?: 'regular'|'goofy'}} [o]
 */
export function makeSituation(name, o = {}) {
  const def = SITUATIONS[name] || SITUATIONS.trim, side = o.side === 1 ? 1 : -1;
  const st = baseState(side, o.stance === 'goofy' ? 'goofy' : 'regular');
  const c = { st, psi: 0.1, speed: 8, slope: 0.62, psiPrev: null, surfY: st.pos.y };
  let t = 0, mode = 'face', tm = 0, v0 = null, f0 = null;
  const orientFace = (dt) => {
    const cs = Math.cos(c.slope), sn = Math.sin(c.slope), n = { x: 0, y: cs, z: sn }, tu = { x: 0, y: sn, z: -cs };
    const om = c.psiPrev === null ? 0 : (c.psi - c.psiPrev) / dt; c.psiPrev = c.psi;
    c.om = c.om === undefined ? om : c.om + (om - c.om) * 0.25;
    st.turnRate = c.om; st.rail = clamp(c.om / 2.6, -1, 1);
    st.gforce = clamp(cs + Math.abs(c.om) * c.speed / G * 0.75, 0.3, 3);
    const cp = Math.cos(c.psi), sp = Math.sin(c.psi), f = st.fwd;
    f.x = cp; f.y = sp * tu.y; f.z = sp * tu.z;
    const lx = n.y * f.z - n.z * f.y, ly = n.z * f.x - n.x * f.z, lz = n.x * f.y - n.y * f.x;
    const roll = st.rail * 0.82, cr = Math.cos(roll), sr = Math.sin(roll);
    st.up.x = n.x * cr + lx * sr; st.up.y = n.y * cr + ly * sr; st.up.z = n.z * cr + lz * sr;
    st.nrm.x = n.x; st.nrm.y = n.y; st.nrm.z = n.z;
    st.speed = c.speed; st.vel.x = f.x * c.speed; st.vel.y = f.y * c.speed; st.vel.z = f.z * c.speed;
    st.pos.x += st.vel.x * dt; st.pos.z += st.vel.z * dt * 0.2; st.pos.y += st.vel.y * dt * 0.2;
    c.surfY = st.pos.y;
  };
  const airFrame = () => {
    let fx = f0.x, fy = 0.25 * clamp(st.vel.y / 6, -1, 1), fz = f0.z, m = Math.hypot(fx, fy, fz) || 1; fx /= m; fy /= m; fz /= m;
    let ux = 0, uy = 0.8, uz = 0.6; const d = ux * fx + uy * fy + uz * fz; ux -= d * fx; uy -= d * fy; uz -= d * fz; m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m;
    const lx = uy * fz - uz * fy, ly = uz * fx - ux * fz, lz = ux * fy - uy * fx, cs = Math.cos(st.spin), sn = Math.sin(st.spin);
    let gx = fx * cs + lx * sn, gy = fy * cs + ly * sn, gz = fz * cs + lz * sn;
    if (st.flip !== 0 && st.flip < 2 * PI) { const cf = Math.cos(st.flip), sf = Math.sin(st.flip), hx = gx * cf + ux * sf, hy = gy * cf + uy * sf, hz = gz * cf + uz * sf; const vx = ux * cf - gx * sf, vy = uy * cf - gy * sf, vz = uz * cf - gz * sf; gx = hx; gy = hy; gz = hz; ux = vx; uy = vy; uz = vz; }
    st.fwd.x = gx; st.fwd.y = gy; st.fwd.z = gz; st.up.x = ux; st.up.y = uy; st.up.z = uz; st.nrm.x = 0; st.nrm.y = 1; st.nrm.z = 0;
  };
  return {
    name, label: def.label, duration: def.duration || 4,
    get mode() { return mode; },
    /** altura da água de referência sob o surfista (bancada) */
    waterY: () => (mode === 'face' ? null : c.surfY),
    step(dt) {
      t += dt; st.t = t; const ev = [];
      if (def.fn) { def.fn(c, t, ev); if (st.phase !== 'bind') orientFace(dt); }
      else if (def.air) {
        const A = def.air;
        if (mode === 'face') {
          c.psi = ramp(t, [[0.1, 0.2], [A.t0, 1.05]]); c.speed = 10; c.slope = 0.85; st.crouch = ramp(t, [[0.2, 0.3], [A.t0 - 0.12, 0.75], [A.t0, 0.2]]); st.phase = 'face'; orientFace(dt);
          if (t >= A.t0) { mode = 'air'; tm = 0; st.phase = 'air'; f0 = { x: 0.92, y: 0, z: -0.38 }; st.vel.x = 6.5; st.vel.y = A.vy; st.vel.z = -1.2; v0 = A.vy; ev.push({ type: 'launch', t }); }
        } else if (mode === 'air') {
          tm += dt; const dur = 2 * v0 / G + 0.12, k = clamp(tm / dur, 0, 1);
          st.vel.y -= G * dt; st.vel.z += 2.2 * dt; st.pos.x += st.vel.x * dt; st.pos.y += st.vel.y * dt; st.pos.z += st.vel.z * dt;
          st.airTime = tm; st.airHeight = Math.max(0, st.pos.y - c.surfY); st.speed = Math.hypot(st.vel.x, st.vel.y, st.vel.z);
          st.spin = (A.spin || 0) * smooth(0.02, 0.92, k); st.flip = A.flip ? 2 * PI * smooth(0.05, 0.9, k) : 0; st.turnRate = (A.spin || 0) / dur;
          st.grab = k > A.grab[0] && k < A.grab[1]; st.crouch = 0.5; st.gforce = 0; st.rail = 0;
          airFrame();
          if (tm >= dur) { mode = 'land'; tm = 0; st.phase = 'face'; st.spin = 0; st.flip = 0; st.grab = false; st.impact = 3.2; c.psi = -0.5; c.psiPrev = null; c.om = 0; c.slope = 0.5; ev.push({ type: 'land', t, quality: 0.85, impact: 3.2 }); }
        } else { tm += dt; c.psi = ramp(tm, [[0, -0.5], [0.9, 0.1]]); c.speed = 9; st.crouch = 0.35; st.impact *= 0.95; orientFace(dt); st.gforce = 1 + 1.4 * Math.exp(-tm * 7); }
      } else if (def.wipe) {
        const W = def.wipe;
        if (mode === 'face') {
          c.psi = W.cause === 'landing' ? -0.9 : 0.2; c.speed = 8; c.slope = W.cause === 'tube' ? 1.0 : 0.7; st.covered = W.cause === 'tube';
          st.balance = clamp(1 - smooth(0.25, W.t0, t) * 1.02, 0, 1); orientFace(dt);
          if (t >= W.t0) { mode = 'wipe'; tm = 0; st.phase = 'wipeout'; st.balance = 0; st.covered = false; st.vel.y = W.cause === 'landing' ? 1.5 : 2.6; st.vel.x *= 0.7; st.vel.z = 1.5; ev.push({ type: 'wipeout', t, cause: W.cause }); }
        } else {
          tm += dt; const h = c.surfY - 0.9;
          if (st.pos.y > h + 0.05 && st.vel.y !== 0) { st.vel.y -= G * dt; st.pos.x += st.vel.x * dt; st.pos.y += st.vel.y * dt; st.pos.z += st.vel.z * dt; }
          else { const f = Math.exp(-3.2 * dt); st.vel.x *= f; st.vel.z = st.vel.z * f + 0.6 * dt; st.vel.y = 0; st.pos.x += st.vel.x * dt; st.pos.z += st.vel.z * dt; st.pos.y = h - 0.15; c.inWater = true; }
          st.speed = Math.hypot(st.vel.x, st.vel.y, st.vel.z); st.crouch = 1; st.rail *= 0.9;
        }
      }
      return { state: st, events: ev };
    },
    /** plano de referência da superfície (canônico): ponto e normal */
    surface() { return mode === 'face' || mode === 'land' ? { y: st.pos.y, n: st.nrm, flat: false } : { y: c.inWater ? st.pos.y + 0.15 : c.surfY - (def.wipe ? 0.9 : 0.4), n: { x: 0, y: 1, z: 0 }, flat: true }; },
  };
}
