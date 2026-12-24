// Timbres: cada instrumento é uma função que "grava" uma nota em Float32Array.
// O sequenciador toca essas gravações como amostras — custa quase nada em tempo real e soa igual
// no aparelho e na medição offline. Nada vem de arquivo: é tudo síntese.
import {
  TAU, rngFn, midiHz, white, pink, biquad, onePoleLP, onePoleHP, envAD, adsrAt, normPeak, scale, mixInto,
  fadeEdges, softClip, pluck, pluckGlide, synthVoice, partials, metalNoise, makeLoopable,
} from './dsp.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** @type {Record<string, {fn:Function, nat?:boolean, perc?:boolean}>} */
const T = {};
/** nat: decaimento natural (um buffer por nota, a duração é cortada na reprodução). perc: sem altura. */
function def(name, meta, fn) { T[name] = { ...meta, fn }; }

export function hasTimbre(name) { return !!T[name]; }
export function timbreInfo(name) { return T[name]; }
/** Chave de cache: instrumentos naturais e percussão não dependem da duração. */
export function noteKey(inst, midi, durSec) {
  const t = T[inst];
  if (!t) return null;
  if (t.perc) return inst;
  if (t.nat) return inst + '|' + midi;
  return inst + '|' + midi + '|' + Math.round(durSec * 20);    // classes de 50 ms
}
export function renderNote(inst, midi, durSec, sr) {
  const t = T[inst];
  if (!t) throw new Error('timbre desconhecido: ' + inst);
  const d = t.perc || t.nat ? durSec : Math.round(durSec * 20) / 20;
  return t.fn(sr, midi, Math.max(0.05, d));
}

// ---------------------------------------------------------------- utilidades
function sweepSine(sr, n, f0, f1, tauF, tauA, attack = 0.001) {
  const x = new Float32Array(n); let ph = 0;
  const na = Math.max(1, attack * sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / tauF)) / sr;
    x[i] = Math.sin(ph) * Math.exp(-t / tauA) * Math.min(1, i / na);
  }
  return x;
}
function noiseHit(sr, n, seed, type, f, q, attack, tau, color = white) {
  const x = color(n, rngFn(seed));
  biquad(x, type, f, q, sr);
  return envAD(x, sr, attack, tau);
}
function finish(x, sr, pk = 0.9, fadeOut = 0.02) { normPeak(x, pk); fadeEdges(x, 4, Math.floor(fadeOut * sr)); return x; }
function ampSim(x, sr, drive, pres = 2400, presDb = 4, cab = 5200) {
  onePoleHP(x, 95, sr);
  normPeak(x, 1); softClip(x, drive);
  biquad(x, 'peaking', pres, 1.0, sr, presDb);
  biquad(x, 'lowpass', cab, 0.75, sr);
  return x;
}

// ---------------------------------------------------------------- cordas
def('gtrSurf', { nat: true }, (sr, m) => {
  const len = clamp(1.7 - (m - 40) * 0.018, 0.8, 1.7);
  const x = pluck(sr, midiHz(m), len, { bright: 0.95, damp: 0.3, t60: 3.4 * Math.pow(2, -(m - 40) / 26), pick: 0.1, seed: 100 + m });
  ampSim(x, sr, 2.0, 2700, 5, 5800);
  return finish(x, sr, 0.85, 0.08);
});
def('gtrMute', { nat: true }, (sr, m) => {
  const x = pluck(sr, midiHz(m), 0.32, { bright: 0.7, damp: 0.5, t60: 0.2, pick: 0.14, seed: 200 + m });
  ampSim(x, sr, 2.2, 1800, 4, 4200);
  return finish(x, sr, 0.85, 0.03);
});
def('gtrLimpa', { nat: true }, (sr, m) => {
  const len = clamp(1.5 - (m - 45) * 0.015, 0.8, 1.5);
  const x = pluck(sr, midiHz(m), len, { bright: 0.88, damp: 0.28, t60: 3.0 * Math.pow(2, -(m - 45) / 28), pick: 0.21, seed: 300 + m });
  ampSim(x, sr, 1.05, 3200, 3, 7600);
  return finish(x, sr, 0.85, 0.08);
});
def('violao', { nat: true }, (sr, m) => {
  const len = clamp(1.4 - (m - 45) * 0.012, 0.8, 1.4);
  const x = pluck(sr, midiHz(m), len, { bright: 0.5, damp: 0.5, t60: 2.3 * Math.pow(2, -(m - 45) / 30), pick: 0.3, seed: 400 + m });
  onePoleHP(x, 70, sr);
  biquad(x, 'peaking', 110, 1.6, sr, 4); biquad(x, 'peaking', 215, 1.8, sr, 3);
  biquad(x, 'lowpass', 4800, 0.7, sr);
  return finish(x, sr, 0.85, 0.08);
});
/** Glissando descendente de surf music (a "mergulhada" pela corda grave). */
def('gtrMergulho', { nat: true }, (sr, m) => {
  const x = pluckGlide(sr, midiHz(m), 1.5, (p) => -12 * Math.pow(p, 0.8), { bright: 0.95, t60: 3.5, seed: 77 });
  ampSim(x, sr, 2.2, 2600, 5, 5600);
  return finish(x, sr, 0.85, 0.2);
});

def('baixo', { nat: true }, (sr, m) => {
  const f = midiHz(m), len = 1.25, n = Math.floor(sr * len);
  const x = pluck(sr, f, len, { bright: 0.55, damp: 0.5, t60: 2.4, pick: 0.27, seed: 500 + m });
  normPeak(x, 0.8);
  // fundamental discreta + 2º harmônico: a nota se ouve mesmo onde a fundamental (41–98 Hz) não sai
  for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-t / 0.55) * Math.min(1, t / 0.005); x[i] += (Math.sin(TAU * f * t) * 0.26 + Math.sin(TAU * 2 * f * t) * 0.2) * e; }
  biquad(x, 'lowpass', 1800, 0.7, sr); onePoleHP(x, 45, sr);
  normPeak(x, 1); softClip(x, 2.2);
  return finish(x, sr, 0.9, 0.06);
});
def('baixoSub', { nat: true }, (sr, m) => {
  const f = midiHz(m), len = 1.7, n = Math.floor(sr * len);
  const x = new Float32Array(n);
  const w = TAU * f / sr;
  const d1 = Math.exp(-1 / (0.18 * sr)), d2 = Math.exp(-1 / (1.5 * sr)), d3 = Math.exp(-1 / (1.3 * sr)), d4 = Math.exp(-1 / (0.7 * sr));
  let e1 = 1, e2 = 1, e3 = 0.6, e4 = 0.3;
  const na = 0.009 * sr;
  for (let i = 0; i < n; i++) {
    const p = w * i;
    x[i] = (Math.sin(p) + e3 * Math.sin(2 * p) + e4 * Math.sin(3 * p)) * Math.min(1, i / na) * (0.72 + 0.28 * e1) * e2;
    e1 *= d1; e2 *= d2; e3 *= d3; e4 *= d4;
  }
  normPeak(x, 1); softClip(x, 1.5);
  return finish(x, sr, 0.9, 0.08);
});

// ---------------------------------------------------------------- teclas
const tabelas = new Map();
/** Tabela de onda com dois períodos da fundamental (permite parciais em 0,5× e 1,5×). */
function tabelaOrgao(harm) {
  const key = JSON.stringify(harm);
  let tb = tabelas.get(key);
  if (!tb) {
    const N = 4096; tb = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { let y = 0; for (const [r, a] of harm) y += Math.sin(TAU * (r * 2) * i / N) * a; tb[i] = y; }
    tabelas.set(key, tb);
  }
  return tb;
}
function organ(sr, m, dur, harm, vibCents, click, drive) {
  const f = midiHz(m), rel = 0.035, n = Math.floor(sr * (dur + rel));
  const x = new Float32Array(n);
  const rnd = rngFn(600 + m);
  const top = sr * 0.45 / f;
  const tb = tabelaOrgao(harm.filter(([r]) => r < top));
  const N = tb.length - 1;
  const vd = vibCents / 1200 * Math.LN2;        // desvio relativo de frequência
  const inc = (f / 2) / sr * N;
  let ph = rnd() * N, fm = 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 31) === 0) fm = 1 + vd * Math.sin(TAU * 6.3 * t);
    ph += inc * fm; if (ph >= N) ph -= N;
    const i0 = ph | 0, fr = ph - i0;
    let y = tb[i0] + (tb[i0 + 1] - tb[i0]) * fr;
    if (t < 0.004) y += (rnd() * 2 - 1) * click * (1 - t / 0.004);
    x[i] = y * adsrAt(t, dur, 0.004, 0.06, 0.86, rel);
  }
  normPeak(x, 1); softClip(x, drive);
  return finish(x, sr, 0.8, 0.005);
}
def('orgao', {}, (sr, m, d) => organ(sr, m, d, [[0.5, 0.5], [1, 1], [1.5, 0.3], [2, 0.5], [3, 0.2], [4, 0.12]], 5, 0.5, 1.3));
def('orgaoCombo', {}, (sr, m, d) => organ(sr, m, d, [[1, 1], [2, 0.55], [3, 0.5], [4, 0.3], [5, 0.26], [6, 0.16], [8, 0.1]], 9, 0.3, 1.8));

def('epiano', { nat: true }, (sr, m) => {
  const f = midiHz(m), len = clamp(1.9 - (m - 48) * 0.015, 1.2, 1.9), n = Math.floor(sr * len);
  const x = new Float32Array(n);
  const tauA = 1.25 * Math.pow(2, -(m - 60) / 30);
  const w = TAU * f / sr, nT = Math.min(n, Math.floor(0.35 * sr));
  const dA = Math.exp(-1 / (tauA * sr)), dI = Math.exp(-1 / (0.38 * sr)), dT = Math.exp(-1 / (0.05 * sr)), dTa = Math.exp(-1 / (0.22 * sr));
  let eA = 1, eI = 1.25, eT = 0.55, eTa = 0.22;
  for (let i = 0; i < n; i++) {
    const p = w * i, sp = Math.sin(p);
    let y = Math.sin(p + (eI + 0.22) * sp) * eA;
    if (i < nT) { y += Math.sin(p + eT * Math.sin(14 * p)) * eTa; eT *= dT; eTa *= dTa; }   // "tine": o sininho do ataque
    x[i] = y; eA *= dA; eI *= dI;
  }
  const wt = TAU * 4.7 / sr, na = Math.floor(0.003 * sr);
  for (let i = 0; i < n; i++) x[i] *= (1 - 0.1 * (0.5 + 0.5 * Math.sin(wt * i))) * (i < na ? i / na : 1);
  biquad(x, 'lowpass', 3300, 0.7, sr);
  normPeak(x, 1); softClip(x, 1.15);
  return finish(x, sr, 0.82, 0.12);
});

function bellParts(m, set) {
  const k = Math.pow(2, -(m - 72) / 26);
  return set.map(([r, a, tau]) => ({ r, a, tau: tau * k }));
}
def('sino', { nat: true }, (sr, m) => {
  const x = partials(sr, midiHz(m), 1.5, bellParts(m, [[1, 1, 0.62], [2.76, 0.42, 0.3], [5.4, 0.2, 0.14], [8.93, 0.08, 0.07]]), { attack: 0.0015 });
  mixInto(x, noiseHit(sr, Math.floor(0.01 * sr), 31 + m, 'highpass', 3500, 0.7, 0.0005, 0.003), 0.18);
  return finish(x, sr, 0.8, 0.1);
});
def('vibra', { nat: true }, (sr, m) => {
  const x = partials(sr, midiHz(m), 2.0, bellParts(m, [[1, 1, 1.25], [4, 0.26, 0.32], [10, 0.06, 0.08]]), { attack: 0.002 });
  for (let i = 0; i < x.length; i++) x[i] *= 1 - 0.22 * (0.5 + 0.5 * Math.sin(TAU * 5.1 * i / sr));
  return finish(x, sr, 0.8, 0.15);
});
def('marimba', { nat: true }, (sr, m) => {
  const x = partials(sr, midiHz(m), 0.75, bellParts(m, [[1, 1, 0.26], [3.98, 0.34, 0.06], [9.2, 0.1, 0.025]]), { attack: 0.001 });
  mixInto(x, noiseHit(sr, Math.floor(0.012 * sr), 41 + m, 'bandpass', 1900, 1, 0.0005, 0.004), 0.22);
  return finish(x, sr, 0.82, 0.05);
});

// ---------------------------------------------------------------- sopros
def('assobio', {}, (sr, m, dur) => {
  const f = midiHz(m), rel = 0.07, n = Math.floor(sr * (dur + rel));
  const x = new Float32Array(n);
  const rnd = rngFn(700 + m + Math.round(dur * 20));
  let ph = 0, jit = 0, w = TAU * f / sr;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) {
      const t = i / sr;
      jit += ((rnd() - 0.5) * 0.3 - jit) * 0.03;
      const vib = 0.16 * Math.sin(TAU * 5.6 * t) * clamp((t - 0.14) / 0.25, 0, 1);
      w = TAU * f * Math.pow(2, (-0.7 * Math.exp(-t / 0.035) + vib + jit) / 12) / sr;
    }
    ph += w;
    x[i] = Math.sin(ph) + 0.05 * Math.sin(2 * ph);
  }
  const br = white(n, rnd, 1); biquad(br, 'bandpass', f, 5, sr);
  for (let i = 0; i < n; i++) x[i] = (x[i] + br[i] * 0.5) * adsrAt(i / sr, dur, 0.045, 0.05, 0.9, rel);
  return finish(x, sr, 0.7, 0.005);
});
def('metais', {}, (sr, m, dur) => {
  const f = midiHz(m);
  const x = synthVoice(sr, f, dur, {
    wave: 'saw', voices: [{ cents: -7, gain: 0.5 }, { cents: 6, gain: 0.5 }, { cents: 0, gain: 0.6 }],
    cut0: Math.min(7000, f * 9), cut1: Math.min(3800, f * 4.2), cutT: 0.09, res: 0.12,
    a: 0.016, d: 0.09, s: 0.82, r: 0.06, vib: { hz: 5.4, cents: 7, delay: 0.22 }, seed: 800 + m,
  });
  biquad(x, 'peaking', 1300, 1, sr, 3); onePoleHP(x, 160, sr);
  return finish(x, sr, 0.78, 0.005);
});

/** Escaleta (melódica): palheta livre, som anasalado e doce — a voz do dub. */
def('escaleta', {}, (sr, m, dur) => {
  const x = synthVoice(sr, midiHz(m), dur, {
    wave: 'pulse', pw: 0.3, voices: [{ cents: -4, gain: 0.6 }, { cents: 5, gain: 0.6 }],
    cut0: 4200, cut1: 2700, cutT: 0.12, res: 0.1, a: 0.028, d: 0.08, s: 0.86, r: 0.07,
    vib: { hz: 5.1, cents: 9, delay: 0.24 }, noise: 0.02, seed: 900 + m,
  });
  biquad(x, 'peaking', 1500, 1.2, sr, 4); onePoleHP(x, 180, sr);
  return finish(x, sr, 0.72, 0.005);
});

// ---------------------------------------------------------------- bateria
def('bumbo', { perc: true }, (sr) => {
  const n = Math.floor(0.42 * sr);
  const x = sweepSine(sr, n, 165, 49, 0.03, 0.16);
  mixInto(x, sweepSine(sr, n, 340, 112, 0.022, 0.06), 0.45);                                     // corpo: o que sobra do bumbo num celular
  mixInto(x, noiseHit(sr, Math.floor(0.008 * sr), 1, 'highpass', 1800, 0.7, 0.0003, 0.0025), 0.6);
  normPeak(x, 1); softClip(x, 1.7);
  return finish(x, sr, 0.95, 0.04);
});
def('bumboLofi', { perc: true }, (sr) => {
  const n = Math.floor(0.5 * sr);
  const x = sweepSine(sr, n, 120, 44, 0.045, 0.21, 0.002);
  mixInto(x, sweepSine(sr, n, 260, 96, 0.03, 0.08, 0.002), 0.4);
  mixInto(x, noiseHit(sr, Math.floor(0.012 * sr), 2, 'bandpass', 900, 1, 0.0005, 0.005), 0.4);
  normPeak(x, 1); softClip(x, 2.4); biquad(x, 'lowpass', 2400, 0.7, sr);
  return finish(x, sr, 0.95, 0.05);
});
function snare(sr, tone, tauT, hp, lp, tauN, seed, mixN) {
  const n = Math.floor(0.34 * sr);
  const x = sweepSine(sr, n, tone * 1.5, tone, 0.012, tauT);
  mixInto(x, sweepSine(sr, n, tone * 2.6, tone * 1.78, 0.01, tauT * 0.7), 0.45);
  const nz = white(n, rngFn(seed));
  biquad(nz, 'highpass', hp, 0.8, sr); biquad(nz, 'lowpass', lp, 0.7, sr);
  envAD(nz, sr, 0.0008, tauN);
  mixInto(x, nz, mixN);
  normPeak(x, 1); softClip(x, 1.4);
  return finish(x, sr, 0.9, 0.03);
}
def('caixa', { perc: true }, (sr) => snare(sr, 188, 0.055, 1500, 9500, 0.085, 3, 1.5));
def('caixaLofi', { perc: true }, (sr) => { const x = snare(sr, 162, 0.07, 900, 5200, 0.1, 4, 1.3); softClip(x, 1.8); return finish(x, sr, 0.9, 0.03); });
def('caixaFant', { perc: true }, (sr) => snare(sr, 200, 0.03, 2200, 9000, 0.04, 5, 1.8));      // nota fantasma
def('aro', { perc: true }, (sr) => {
  const n = Math.floor(0.09 * sr);
  const x = partials(sr, 1, 0.09, [{ r: 432, a: 1, tau: 0.018 }, { r: 838, a: 0.7, tau: 0.012 }, { r: 1710, a: 0.5, tau: 0.007 }], { attack: 0.0003 });
  mixInto(x, noiseHit(sr, n, 6, 'bandpass', 2100, 3, 0.0003, 0.006), 0.8);
  return finish(x, sr, 0.85, 0.01);
});
function hat(sr, len, tau, hp, seed, noiseMix = 0.55) {
  const n = Math.floor(len * sr);
  const x = metalNoise(sr, n, 1, seed);
  mixInto(x, white(n, rngFn(seed + 9)), noiseMix);
  biquad(x, 'highpass', hp, 0.8, sr); biquad(x, 'highpass', hp, 0.8, sr);
  biquad(x, 'peaking', 9500, 1.2, sr, 4);
  envAD(x, sr, 0.0006, tau);
  return finish(x, sr, 0.8, 0.01);
}
def('chimbal', { perc: true }, (sr) => hat(sr, 0.09, 0.022, 6800, 11));
def('chimbalAberto', { perc: true }, (sr) => hat(sr, 0.42, 0.13, 6200, 12));
def('chimbalLofi', { perc: true }, (sr) => { const x = hat(sr, 0.1, 0.028, 4800, 13, 0.8); biquad(x, 'lowpass', 8500, 0.7, sr); return finish(x, sr, 0.75, 0.01); });
def('prato', { perc: true }, (sr) => {
  const n = Math.floor(1.9 * sr);
  const x = metalNoise(sr, n, 0.83, 14);
  mixInto(x, white(n, rngFn(15)), 0.9);
  biquad(x, 'highpass', 3600, 0.7, sr); biquad(x, 'peaking', 6500, 0.8, sr, 3);
  envAD(x, sr, 0.001, 0.52);
  return finish(x, sr, 0.8, 0.2);
});
def('conducao', { perc: true }, (sr) => {
  const n = Math.floor(0.7 * sr);
  const x = metalNoise(sr, n, 0.91, 16);
  mixInto(x, white(n, rngFn(17)), 0.35);
  biquad(x, 'highpass', 4800, 0.7, sr);
  envAD(x, sr, 0.0008, 0.2);
  mixInto(x, partials(sr, 1, 0.7, [{ r: 3180, a: 0.2, tau: 0.16 }, { r: 4730, a: 0.12, tau: 0.1 }]), 1);
  return finish(x, sr, 0.75, 0.08);
});
function tom(sr, f, seed) {
  const n = Math.floor(0.5 * sr);
  const x = sweepSine(sr, n, f * 1.45, f, 0.05, 0.2);
  mixInto(x, sweepSine(sr, n, f * 2.3, f * 1.6, 0.03, 0.07), 0.3);
  mixInto(x, noiseHit(sr, Math.floor(0.03 * sr), seed, 'bandpass', f * 9, 0.8, 0.0005, 0.008), 0.5);
  normPeak(x, 1); softClip(x, 1.3);
  return finish(x, sr, 0.9, 0.05);
}
def('tomAgudo', { perc: true }, (sr) => tom(sr, 196, 21));
def('tomMedio', { perc: true }, (sr) => tom(sr, 147, 22));
def('tomGrave', { perc: true }, (sr) => tom(sr, 98, 23));
def('palma', { perc: true }, (sr) => {
  const n = Math.floor(0.3 * sr);
  const x = new Float32Array(n);
  [0, 0.011, 0.021, 0.034].forEach((t0, k) => {
    const b = noiseHit(sr, Math.floor(0.25 * sr), 30 + k, 'bandpass', 1150 + k * 60, 1.3, 0.0008, k === 3 ? 0.07 : 0.006);
    mixInto(x, b, k === 3 ? 1 : 0.8, Math.floor(t0 * sr));
  });
  biquad(x, 'highpass', 500, 0.7, sr);
  return finish(x, sr, 0.85, 0.03);
});

// ---------------------------------------------------------------- percussão brasileira
const PELE = [[1, 1], [1.59, 0.5], [2.14, 0.28], [2.3, 0.2], [2.65, 0.14], [2.92, 0.08]];   // modos de membrana
function pele(sr, f, len, tau, drop, brilho = 1) {
  return partials(sr, f, len, PELE.map(([r, a], k) => ({ r, a: a * (k ? brilho : 1), tau: tau / (1 + k * 0.55), drop: k ? 0 : drop, dropT: 0.025 })), { attack: 0.0012 });
}
function surdo(sr, f, tau, seed) {
  const len = Math.min(0.9, tau * 4 + 0.1);
  const x = pele(sr, f, len, tau, 0.1, 1.5);
  mixInto(x, noiseHit(sr, Math.floor(0.04 * sr), seed, 'lowpass', 900, 0.7, 0.001, 0.011), 1.0);   // maceta
  normPeak(x, 1); softClip(x, 1.5);
  return finish(x, sr, 0.95, 0.06);
}
def('surdo1', { perc: true }, (sr) => surdo(sr, 76, 0.24, 51));           // fundo
def('surdo2', { perc: true }, (sr) => surdo(sr, 98, 0.21, 52));           // resposta
def('surdo3', { perc: true }, (sr) => surdo(sr, 122, 0.15, 53));          // dobra / corte
def('surdoAbafado', { perc: true }, (sr) => surdo(sr, 84, 0.045, 54));
def('zabumba', { perc: true }, (sr) => surdo(sr, 88, 0.13, 55));
def('repique', { perc: true }, (sr) => {
  const x = pele(sr, 330, 0.3, 0.075, 0.04, 1.3);
  mixInto(x, noiseHit(sr, Math.floor(0.02 * sr), 56, 'highpass', 2800, 0.7, 0.0003, 0.004), 0.5);
  normPeak(x, 1); softClip(x, 1.3);
  return finish(x, sr, 0.88, 0.02);
});
def('repiqueAro', { perc: true }, (sr) => {
  const x = pele(sr, 352, 0.25, 0.05, 0.02, 2.2);
  mixInto(x, noiseHit(sr, Math.floor(0.05 * sr), 57, 'bandpass', 3100, 1.5, 0.0003, 0.011), 1.1);
  normPeak(x, 1); softClip(x, 1.6);
  return finish(x, sr, 0.9, 0.02);
});
def('caixaSamba', { perc: true }, (sr) => snare(sr, 225, 0.028, 1900, 10500, 0.05, 58, 2.2));
def('tamborim', { perc: true }, (sr) => {
  const x = pele(sr, 640, 0.14, 0.03, 0.02, 1.5);
  mixInto(x, noiseHit(sr, Math.floor(0.03 * sr), 59, 'bandpass', 4200, 1.2, 0.0002, 0.006), 0.9);
  return finish(x, sr, 0.85, 0.015);
});
function agogo(sr, f, seed) {
  const x = partials(sr, f, 0.5, [{ r: 1, a: 1, tau: 0.17 }, { r: 1.48, a: 0.5, tau: 0.1 }, { r: 2.39, a: 0.32, tau: 0.065 }, { r: 3.9, a: 0.16, tau: 0.04 }, { r: 5.2, a: 0.08, tau: 0.025 }], { attack: 0.0006 });
  mixInto(x, noiseHit(sr, Math.floor(0.012 * sr), seed, 'highpass', 3000, 0.7, 0.0003, 0.003), 0.3);
  return finish(x, sr, 0.82, 0.04);
}
def('agogoA', { perc: true }, (sr) => agogo(sr, 880, 61));     // boca aguda (lá)
def('agogoB', { perc: true }, (sr) => agogo(sr, 659.3, 62));   // boca grave (mi)
function shaker(sr, len, attack, tau, f, seed, gain) {
  const n = Math.floor(len * sr);
  const x = white(n, rngFn(seed));
  biquad(x, 'highpass', 4200, 0.7, sr); biquad(x, 'peaking', f, 1.1, sr, 6);
  envAD(x, sr, attack, tau);
  normPeak(x, gain); fadeEdges(x, 4, Math.floor(0.01 * sr));
  return x;
}
def('ganza', { perc: true }, (sr) => shaker(sr, 0.11, 0.012, 0.022, 7200, 63, 0.6));
def('ganzaAc', { perc: true }, (sr) => shaker(sr, 0.14, 0.006, 0.032, 6800, 64, 0.85));
function platinela(sr, len, tau, seed) {
  const n = Math.floor(len * sr);
  const x = metalNoise(sr, n, 1.27, seed);
  mixInto(x, white(n, rngFn(seed + 3)), 0.4);
  biquad(x, 'highpass', 5200, 0.8, sr); biquad(x, 'peaking', 8200, 1.5, sr, 5);
  for (let i = 0; i < n; i++) { const t = i / sr; x[i] *= Math.exp(-t / tau) * (0.65 + 0.35 * Math.cos(TAU * 46 * t)) * Math.min(1, t / 0.0008); }
  return x;
}
def('pandeiroPlat', { perc: true }, (sr) => finish(platinela(sr, 0.14, 0.035, 65), sr, 0.7, 0.01));
def('pandeiroGrave', { perc: true }, (sr) => {
  const x = sweepSine(sr, Math.floor(0.3 * sr), 128, 96, 0.03, 0.085);
  mixInto(x, platinela(sr, 0.12, 0.03, 66), 0.22);
  mixInto(x, noiseHit(sr, Math.floor(0.02 * sr), 67, 'lowpass', 900, 0.7, 0.0008, 0.005), 0.4);
  return finish(x, sr, 0.9, 0.03);
});
def('pandeiroTapa', { perc: true }, (sr) => {
  const x = noiseHit(sr, Math.floor(0.16 * sr), 68, 'bandpass', 1700, 1.4, 0.0004, 0.018);
  mixInto(x, sweepSine(sr, Math.floor(0.1 * sr), 380, 300, 0.01, 0.02), 0.5);
  mixInto(x, platinela(sr, 0.15, 0.04, 69), 0.4);
  return finish(x, sr, 0.88, 0.02);
});
def('timbalAberto', { perc: true }, (sr) => { const x = pele(sr, 218, 0.45, 0.12, 0.05, 1.1); mixInto(x, noiseHit(sr, Math.floor(0.02 * sr), 70, 'bandpass', 1500, 1, 0.0005, 0.005), 0.35); return finish(x, sr, 0.88, 0.04); });
def('timbalTapa', { perc: true }, (sr) => { const x = noiseHit(sr, Math.floor(0.12 * sr), 71, 'bandpass', 2300, 2.2, 0.0003, 0.014); mixInto(x, pele(sr, 436, 0.12, 0.025, 0, 1.6), 0.6); return finish(x, sr, 0.88, 0.02); });
const TRI = [[4180, 1], [5930, 0.7], [7610, 0.55], [9850, 0.35], [11900, 0.2]];
def('triangulo', { perc: true }, (sr) => finish(partials(sr, 1, 0.9, TRI.map(([r, a]) => ({ r, a, tau: 0.28 })), { attack: 0.0004 }), sr, 0.6, 0.1));
def('trianguloFechado', { perc: true }, (sr) => finish(partials(sr, 1, 0.12, TRI.map(([r, a]) => ({ r, a, tau: 0.022 })), { attack: 0.0004 }), sr, 0.55, 0.01));
/** Apito de mestre de bateria: dois tons com a "ervilha" trinando. midi define a duração em passos de 60 ms. */
def('apito', {}, (sr, m, dur) => {
  const rel = 0.03, n = Math.floor(sr * (dur + rel));
  const x = new Float32Array(n); const rnd = rngFn(72);
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const tr = 1 + 0.045 * Math.sin(TAU * 31 * t);
    p1 += TAU * 2380 * tr / sr; p2 += TAU * 2690 * tr / sr;
    x[i] = (Math.sin(p1) + 0.6 * Math.sin(p2)) * (0.75 + 0.25 * Math.sin(TAU * 31 * t)) + (rnd() * 2 - 1) * 0.12;
    x[i] *= adsrAt(t, dur, 0.008, 0.02, 0.9, rel);
  }
  biquad(x, 'bandpass', 2500, 1.2, sr);
  return finish(x, sr, 0.6, 0.005);
});

// ---------------------------------------------------------------- texturas (não são notas)
/** Chiado e estalos de vinil, repetível. */
export function renderCrackle(sr, seconds = 6, seed = 90) {
  const n0 = Math.floor(sr * (seconds + 0.25));
  const rnd = rngFn(seed);
  const x = pink(n0, rnd); scale(x, 0.16);
  biquad(x, 'highpass', 1200, 0.7, sr);
  const clicks = Math.floor(seconds * 9);
  for (let k = 0; k < clicks; k++) {
    const i0 = Math.floor(rnd() * (n0 - 200)), a = (rnd() < 0.15 ? 0.9 : 0.35) * (0.4 + rnd() * 0.6), w = 2 + Math.floor(rnd() * 14);
    for (let i = 0; i < w; i++) x[i0 + i] += (rnd() * 2 - 1) * a * (1 - i / w);
  }
  biquad(x, 'lowpass', 7500, 0.7, sr);
  const y = makeLoopable(x, Math.floor(0.25 * sr));
  return normPeak(y, 0.5);
}

def('chiado', { perc: true }, (sr) => fadeEdges(renderCrackle(sr, 6, 90), Math.floor(0.02 * sr), Math.floor(0.12 * sr)));

/** Bolhas debaixo d'água, repetível: blips senoidais que sobem de afinação. */
export function renderBubbles(sr, seconds = 4, seed = 95) {
  const n = Math.floor(sr * seconds);
  const x = new Float32Array(n);
  const rnd = rngFn(seed);
  // uma bolha: seno que sobe de afinação (a bolha encolhe ao subir), com envelope arredondado (não estala)
  const bolha = (i0, f0, seg, a) => {
    const len = Math.max(32, Math.floor(sr * seg));
    let ph = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      ph += TAU * f0 * (1 + 0.75 * p * p) / sr;
      x[(i0 + i) % n] += Math.sin(ph) * a * Math.sin(Math.PI * Math.pow(p, 0.6)) * (1 - p * 0.5);
    }
  };
  // três tamanhos: bolhões graves (o corpo, para quem está de fone), bolhas médias e bolhinhas de 1–3 kHz —
  // estas são o que um alto-falante de celular mostra de "estar debaixo d'água"
  const count = Math.floor(seconds * 30);
  for (let k = 0; k < count; k++) {
    const i0 = Math.floor(rnd() * n), r = rnd(), forca = 0.3 + 0.7 * rnd();
    if (r < 0.15) bolha(i0, 180 + rnd() * 260, 0.07 + rnd() * 0.08, 0.9 * forca);
    else if (r < 0.5) bolha(i0, 450 + rnd() * 600, 0.025 + rnd() * 0.045, 0.55 * forca);
    else bolha(i0, 1050 + rnd() * 2100, 0.007 + rnd() * 0.018, 0.5 * forca);
  }
  // borbulhas: rajadas de 4 a 8 bolhinhas coladas, subindo de afinação
  const rajadas = Math.floor(seconds * 3.2);
  for (let k = 0; k < rajadas; k++) {
    let i0 = Math.floor(rnd() * n), f = 900 + rnd() * 900;
    const q = 4 + Math.floor(rnd() * 5), forca = 0.35 + 0.4 * rnd();
    for (let j = 0; j < q; j++) {
      bolha(i0, f, 0.008 + rnd() * 0.012, forca * (0.6 + 0.4 * rnd()));
      i0 += Math.floor(sr * (0.012 + rnd() * 0.022)); f *= 1.06 + rnd() * 0.12;
    }
  }
  // filtra com o fim do laço na frente e descarta esse trecho: o filtro já chega "quente" e a emenda não estala
  const pre = Math.min(n, 4096), xx = new Float32Array(n + pre);
  xx.set(x.subarray(n - pre)); xx.set(x, pre);
  biquad(xx, 'lowpass', 4600, 0.7, sr);
  return normPeak(xx.slice(pre), 0.8);
}

/** Buffers de ruído para as camadas contínuas (estéreo descorrelacionado, repetíveis). */
export function renderNoise(sr, kind, seconds, seed) {
  const fade = Math.floor(0.3 * sr), n = Math.floor(sr * seconds) + fade;
  const out = [];
  for (let ch = 0; ch < 2; ch++) {
    const rnd = rngFn(seed + ch * 7919);
    let x;
    if (kind === 'white') x = white(n, rnd);
    else if (kind === 'pink') x = pink(n, rnd);
    else { x = white(n, rnd); onePoleLP(x, 90, sr); onePoleLP(x, 2500, sr); onePoleHP(x, 18, sr); }
    x = makeLoopable(x, fade);
    // nível igual para as três cores: RMS 0.2
    let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
    scale(x, 0.2 / Math.sqrt(s / x.length));
    out.push(x);
  }
  return out;
}
