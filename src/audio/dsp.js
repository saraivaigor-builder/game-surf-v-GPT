// DSP em JavaScript puro: tudo aqui devolve Float32Array e roda fora do grafo de áudio.
// É com isto que o jogo "grava" seus próprios instrumentos e ruídos na hora, sem arquivos.
import { RNG } from '../core/rng.js';

export const TAU = Math.PI * 2;

/** Gerador determinístico → função () => [0,1). */
export function rngFn(seed) { const r = new RNG(seed); return () => r.next(); }

export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dbGain = (db) => Math.pow(10, db / 20);

// ---------------------------------------------------------------- ruídos
export function white(n, rnd, amp = 1) {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = (rnd() * 2 - 1) * amp;
  return x;
}

/** Ruído rosa (Paul Kellet). */
export function pink(n, rnd) {
  const x = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = rnd() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
    x[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return x;
}

/** Ruído marrom (integrador com vazamento), sem DC. */
export function brown(n, rnd, sr = 44100) {
  const x = new Float32Array(n);
  const leak = Math.exp(-TAU * 12 / sr);      // corta abaixo de ~12 Hz
  let y = 0;
  for (let i = 0; i < n; i++) { y = leak * y + (rnd() * 2 - 1) * 0.04; x[i] = y; }
  return x;
}

export function rms(x, a = 0, b = x.length) {
  let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
}
export function peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v; } return p; }
export function scale(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
export function normPeak(x, target = 0.9) { const p = peak(x); if (p > 1e-9) scale(x, target / p); return x; }
export function normRms(x, target = 0.2) { const r = rms(x); if (r > 1e-9) scale(x, target / r); return x; }
export function removeDC(x) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= x.length || 1; for (let i = 0; i < x.length; i++) x[i] -= m; return x; }

/** Soma src em dst a partir de offset (amostras). */
export function mixInto(dst, src, gain = 1, offset = 0) {
  const n = Math.min(src.length, dst.length - offset);
  for (let i = Math.max(0, -offset); i < n; i++) dst[offset + i] += src[i] * gain;
  return dst;
}

/** Fades lineares nas pontas (evita estalo ao tocar o buffer). */
export function fadeEdges(x, nIn, nOut) {
  const n = x.length; nIn = Math.min(nIn | 0, n); nOut = Math.min(nOut | 0, n);
  for (let i = 0; i < nIn; i++) x[i] *= i / nIn;
  for (let i = 0; i < nOut; i++) x[n - 1 - i] *= i / nOut;
  return x;
}

/** Torna um trecho repetível sem emenda: funde a cauda no começo (potência constante). */
export function makeLoopable(x, fadeN) {
  const n = x.length - fadeN;
  const out = new Float32Array(n);
  out.set(x.subarray(0, n));
  for (let i = 0; i < fadeN; i++) {
    const t = i / fadeN, a = Math.sin(t * Math.PI / 2), b = Math.cos(t * Math.PI / 2);
    out[i] = x[i] * a + x[n + i] * b;
  }
  return out;
}

export function softClip(x, drive = 1) {
  const k = 1 / Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) * k;
  return x;
}

// ---------------------------------------------------------------- filtros
/** Coeficientes RBJ normalizados [b0,b1,b2,a1,a2]. */
export function biquadCoefs(type, f, q, sr, gainDb = 0) {
  f = Math.min(Math.max(f, 10), sr * 0.49);
  const w = TAU * f / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * Math.max(q, 0.05));
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lowpass': b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'highpass': b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'bandpass': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'notch': b0 = 1; b1 = -2 * cs; b2 = 1; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'peaking': {
      const A = Math.pow(10, gainDb / 40);
      b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; break;
    }
    case 'highshelf': {
      const A = Math.pow(10, gainDb / 40), s2 = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) + (A - 1) * cs + s2); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s2);
      a0 = (A + 1) - (A - 1) * cs + s2; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s2; break;
    }
    case 'lowshelf': {
      const A = Math.pow(10, gainDb / 40), s2 = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) - (A - 1) * cs + s2); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s2);
      a0 = (A + 1) + (A - 1) * cs + s2; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s2; break;
    }
    default: throw new Error('filtro desconhecido: ' + type);
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/**
 * Biquad no lugar. `f` pode ser número ou função (p ∈ [0,1] → Hz) para varreduras;
 * nesse caso os coeficientes são recalculados a cada 16 amostras.
 */
export function biquad(x, type, f, q, sr, gainDb = 0) {
  const sweep = typeof f === 'function';
  let c = biquadCoefs(type, sweep ? f(0) : f, q, sr, gainDb);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const n = x.length;
  for (let i = 0; i < n; i++) {
    if (sweep && (i & 15) === 0) c = biquadCoefs(type, f(i / n), q, sr, gainDb);
    const xi = x[i];
    const y = c[0] * xi + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
    x2 = x1; x1 = xi; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}

export function onePoleLP(x, f, sr) {
  const a = 1 - Math.exp(-TAU * f / sr); let y = 0;
  for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; }
  return x;
}
export function onePoleHP(x, f, sr) {
  const a = 1 - Math.exp(-TAU * f / sr); let y = 0;
  for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] -= y; }
  return x;
}

// ---------------------------------------------------------------- envelopes
/** Multiplica por envelope ataque linear + decaimento exponencial (tau em s). */
export function envAD(x, sr, attack, tau, start = 0) {
  const na = Math.max(1, Math.round(attack * sr));
  for (let i = start; i < x.length; i++) {
    const k = i - start;
    x[i] *= k < na ? k / na : Math.exp(-(k - na) / (tau * sr));
  }
  return x;
}

/** Envelope ADSR sustentado com duração `dur` e soltura `rel` (s). Devolve o ganho na amostra i. */
export function adsrAt(t, dur, a, d, s, rel) {
  if (t < 0) return 0;
  let g;
  if (t < a) g = t / a;
  else if (t < a + d) g = 1 + (s - 1) * ((t - a) / d);
  else g = s;
  if (t > dur) g *= Math.max(0, 1 - (t - dur) / rel);
  return g;
}

// ---------------------------------------------------------------- corda pinçada (Karplus-Strong estendido)
/**
 * Corda pinçada. Linha de atraso + passa-baixa de dois pontos + passa-tudo de afinação fracionária.
 * @param {number} sr
 * @param {number} freq Hz
 * @param {number} dur segundos de buffer
 * @param {object} o  bright 0..1 (brilho da palhetada), t60 (s até −60 dB), damp 0..0.5 (perda de agudos por volta),
 *                    pick 0..0.5 (posição da palheta), seed, mute (0..1 abafamento com a mão)
 */
export function pluck(sr, freq, dur, o = {}) {
  const n = Math.max(8, Math.floor(sr * dur));
  const out = new Float32Array(n);
  const rnd = rngFn(o.seed || 7);
  const s = o.damp == null ? 0.5 : o.damp;
  const P = sr / freq;
  let N = Math.floor(P - s - 0.1);
  if (N < 2) N = 2;
  const eta = Math.max(0.05, P - s - N);
  const C = (1 - eta) / (1 + eta);
  const t60 = o.t60 || 2;
  const g = Math.pow(10, -3 / (freq * t60));
  const line = new Float32Array(N);
  // excitação: ruído com brilho controlado e pente da posição da palheta
  const bright = o.bright == null ? 0.6 : o.bright;
  const a = 0.05 + 0.95 * bright * bright;
  let lp = 0, mean = 0;
  for (let i = 0; i < N; i++) { lp += a * ((rnd() * 2 - 1) - lp); line[i] = lp; mean += lp; }
  mean /= N;
  const pk = Math.max(1, Math.round((o.pick == null ? 0.18 : o.pick) * N));
  const exc = new Float32Array(N);
  for (let i = 0; i < N; i++) exc[i] = (line[i] - mean) - (line[(i + N - pk) % N] - mean);
  line.set(exc);
  let idx = 0, prev = 0, apX = 0, apY = 0;
  const mute = o.mute || 0;
  const gm = g * (1 - 0.02 * mute);
  const sm = Math.min(0.5, s + 0.0 * mute);
  for (let i = 0; i < n; i++) {
    const d0 = line[idx];
    const f = (1 - sm) * d0 + sm * prev; prev = d0;
    const ap = C * f + apX - C * apY; apX = f; apY = ap;
    const y = ap * gm;
    line[idx] = y;
    if (++idx >= N) idx = 0;
    out[i] = d0;
  }
  return out;
}

/** Corda com glissando (comprimento variável, leitura interpolada). semis(p) dá o desvio em semitons ao longo do tempo. */
export function pluckGlide(sr, freq, dur, semis, o = {}) {
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  const rnd = rngFn(o.seed || 11);
  const maxN = Math.ceil(sr / (freq * Math.pow(2, -14 / 12))) + 4;
  const line = new Float32Array(maxN);
  const N0 = Math.floor(sr / freq);
  const a = 0.05 + 0.95 * (o.bright == null ? 0.7 : o.bright) ** 2;
  let lp = 0;
  for (let i = 0; i < N0; i++) { lp += a * ((rnd() * 2 - 1) - lp); line[i] = lp; }
  let w = N0, prev = 0, P = sr / freq - 0.5, g = 1;
  const t60 = o.t60 || 2;
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) {
      const f = freq * Math.pow(2, semis(i / n) / 12);
      P = sr / f - 0.5; g = Math.pow(10, -3 / (f * t60));
    }
    let r = w - P; if (r < 0) r += maxN;
    const i0 = Math.floor(r), fr = r - i0;
    const d0 = line[i0 % maxN] * (1 - fr) + line[(i0 + 1) % maxN] * fr;
    const y = (0.5 * d0 + 0.5 * prev) * g; prev = d0;
    line[w] = y; if (++w >= maxN) w = 0;
    out[i] = d0;
  }
  return out;
}

// ---------------------------------------------------------------- voz subtrativa (dente de serra/pulso com polyBLEP + filtro SVF)
function polyBlep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

/**
 * Sintetizador subtrativo simples.
 * o.wave 'saw'|'pulse'|'tri'; o.voices [{cents,gain}]; o.cut0/cut1 (Hz) com constante cutT (s); o.res 0..1;
 * o.a,d,s,r envelope; o.vib {hz, cents, delay}; o.pw largura do pulso; o.noise ganho de ruído; o.seed
 */
export function synthVoice(sr, freq, dur, o = {}) {
  const rel = o.r == null ? 0.05 : o.r;
  const n = Math.floor(sr * (dur + rel));
  const out = new Float32Array(n);
  const voices = o.voices || [{ cents: 0, gain: 1 }];
  const nv = voices.length;
  const rnd = rngFn(o.seed || 3);
  const ph = new Float64Array(nv), dts = new Float64Array(nv), tris = new Float64Array(nv);
  const ratio = voices.map((v) => Math.pow(2, v.cents / 1200));
  for (let v = 0; v < nv; v++) ph[v] = rnd();
  const wave = o.wave || 'saw', pw = o.pw == null ? 0.5 : o.pw;
  const vib = o.vib;
  const cut0 = o.cut0 || 4000, cut1 = o.cut1 == null ? cut0 : o.cut1, cutT = o.cutT || 0.1;
  const res = o.res == null ? 0.2 : o.res;
  const kq = 2 - 1.9 * res;                       // amortecimento do SVF
  let low = 0, band = 0, fc = 0;
  const a = o.a == null ? 0.005 : o.a, d = o.d == null ? 0.1 : o.d, s = o.s == null ? 0.8 : o.s;
  const nz = o.noise || 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 15) === 0) {                         // taxa de controle: vibrato, afinação e corte do filtro
      let fm = 1;
      if (vib && t > (vib.delay || 0)) {
        const vd = Math.min(1, (t - (vib.delay || 0)) / 0.15);
        fm = Math.pow(2, (vib.cents * vd * Math.sin(TAU * vib.hz * t)) / 1200);
      }
      for (let v = 0; v < nv; v++) dts[v] = freq * fm * ratio[v] / sr;
      const cut = cut1 + (cut0 - cut1) * Math.exp(-t / cutT);
      fc = Math.sin(Math.PI * Math.min(cut, sr * 0.22) / sr);     // já dividido por 2 (duas iterações)
    }
    let x = 0;
    for (let v = 0; v < nv; v++) {
      const dt = dts[v];
      let p = ph[v] + dt; if (p >= 1) p -= 1; ph[v] = p;
      let y;
      if (wave === 'saw') y = 2 * p - 1 - polyBlep(p, dt);
      else {
        y = p < pw ? 1 : -1;
        y += polyBlep(p, dt);
        let p2 = p + 1 - pw; if (p2 >= 1) p2 -= 1;
        y -= polyBlep(p2, dt);
        if (wave === 'tri') { tris[v] = 0.999 * tris[v] + y * dt * 4; y = tris[v]; }
      }
      x += y * voices[v].gain;
    }
    if (nz) x += (rnd() * 2 - 1) * nz;
    // SVF Chamberlin, duas iterações por amostra para estabilidade
    low += fc * band; band += fc * (x - low - kq * band);
    low += fc * band; band += fc * (x - low - kq * band);
    out[i] = low * adsrAt(t, dur, a, d, s, rel);
  }
  return out;
}

// ---------------------------------------------------------------- parciais senoidais (sinos, peles, metais batidos)
/**
 * Soma de parciais senoidais com decaimento próprio.
 * parts: [{r (razão da fundamental), a (amplitude), tau (s), drop (queda de afinação relativa inicial)}]
 */
export function partials(sr, freq, dur, parts, o = {}) {
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  const att = Math.max(1, Math.round((o.attack || 0.001) * sr));
  for (const p of parts) {
    const f = freq * p.r;
    if (f > sr * 0.45) continue;
    const dec = Math.exp(-1 / (p.tau * sr));
    let amp = p.a;
    if (p.drop) {                                  // com queda de afinação: acumula fase
      let phase = p.ph || 0, dr = p.drop;
      const ddec = Math.exp(-1 / ((p.dropT || 0.03) * sr)), w = TAU * f / sr;
      for (let i = 0; i < n; i++) { phase += w * (1 + dr); dr *= ddec; out[i] += Math.sin(phase) * amp; amp *= dec; }
    } else {                                       // senoide por recorrência (sem Math.sin por amostra)
      const w = TAU * f / sr, k = 2 * Math.cos(w);
      let y1 = Math.sin((p.ph || 0)), y2 = Math.sin((p.ph || 0) - w);
      for (let i = 0; i < n; i++) { const y = k * y1 - y2; y2 = y1; y1 = y; out[i] += y * amp; amp *= dec; }
    }
  }
  for (let i = 0; i < att && i < n; i++) out[i] *= i / att;
  return out;
}

/** Ruído metálico (seis ondas quadradas inarmônicas, à moda das caixas de ritmo). */
export function metalNoise(sr, n, base = 1, seed = 5) {
  const freqs = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
  const out = new Float32Array(n);
  const rnd = rngFn(seed);
  for (let k = 0; k < freqs.length; k++) {
    const dt = freqs[k] * base * 10 / sr; let p = rnd();
    for (let i = 0; i < n; i++) { p += dt; if (p >= 1) p -= 1; out[i] += p < 0.5 ? 1 : -1; }
  }
  return scale(out, 1 / freqs.length);
}

// ---------------------------------------------------------------- respostas ao impulso
/**
 * Reverberação de mola simulada: trens de ecos dispersivos (cada volta chega como um "chirp" em que os
 * graves vêm antes dos agudos, cada vez mais espalhado) mais uma cauda difusa. É o "drip" da surf music.
 */
export function irSpring(sr, o = {}) {
  const dur = o.dur || 1.7;
  const n = Math.floor(sr * dur);
  const chans = [];
  for (let ch = 0; ch < 2; ch++) {
    const h = new Float32Array(n);
    const rnd = rngFn((o.seed || 41) + ch * 977);
    const springs = [0.0371, 0.0473, 0.0557].map((t) => t * (1 + (ch ? 0.035 : -0.02)));
    const fC = o.fc || 4300, f0 = 160;
    springs.forEach((Td, si) => {
      let amp = 0.9, sign = 1;
      for (let k = 1; k < 30; k++) {
        const t0 = k * Td * (1 + (rnd() - 0.5) * 0.01);
        const D = Math.min(0.006 + 0.0052 * k, 0.085);
        const i0 = Math.floor(t0 * sr), nd = Math.floor(D * sr);
        if (i0 + nd >= n) break;
        let ph = rnd() * TAU;
        const norm = amp * sign / Math.sqrt(nd);
        for (let i = 0; i < nd; i++) {
          const p = i / nd;
          const f = f0 + (fC - f0) * Math.pow(p, 1.7);
          ph += TAU * f / sr;
          h[i0 + i] += Math.sin(ph) * norm * Math.sin(Math.PI * p) * (1 - 0.45 * p);
        }
        amp *= 0.83 - si * 0.015; sign = -sign;
      }
    });
    // cauda difusa
    const tail = white(n, rnd, 1);
    const tau = (o.tail || 0.42) * sr, pre = Math.floor(0.03 * sr);
    for (let i = 0; i < n; i++) tail[i] *= i < pre ? 0 : Math.exp(-(i - pre) / tau) * 0.012;
    biquad(tail, 'lowpass', 3200, 0.7, sr);
    mixInto(h, tail, 1);
    biquad(h, 'lowpass', 4800, 0.7, sr); biquad(h, 'highpass', 170, 0.7, sr);
    fadeEdges(h, 0, Math.floor(0.05 * sr));
    chans.push(h);
  }
  return chans;
}

/** Sala/placa curta: ruído com decaimento, agudos morrendo antes, primeiras reflexões esparsas. */
export function irRoom(sr, o = {}) {
  const dur = o.dur || 1.2, tau = o.tau || 0.28, pre = o.pre || 0.012, bright = o.bright || 5500;
  const n = Math.floor(sr * dur);
  const chans = [];
  for (let ch = 0; ch < 2; ch++) {
    const rnd = rngFn((o.seed || 91) + ch * 331);
    const h = white(n, rnd, 1);
    const i0 = Math.floor(pre * sr);
    for (let i = 0; i < n; i++) h[i] *= i < i0 ? 0 : Math.exp(-(i - i0) / (tau * sr));
    biquad(h, 'lowpass', (p) => bright * (1 - 0.75 * p) + 600, 0.6, sr);
    biquad(h, 'highpass', o.hp || 220, 0.7, sr);
    for (let k = 0; k < 7; k++) {                // primeiras reflexões
      const t = pre + 0.004 + rnd() * 0.05;
      const i = Math.floor(t * sr); if (i < n) h[i] += (rnd() < 0.5 ? -1 : 1) * (0.9 - k * 0.09);
    }
    fadeEdges(h, 0, Math.floor(0.06 * sr));
    chans.push(h);
  }
  return chans;
}
