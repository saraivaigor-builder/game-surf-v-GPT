// Medição: como não há ouvidos na bancada, o som é conferido por número. Este módulo renderiza o motor
// num OfflineAudioContext (o mesmo código do jogo, com contexto injetado) e mede nível, pico, centroide
// espectral, descontinuidades e silêncio. Só é importado pela bancada e pelos testes — não entra no jogo.
import { createAudio } from './engine.js';

export const dB = (x) => (x > 1e-12 ? 20 * Math.log10(x) : -240);

/** Devolvido por um roteiro quando o jogo "esquece" de chamar frame() naquele quadro. */
export const SEM_QUADRO = Symbol('sem-quadro');

/** Estado-base de surfista para os roteiros de medição. */
export function estadoBase(o = {}) {
  return {
    t: 0, phase: 'face', s: 20, u: 0.5, pos: { x: 0, y: 1, z: 0 }, vel: { x: 8, y: 0, z: 0 }, speed: 8,
    fwd: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, rail: 0.05, gforce: 1, crouch: 0, slide: 0, turnRate: 0,
    phi: -0.5, sig: 0.6, inFoam: false, covered: false, tubeDepth: 0, curlDist: 8,
    airTime: 0, airHeight: 0, spin: 0, flip: 0, grab: false, balance: 1, side: -1, stance: 'regular', frontside: true, ...o,
  };
}

/**
 * Renderiza o motor offline. `quadro(audio, t, i)` é chamado a cada 1/fps s de áudio (como o laço do jogo)
 * e devolve o SurferState daquele instante (ou null); pode chamar onEvent, setScene, suspend etc.
 */
export async function renderOffline({ dur, sr = 44100, fps = 60, prepara, quadro, log = false }) {
  const off = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
  const audio = createAudio({ context: off, log });
  if (prepara) await prepara(audio);
  const passo = (t, i) => { const st = quadro ? quadro(audio, t, i) : null; if (st !== SEM_QUADRO) audio.frame(st === undefined ? null : st, 1 / fps); };
  const n = Math.floor(dur * fps);
  for (let i = 1; i < n; i++) {
    off.suspend(i / fps).then(() => { try { passo(off.currentTime, i); } finally { off.resume(); } });
  }
  passo(0, 0);
  const buf = await off.startRendering();
  return { buf, audio, sr, L: buf.getChannelData(0), R: buf.getChannelData(1) };
}

// ---------------------------------------------------------------- FFT e espectro
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** Espectro de potência médio (Hann, N=4096, salto N/2) do trecho [a, b) de x. */
export function espectro(x, a, b, N = 4096) {
  const pot = new Float64Array(N / 2);
  const re = new Float64Array(N), im = new Float64Array(N);
  let frames = 0;
  for (let i0 = a; i0 + N <= b; i0 += N / 2) {
    for (let i = 0; i < N; i++) { re[i] = x[i0 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < N / 2; k++) pot[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  if (frames) for (let k = 0; k < N / 2; k++) pot[k] /= frames;
  return pot;
}

const BANDAS = [['sub', 0, 120], ['grave', 120, 500], ['medio', 500, 2000], ['agudo', 2000, 6000], ['ar', 6000, 24000]];

/**
 * Estatísticas de um trecho estéreo [t0, t1] em segundos.
 * rms/pico em dBFS, centroide em Hz, maxDelta = maior salto entre amostras vizinhas,
 * estalos = amostras cujo salto passa de 8× o RMS local dos saltos (descontinuidade),
 * balanco = L−R em dB, bandas = fração da energia por faixa.
 */
export function estatisticas(L, R, sr, t0 = 0, t1 = L.length / sr) {
  const a = Math.max(0, Math.floor(t0 * sr)), b = Math.min(L.length, Math.floor(t1 * sr));
  const n = Math.max(1, b - a);
  let sL = 0, sR = 0, pico = 0, nan = 0, maxDelta = 0, dc = 0;
  const mono = new Float32Array(n);
  for (let i = a; i < b; i++) {
    const l = L[i], r = R[i];
    if (!(l === l) || !(r === r) || !isFinite(l) || !isFinite(r)) { nan++; continue; }
    sL += l * l; sR += r * r;
    const p = Math.max(Math.abs(l), Math.abs(r)); if (p > pico) pico = p;
    const m = (l + r) * 0.5; mono[i - a] = m; dc += m;
    if (i > a) { const d = Math.max(Math.abs(l - L[i - 1]), Math.abs(r - R[i - 1])); if (d > maxDelta) maxDelta = d; }
  }
  const rms = Math.sqrt((sL + sR) / (2 * n));
  const pot = espectro(mono, 0, n);
  let num = 0, den = 0, f13 = 0; const N2 = pot.length, hz = sr / (2 * N2);
  const bandas = {};
  for (const [nome] of BANDAS) bandas[nome] = 0;
  for (let k = 1; k < N2; k++) {
    const f = k * hz; num += f * pot[k]; den += pot[k];
    if (f >= 1000 && f < 3000) f13 += pot[k];
    for (const [nome, f0, f1] of BANDAS) if (f >= f0 && f < f1) { bandas[nome] += pot[k]; break; }
  }
  for (const k in bandas) bandas[k] = den > 0 ? Math.round(1000 * bandas[k] / den) / 10 : 0;
  // parcial dominante (interpolação parabólica no log da potência): afinação dos efeitos musicais
  let km = 1; for (let k = 2; k < N2 - 1; k++) if (pot[k] > pot[km]) km = k;
  let picoHz = 0;
  if (pot[km] > 1e-14 && km > 1) {
    const a = Math.log(pot[km - 1] + 1e-30), b = Math.log(pot[km]), c = Math.log(pot[km + 1] + 1e-30), dd = a - 2 * b + c;
    picoHz = +((km + (dd < 0 ? 0.5 * (a - c) / dd : 0)) * hz).toFixed(1);
  }
  return {
    rmsDb: +dB(rms).toFixed(2), picoDb: +dB(pico).toFixed(2), pico: +pico.toFixed(5), centroide: den > 1e-18 ? Math.round(num / den) : 0,
    maxDelta: +maxDelta.toFixed(5), nan, dc: +(dc / n).toFixed(6), crista: +(dB(pico) - dB(rms)).toFixed(1),
    balanco: +(dB(Math.sqrt(sL / n)) - dB(Math.sqrt(sR / n))).toFixed(2), bandas, picoHz, estalos: estalos(mono, sr),
    f13: den > 0 ? Math.round(1000 * f13 / den) / 10 : 0,          // % da energia entre 1 e 3 kHz (bolhas)
  };
}

/**
 * Detector de descontinuidade (estalo). Um degrau de ganho, um corte seco ou uma fonte que começa fora
 * do zero aparecem como UMA amostra de salto |x[n]−x[n−1]| muito maior que os saltos vizinhos — tanto os
 * 3 ms de antes quanto os 3 ms de depois. Um ataque legítimo (nota, bolha, rajada com rampa) não dispara:
 * depois dele o sinal continua com saltos da mesma ordem. Conta as amostras em que o salto passa de `k`
 * vezes o RMS dos saltos dos dois lados e de um piso absoluto (0,01 ≈ degrau de −40 dBFS).
 * `validarDetector()` confere o próprio detector com sinais de resposta conhecida.
 */
export function estalos(x, sr, k = 6, piso = 0.01) {
  const n = x.length, w = Math.max(16, Math.floor(0.003 * sr));
  const ac = new Float64Array(n + 1);          // soma acumulada dos saltos ao quadrado
  for (let i = 1; i < n; i++) { const d = x[i] - x[i - 1]; ac[i + 1] = ac[i] + d * d; }
  let cont = 0, pior = 0, onde = -1, ult = -1e9;
  for (let i = 1; i < n; i++) {
    const d = Math.abs(x[i] - x[i - 1]);
    if (d <= piso) continue;
    const p0 = Math.max(1, i - 1 - w), q0 = i - 2;                       // saltos de antes (pula o vizinho)
    const p1 = i + 2, q1 = Math.min(n - 1, i + 1 + w);                   // saltos de depois
    const antes = q0 >= p0 ? Math.sqrt((ac[q0 + 1] - ac[p0]) / (q0 - p0 + 1)) : 0;
    const depois = q1 >= p1 ? Math.sqrt((ac[q1 + 1] - ac[p1]) / (q1 - p1 + 1)) : 0;
    const ref = Math.max(antes, depois, 1e-9);
    if (d > k * ref) {
      if (i - ult > 2) cont++;                 // amostras coladas contam como um estalo só
      ult = i;
      const r = d / ref; if (r > pior) { pior = r; onde = i; }
    }
  }
  return { cont, pior: +Math.min(pior, 9999).toFixed(1), t: onde < 0 ? null : +(onde / sr).toFixed(4) };
}

/** RMS (dB) em janelas consecutivas de `jan` segundos. */
export function rmsJanelas(L, R, sr, jan, t0 = 0, t1 = L.length / sr) {
  const out = [], w = Math.floor(jan * sr);
  for (let a = Math.floor(t0 * sr); a + w <= Math.min(L.length, Math.floor(t1 * sr)); a += w) {
    let s = 0; for (let i = a; i < a + w; i++) s += L[i] * L[i] + R[i] * R[i];
    out.push(+dB(Math.sqrt(s / (2 * w))).toFixed(1));
  }
  return out;
}

// ---------------------------------------------------------------- alto-falante de celular e nível percebido
// O jogo é para celular e o alto-falante de celular não reproduz grave. Como não há aparelho na bancada, a
// saída é passada por um MODELO: soma para mono (os falantes ficam a centímetros um do outro) e passa-altas
// Butterworth de 4ª ordem (24 dB/oitava) em 450 Hz. É uma aproximação declarada, não a curva de um aparelho
// de verdade; `fc = 700` serve de pior caso (falante pequeno ou antigo).
// O "nível percebido" é o da ITU-R BS.1770 (ponderação K, a mesma dos medidores de LUFS): quase plana nos
// graves, +4 dB nos agudos. A perda no alto-falante é nível(fone) − nível(modelo), em dB.

/** Biquad em forma direta transposta; devolve um vetor novo. */
function filtra(x, b0, b1, b2, a1, a2) {
  const y = new Float32Array(x.length);
  let z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], o = b0 * v + z1;
    z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o;
    y[i] = o;
  }
  return y;
}
function passaAltas2(x, sr, fc, Q) {
  const w = 2 * Math.PI * fc / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Q), a0 = 1 + al;
  return filtra(x, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0);
}
/** Passa-altas Butterworth de 4ª ordem (dois biquads em cascata). */
export function passaAltas4(x, sr, fc) {
  return passaAltas2(passaAltas2(x, sr, fc, 0.54119610), sr, fc, 1.30656296);
}
/** Modelo de alto-falante de celular: mono + passa-altas de 4ª ordem em `fc`. */
export function modeloCelular(L, R, sr, fc = 450) {
  const m = new Float32Array(L.length);
  for (let i = 0; i < m.length; i++) { const v = (L[i] + R[i]) * 0.5; m[i] = v === v && isFinite(v) ? v : 0; }
  return passaAltas4(m, sr, fc);
}
/** Ponderação K (BS.1770): prateleira de agudos + passa-altas de 38 Hz, coeficientes derivados para `sr`. */
export function pesoK(x, sr) {
  let K = Math.tan(Math.PI * 1681.974450955533 / sr), Q = 0.7071752369554196;
  const Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const y = filtra(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  K = Math.tan(Math.PI * 38.13547087602444 / sr); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K;
  return filtra(y, 1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
}
/**
 * Nível percebido de canais já ponderados (K) no trecho [t0, t1]:
 * lk = integrado, sem porta (LKFS); m = maior valor "momentâneo" (janela de 400 ms, salto de 100 ms).
 * Para som contínuo vale lk; para um evento curto vale m (o silêncio em volta não dilui).
 */
export function nivelK(canais, sr, t0, t1) {
  const a = Math.max(0, Math.floor(t0 * sr)), b = Math.min(canais[0].length, Math.floor(t1 * sr));
  const n = Math.max(1, b - a), w = Math.min(n, Math.floor(0.4 * sr)), salto = Math.floor(0.1 * sr);
  const ac = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { let q = 0; for (const c of canais) q += c[a + i] * c[a + i]; ac[i + 1] = ac[i] + q; }
  const lufs = (ms) => (ms > 1e-12 ? -0.691 + 10 * Math.log10(ms) : -120);
  let mx = 0;
  for (let i = 0; i + w <= n; i += salto) { const q = (ac[i + w] - ac[i]) / w; if (q > mx) mx = q; }
  return { lk: +lufs(ac[n] / n).toFixed(2), m: +lufs(mx).toFixed(2) };
}

/**
 * Autocorrelação normalizada de x em [t0, t1] no atraso `lag` (s), pegando o maior valor absoluto numa vizinhança de
 * ±0,6 ms. Ruído sem eco dá ≈ 0; um eco em `lag` aparece como um pico (é assim que se confere o eco do tubo).
 */
export function autocorrelacao(x, sr, t0, t1, lag) {
  const a = Math.max(0, Math.floor(t0 * sr)), b = Math.min(x.length, Math.floor(t1 * sr));
  const L = Math.round(lag * sr), viz = Math.round(0.0006 * sr);
  let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i];
  if (e < 1e-12) return 0;
  let melhor = 0;
  for (let l = L - viz; l <= L + viz; l++) {
    let c = 0; for (let i = a; i + l < b; i++) c += x[i] * x[i + l];
    if (Math.abs(c) > Math.abs(melhor)) melhor = c;
  }
  return +(melhor / e).toFixed(4);
}

/** WAV PCM 16 bits estéreo. */
export function wav16(L, R, sr, t0 = 0, t1 = L.length / sr) {
  const a = Math.floor(t0 * sr), b = Math.min(L.length, Math.floor(t1 * sr)), n = b - a;
  const buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true);
  v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  const fade = Math.min(n >> 1, Math.floor(0.01 * sr));
  for (let i = 0; i < n; i++) {
    const f = i < fade ? i / fade : i > n - fade ? (n - i) / fade : 1;
    const l = Math.max(-1, Math.min(1, L[a + i] * f)), r = Math.max(-1, Math.min(1, R[a + i] * f));
    v.setInt16(44 + i * 4, Math.round(l * 32767), true); v.setInt16(46 + i * 4, Math.round(r * 32767), true);
  }
  return new Uint8Array(buf);
}

export function base64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Prova do detector: sinais sintéticos com e sem descontinuidade. Devolve [{caso, espera, achou, ok}]. */
export function validarDetector(sr = 44100) {
  const N = sr * 2, TAU = 2 * Math.PI;
  let sem = 12345; const rnd = () => ((sem = (sem * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  const seno = (f, a = 0.5) => Float32Array.from({ length: N }, (_, i) => a * Math.sin(TAU * f * i / sr));
  const ruido = (a = 0.2) => Float32Array.from({ length: N }, () => a * rnd());
  const muda = (x, fn) => { fn(x); return x; };
  const casos = [
    ['seno 100 Hz limpo', 0, seno(100)],
    ['seno 3 kHz limpo', 0, seno(3000)],
    ['ruído branco limpo', 0, ruido()],
    ['seno 200 Hz entrando com rampa de 5 ms', 0, muda(new Float32Array(N), (x) => { for (let i = sr; i < N; i++) x[i] = Math.min(1, (i - sr) / (0.005 * sr)) * 0.4 * Math.cos(TAU * 200 * (i - sr) / sr); })],
    ['bolha (chirp de 300 Hz, ataque de 3 ms) no silêncio', 0, muda(new Float32Array(N), (x) => { const len = 3000; let ph = 0; for (let i = 0; i < len; i++) { const p = i / len; ph += TAU * 300 * (1 + 0.75 * p * p) / sr; x[sr + i] = 0.9 * Math.sin(ph) * Math.sin(Math.PI * Math.pow(p, 0.6)) * (1 - p * 0.5); } })],
    ['seno 100 Hz com corte seco', 1, muda(seno(100), (x) => { for (let i = sr + 111; i < N; i++) x[i] = 0; })],
    ['seno 100 Hz com degrau de ganho 1 → 0,5', 1, muda(seno(100), (x) => { for (let i = sr + 111; i < N; i++) x[i] *= 0.5; })],
    ['seno 200 Hz começando fora do zero', 1, muda(new Float32Array(N), (x) => { for (let i = sr; i < N; i++) x[i] = 0.4 * Math.cos(TAU * 200 * (i - sr) / sr); })],
    ['ruído baixo com uma amostra solta de 0,3', 1, muda(ruido(0.02), (x) => { x[sr] += 0.3; })],
    ['ruído baixo com degrau de 0,06', 1, muda(ruido(0.01), (x) => { for (let i = sr; i < N; i++) x[i] += 0.06; })],
  ];
  return casos.map(([caso, espera, x]) => { const r = estalos(x, sr); return { caso, espera, achou: r.cont, ok: r.cont === espera }; });
}
