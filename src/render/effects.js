// MARÉ ALTA — emissores: transformam o estado da onda e do surfista em partículas.
// Onda (amostragem estocástica de colunas perto do curl, a cada quadro):
//   crista penteando → pluma soprada para trás;  lábio lançado → gotas caindo da ponta;
//   impacto do lábio → explosão;  fundo do tubo → bola de espuma;  pilha de espuma → névoa.
// Surfista: leque de spray nas curvas (proporcional à força lateral e ao evento `turn`), respingo no pouso.
// Tudo em coordenadas da simulação, espelhado em X por `side` na hora de nascer.
import { DEG, clamp, smooth } from '../core/math.js';
import { fadeColumn } from './waveMesh.js';

const _o = {}, _f = {};

export class Effects {
  /** @param {import('./particles.js').Particles} particles */
  constructor(particles) {
    this.p = particles;
    this.wave = null; this.side = 1;
    this.acc = 0;
    this.pvx = 0; this.pvy = 0; this.pvz = 0; this.hasPrev = false;
    this.sprayAcc = 0;
    this.offshore = 2.5;            // vento terral (m/s), soma à velocidade da onda para o vento aparente
    this.lateral = 0;               // vento ao longo da praia (m/s)
    this.plume = 1;                 // 0..1 quanto a crista solta pluma (terral 1, maral 0)
    /** Presença da onda em s (0..1), dada pela malha (WaveMesh.fadeAt); null = onda inteira. */
    this.fadeAt = null;
  }

  setWave(wave, side) { this.wave = wave; this.side = side; this.hasPrev = false; this.acc = 0; }

  /** Emissores da onda. @param {number} t tempo da onda  @param {number} dt  @param {number} sFocus */
  updateWave(t, dt, sFocus) {
    const wave = this.wave, P = this.p;
    if (!wave || dt <= 0) return;
    const side = this.side, H0 = wave.H0, curl = wave.curlS(t), fade = this.fadeAt;
    const lo = Math.max(Math.min(curl - 38, sFocus - 30), -60), hi = Math.max(curl, sFocus) + 26;
    // amostras por segundo proporcionais ao trecho ativo e à qualidade
    this.acc += dt * (hi - lo) * 9 * P.scale;
    let n = Math.floor(this.acc); this.acc -= n;
    if (n > 400) n = 400;
    const hs = Math.sqrt(H0 / 1.5);
    for (let i = 0; i < n; i++) {
      const s = lo + (hi - lo) * P.rnd();
      const o = wave.column(s, t, _o);
      if (fade) { const k = fade(s); if (k < 1) fadeColumn(o, k); }       // fim da onda na borda do corredor: como na malha
      if (o.H < 0.25 * H0) continue;
      const x = side * s, r = P.rnd(), r2 = P.rnd(), r3 = P.rnd();
      const yTop = -o.dip + o.B * (1 - Math.cos(o.thF)), zTop = o.zc - o.A * Math.sin(o.thF);
      if (o.d <= 0) {
        // crista penteando: névoa fina arrancada pelo terral
        if (r < o.feather * 0.5 * this.plume) {
          P.spawn(t, x, yTop + 0.03, zTop, side * (r2 - 0.5), 0.9 + 1.6 * r3, -0.6 - 1.6 * r2,
            0.7 + 0.7 * r3, 0.12, (0.7 + 0.9 * r2) * hs, 2.2, 0.18, 1, 0.34 * o.feather, 0);
          if (r3 < 0.4) P.spawn(t, x, yTop + 0.02, zTop, side * (r2 - 0.5) * 2, 1.2 + 2 * r, -1 - 2 * r2,
            0.5 + 0.4 * r, 0.05, 0.03, 0.9, 1, 0, 0.8, 0.02);
        }
        continue;
      }
      const phi = o.phi, hl = o.hl, tl = smooth(0, 25 * DEG, o.lipArc);
      if (phi < 1 && tl > 0.2) {
        // lábio no ar: gotas e véu caindo da ponta
        if (r < 0.55 * tl) {
          const vz = 1.4 + 2.4 * hl + r2, vy = 0.6 - 3.2 * o.lam + r3;
          P.spawn(t, x, o.yTip, o.zTip, side * (r2 - 0.4) * 1.5, vy, vz, 0.35 + 0.35 * r3, 0.06, 0.035, 0.6, 1, 0, 0.85, 0.035);
          if (r2 < 0.3) P.spawn(t, x, o.yTip, o.zTip - 0.05, side * (r3 - 0.5), vy * 0.5 + 0.5, vz * 0.5,
            0.5 + 0.4 * r, 0.15, 0.6 * hs, 2.5, 0.25, 1, 0.26, 0);
        }
        // crista do lábio: pluma para trás
        if (r3 < 0.16 * (1 - o.lam) * this.plume) P.spawn(t, x, yTop + 0.25 * o.Hc * tl, zTop - 0.1, side * (r - 0.5), 1 + 1.5 * r2, -1 - r,
          0.7 + 0.6 * r, 0.15, (0.8 + r2) * hs, 2.2, 0.15, 1, 0.3, 0);
      }
      if (phi > 0.86 && phi < 1.55 && hl > 0.25) {
        // impacto do lábio: explosão para cima e para a frente
        const w = 1 - Math.abs(phi - 1.12) / 0.45;
        if (r < 0.85 * w) {
          const zi = o.zc + (0.25 + 0.6 * r2) * o.A * 0.5, up = (3 + 4.2 * r3) * hs * (0.6 + 0.4 * hl);
          P.spawn(t, x, 0.15 + 0.3 * r2, zi, side * (2.2 * r - 0.5), up, 1.2 + 2.6 * r2,
            0.55 + 0.5 * r3, 0.4 * hs, (1.3 + 1.2 * r) * hs, 1.5, 0.75, 2, 0.95, 0);
          P.spawn(t, x, 0.3, zi, side * (3 * r - 1), up * 1.25, 0.8 + 3 * r3,
            0.6 + 0.6 * r2, 0.07, 0.04, 0.5, 1, 0, 0.9, 0.03);
          if (r2 < 0.5) P.spawn(t, x, 0.5 + r3, zi, side * (r - 0.3), up * 0.55, 0.6 + r2,
            1.1 + 0.9 * r, 0.6 * hs, (2.2 + 1.6 * r3) * hs, 1.6, 0.08, 1, 0.34, 0);
        }
      }
      if (phi > 0.92 && phi < 1.4 && hl > 0.4) {
        // bola de espuma: massa branca que corre por dentro do tubo atrás do surfista
        const th = (0.2 + 1.5 * r) * Math.PI * 0.5, k = 0.35 + 0.6 * r3;
        const z = o.zc - 0.8 * o.A * Math.sin(th) * k, y = -o.dip + o.B * (1 - Math.cos(th)) * k + 0.1;
        const vs = side * wave.peelSpeed(s) * (0.5 + 0.35 * r3);
        P.spawn(t, x, y, z, vs, 0.5 * (r - 0.3), 0.6 * (r2 - 0.5), 0.3 + 0.3 * r, 0.3 * hs, (0.6 + 0.45 * r3) * hs, 2.4, 0.1, 2, 0.8, 0);
        if (r2 < 0.5) P.spawn(t, x, y * 0.7, z + 0.2, vs * 1.1, 0.3 * r, 0.4 * (r3 - 0.5), 0.3 + 0.25 * r2, 0.25 * hs, (0.5 + 0.4 * r) * hs, 2.4, 0.1, 2, 0.75, 0);
        if (r3 < 0.3) P.spawn(t, x, y + 0.2, z, vs * 1.3, 0.4, 0.3 * (r - 0.5), 0.5 + 0.3 * r, 0.5 * hs, (1.0 + 0.7 * r2) * hs, 2, 0.05, 1, 0.22, 0);
      }
      if (phi > 0.15 && hl < 0.6 && o.kc < 0.92) {
        // onda cheia: a espuma desce rolando pela face
        if (r < 0.3 * (1 - hl)) {
          const fl = clamp(o.foamLine + 0.08, 0.05, 1);
          wave.front(o, fl, _f);
          P.spawn(t, x, _f.y + 0.1, _f.z + 0.05, side * (r2 - 0.5), 0.5 + 1.2 * r3, 0.8 + 1.5 * r2,
            0.4 + 0.4 * r3, 0.3 * hs, (0.8 + 0.6 * r2) * hs, 2.5, 0.6, 2, 0.8, 0);
        }
      }
      if (o.kc > 0.5) {
        // pilha de espuma viva: borbulha na frente e solta névoa por cima (enfraquece com a idade)
        const age = Math.max(0, o.d - o.tau), live = Math.exp(-age / 6) * o.kc;
        if (r < 0.5 * live + 0.05) {
          const u = 0.25 + 0.75 * r2;
          wave.front(o, u, _f);
          P.spawn(t, x, _f.y + 0.05, _f.z + 0.1, side * (r3 - 0.5) * 1.5, (0.8 + 2.2 * r) * hs * (0.4 + 0.6 * live), 0.5 + 1.5 * r3,
            0.45 + 0.5 * r2, 0.35 * hs, (0.9 + 0.9 * r) * hs, 2.2, 0.5, 2, 0.85, 0);
        }
        if (r3 < 0.14 * live) P.spawn(t, x, yTop + 0.2, zTop + 0.3, side * (r - 0.5), 0.8 + 1.4 * r2, -0.5 * r,
          1.4 + 1.2 * r, 0.7 * hs, (2.4 + 1.8 * r2) * hs, 1.4, 0.05, 1, 0.3 * live, 0);
      }
    }
  }

  /** Spray contínuo do surfista, medido pela aceleração lateral real (independe de convenção de sinal). */
  updateSurfer(st, t, dt) {
    if (!st || dt <= 0) { this.hasPrev = false; return; }
    const P = this.p, side = this.side;
    const vx = st.vel.x, vy = st.vel.y, vz = st.vel.z;
    if (this.hasPrev && (st.phase === 'face' || st.phase === 'drop' || st.phase === 'floater')) {
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-6;
      let ax = (vx - this.pvx) / dt, ay = (vy - this.pvy) / dt, az = (vz - this.pvz) / dt;
      const al = (ax * vx + ay * vy + az * vz) / (sp * sp);
      ax -= al * vx; ay -= al * vy; az -= al * vz;                 // só a parte lateral (centrípeta)
      const lat = Math.sqrt(ax * ax + ay * ay + az * az);
      // leque: aceleração lateral (curva de fato) OU borda cravada com carga (state.rail × state.gforce), sempre × velocidade
      const fast = smooth(3, 8, sp);
      const carve = Math.abs(st.rail || 0) * clamp(((st.gforce || 1) - 0.7) / 1.5, 0, 1) * fast;
      const power = lat > 0.5 ? Math.max(clamp((lat - 5) / 22, 0, 1) * fast, carve) : 0;
      // respingo de contato na rabeta: pouco, contínuo, cresce com a velocidade
      this.wakeAcc = (this.wakeAcc || 0) + dt * (3 + 2.2 * sp) * smooth(2, 6, sp) * P.scale;
      const nw = Math.floor(this.wakeAcc);
      if (nw > 0) { this.wakeAcc -= nw; this._fan(st, t, Math.min(nw, 6), 0.07, -st.fwd.x, 0.1, -st.fwd.z); }
      if (power > 0.01) {
        this.sprayAcc += dt * power * (0.55 + 0.07 * sp) * 520 * P.scale;
        let n = Math.floor(this.sprayAcc); this.sprayAcc -= n;
        if (n > 60) n = 60;
        this._fan(st, t, n, power, -ax / lat, -ay / lat, -az / lat);
      }
    }
    this.pvx = vx; this.pvy = vy; this.pvz = vz; this.hasPrev = true;
    void side;
  }

  // Leque: sai da rabeta, para fora da curva (ox,oy,oz) e para cima da prancha.
  _fan(st, t, n, power, ox, oy, oz) {
    const P = this.p, side = this.side, f = st.fwd, u = st.up;
    const sp = st.speed || Math.sqrt(st.vel.x * st.vel.x + st.vel.y * st.vel.y + st.vel.z * st.vel.z);
    const bx = st.pos.x - f.x * 0.75, by = st.pos.y - f.y * 0.75 + 0.05, bz = st.pos.z - f.z * 0.75;
    for (let i = 0; i < n; i++) {
      const r = P.rnd(), r2 = P.rnd(), r3 = P.rnd();
      const out = (0.35 + 0.65 * r) * (2.5 + 0.55 * sp) * (0.5 + 0.7 * power), up = (0.5 + 0.9 * r2) * (2 + 0.45 * sp) * (0.45 + 0.75 * power);
      const back = (r3 - 0.25) * 0.35 * sp;
      const vx = ox * out + u.x * up - f.x * back + st.vel.x * 0.25, vy = oy * out + u.y * up - f.y * back + st.vel.y * 0.25 + 0.6,
        vz = oz * out + u.z * up - f.z * back + st.vel.z * 0.25;
      const px = bx + f.x * (r - 0.5) * 0.6, py = by + f.y * (r - 0.5) * 0.6, pz = bz + f.z * (r - 0.5) * 0.6;
      if (i % 4 === 0) {
        // véu: névoa fina que viaja com as gotas e se abre em lençol (várias pequenas, não uma bola)
        const k = 0.55 + 0.45 * r2;
        P.spawn(t, side * px, py + 0.08, pz, side * vx * k, vy * k, vz * k,
          0.45 + 0.45 * r3, 0.10, 0.35 + 0.5 * power + r * 0.3, 1.9, 0.45, 1, 0.10 + 0.10 * power, 0);
      } else {
        P.spawn(t, side * px, py, pz, side * vx, vy, vz, 0.5 + 0.5 * r3, 0.05 + 0.07 * r, 0.03, 0.5, 1, 0, 0.9, 0.055);
      }
    }
  }

  /** Eventos da simulação que geram partículas. */
  onEvent(ev, st, t) {
    const P = this.p, side = this.side;
    if (ev.type === 'turn') {
      // rajada extra no ápice da curva; direção = para fora da curva (aceleração lateral medida) ou ev.dir se for vetor
      const power = clamp(ev.power ?? 0.5, 0, 1.5);
      let ox = 0, oy = 0.3, oz = -1;
      if (ev.dir && typeof ev.dir === 'object') { ox = ev.dir.x; oy = ev.dir.y; oz = ev.dir.z; }
      else if (st && this.hasPrev) {
        // sem vetor: joga para o lado de fora (oposto à normal da face projetada) — spray sobe por cima do lábio
        ox = -st.fwd.x * 0.3; oy = 0.2; oz = -0.9;
      }
      const m = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1;
      const src = st && ev.pos ? { ...st, pos: ev.pos } : st;
      if (src) this._fan(src, t, Math.round((30 + 90 * power) * P.scale), Math.min(1, power), ox / m, oy / m, oz / m);
    } else if (ev.type === 'lip' || ev.type === 'launch') {
      // batida no lábio / decolagem: leque grande jogado para cima e para trás da onda
      if (!st) return;
      const power = ev.type === 'lip' ? 0.55 + 0.45 * clamp(ev.quality ?? 0.5, 0, 1) : 0.5;
      this._fan(st, t, Math.round((40 + 110 * power) * P.scale), power, -st.fwd.x * 0.25, 0.45, -0.85);
    } else if (ev.type === 'land' || ev.type === 'wipeout' || ev.type === 'takeoff') {
      if (!st) return;
      const big = ev.type === 'wipeout' ? 1.4 : ev.type === 'takeoff' ? 0.5 : 0.7 + 0.5 * (1 - (ev.quality ?? 0.5));
      const n = Math.round(46 * big * P.scale), x = side * st.pos.x, y = st.pos.y, z = st.pos.z;
      for (let i = 0; i < n; i++) {
        const a = P.rnd() * 6.283, r = P.rnd(), r2 = P.rnd();
        const sp = (1.5 + 3.5 * r) * big, c = Math.cos(a), s = Math.sin(a);
        if (i % 3 === 0) P.spawn(t, x + c * 0.3, y + 0.1, z + s * 0.3, c * sp * 0.5, 1 + 2 * r2 * big, s * sp * 0.5, 0.6 + 0.5 * r, 0.4, 1.2 + 1.2 * big * r2, 2.2, 0.3, i % 2 ? 1 : 2, 0.6, 0);
        else P.spawn(t, x + c * 0.3, y + 0.05, z + s * 0.3, c * sp + side * st.vel.x * 0.3, 2 + 4 * r2 * big, s * sp + st.vel.z * 0.3, 0.5 + 0.5 * r, 0.07, 0.03, 0.5, 1, 0, 0.9, 0.03);
      }
    } else if (ev.type === 'tubeOut' && st && ev.clean !== false) {
      // "cuspe" do tubo: névoa soprada pela boca do canudo
      const x = side * st.pos.x, n = Math.round(26 * P.scale);
      for (let i = 0; i < n; i++) {
        const r = P.rnd(), r2 = P.rnd();
        P.spawn(t, x - side * (1 + 2 * r), st.pos.y + 0.4 + r2, st.pos.z + (r - 0.5), side * (6 + 6 * r2), 0.5 + r, 0.5 * (r - 0.5), 0.8 + 0.6 * r, 0.6, 2.2 + r2, 1.6, 0.05, 1, 0.4, 0);
      }
    }
  }
}
