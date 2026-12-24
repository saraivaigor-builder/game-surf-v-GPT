// MARÉ ALTA — texturas procedurais (sem rede).
// Duas texturas 256² repetíveis alimentam todos os shaders:
//   detail: RG = normal de marola (dx, dy), B = altura fBm, A = segundo fBm independente (nuvens, terreno)
//   foam:   R = renda (rede de bolhas, F2−F1 de Worley), G = relevo "couve-flor" (espuma com corpo),
//           BA = gradiente do relevo (para iluminar a espuma)
//
// Rodada 5 (arranque): os bytes são EXATAMENTE os de antes (tests/render/render-ruido.test.js confere por hash),
// mas custam menos e não precisam mais travar a partida:
//   - barato: os hashes de cada grade (período × semente) são calculados uma vez e consultados em tabela; a conta
//     de interpolação é a mesma, na mesma ordem, então o resultado é idêntico bit a bit;
//   - adiável: `startNoiseTextures()` devolve as duas texturas na hora (ainda vazias) e um trabalho em fatias
//     (`step(ms)`, linha a linha); quem desenha só usa as texturas depois de `done`. `makeNoiseTextures()` continua
//     existindo e faz tudo de uma vez.
import * as THREE from 'three';

const SIZE = 256;

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruído de valor periódico (período `p` células por ladrilho), com interpolação quíntica. */
function valueNoise(x, y, p, seed) {
  const fx = x * p, fy = y * p;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const ux = tx * tx * tx * (tx * (tx * 6 - 15) + 10), uy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
  const x0 = ((ix % p) + p) % p, x1 = (x0 + 1) % p, y0 = ((iy % p) + p) % p, y1 = (y0 + 1) % p;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, p0, oct, seed, gain = 0.5) {
  let s = 0, a = 1, n = 0, p = p0;
  for (let i = 0; i < oct; i++) { s += a * valueNoise(x, y, p, seed + i * 17); n += a; a *= gain; p *= 2; }
  return s / n;
}

// ── as mesmas funções, mais baratas ──
// Os hashes de cada grade (período × semente) saem de tabela e a volta do ladrilho é uma comparação em vez de
// dois restos de divisão. A conta de interpolação é a mesma, na mesma ordem: o resultado é idêntico bit a bit.
// A comparação só vale para −p ≤ índice < 2p; aqui as coordenadas ficam em (−0,06 … 1,06) e p ≥ 3: sobra.

/** Tabela p×p de hash2(x, y, seed). */
function lattice(p, seed) {
  const t = new Float64Array(p * p);
  for (let y = 0; y < p; y++) for (let x = 0; x < p; x++) t[y * p + x] = hash2(x, y, seed);
  return t;
}

/** valueNoise(x, y, p, seed) com T = lattice(p, seed). */
function valueNoiseT(T, p, x, y) {
  const fx = x * p, fy = y * p;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const ux = tx * tx * tx * (tx * (tx * 6 - 15) + 10), uy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
  let x0 = ix | 0, y0 = iy | 0;
  if (x0 < 0) x0 += p; else if (x0 >= p) x0 -= p;
  if (y0 < 0) y0 += p; else if (y0 >= p) y0 -= p;
  const x1 = x0 + 1 === p ? 0 : x0 + 1, r0 = y0 * p, r1 = y0 + 1 === p ? 0 : r0 + p;
  const a = T[r0 + x0], b = T[r0 + x1], c = T[r1 + x0], d = T[r1 + x1];
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * fbm(·, ·, p0, oct, seed, gain) pré-montado. `at(x, y)` vale em qualquer ponto; `row(j, out)` enche `out[i]` com
 * fbm(i/N, j/N): nos pontos da grade a célula e o peso de cada coluna são sempre os mesmos e ficam em tabela.
 */
function makeFbm(p0, oct, seed, gain = 0.5) {
  const N = SIZE, inv = 1 / N, T = [], P = [], X0 = [], X1 = [], UX = [];
  let norm = 0;
  for (let i = 0, p = p0, a = 1; i < oct; i++, p *= 2, a *= gain) {
    T.push(lattice(p, seed + i * 17)); P.push(p); norm += a;
    const x0 = new Int32Array(N), x1 = new Int32Array(N), ux = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      const f = k * inv * p, c = Math.floor(f), t = f - c;
      x0[k] = c % p; x1[k] = (c + 1) % p; ux[k] = t * t * t * (t * (t * 6 - 15) + 10);
    }
    X0.push(x0); X1.push(x1); UX.push(ux);
  }
  return {
    at(x, y) {
      let s = 0, a = 1, n = 0;
      for (let i = 0; i < oct; i++) { s += a * valueNoiseT(T[i], P[i], x, y); n += a; a *= gain; }
      return s / n;
    },
    row(j, out) {
      for (let k = 0; k < N; k++) out[k] = 0;
      for (let i = 0, a = 1; i < oct; i++, a *= gain) {
        const t = T[i], p = P[i], x0 = X0[i], x1 = X1[i], ux = UX[i];
        const r0 = x0[j] * p, r1 = x1[j] * p, uy = ux[j];             // as tabelas valem para os dois eixos
        for (let k = 0; k < N; k++) {
          const A = t[r0 + x0[k]], B = t[r0 + x1[k]], C = t[r1 + x0[k]], D = t[r1 + x1[k]], u = ux[k];
          out[k] += a * (A + (B - A) * u + (C - A) * uy + (A - B - C + D) * u * uy);
        }
      }
      for (let k = 0; k < N; k++) out[k] = out[k] / norm;
    },
  };
}

/** Worley periódico pré-montado: devolve [F1, F2] normalizados pelo tamanho da célula (vetor reutilizado). */
const _w = [0, 0];
function makeWorley(p, seed) {
  const PX = lattice(p, seed), PY = lattice(p, seed + 101);
  return (x, y) => {
    const fx = x * p, fy = y * p;
    const ix = Math.floor(fx) | 0, iy = Math.floor(fy) | 0;
    let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) {
      const cy = iy + j, row = (cy < 0 ? cy + p : cy >= p ? cy - p : cy) * p;
      for (let i = -1; i <= 1; i++) {
        const cx = ix + i, k = row + (cx < 0 ? cx + p : cx >= p ? cx - p : cx);
        const px = cx + PX[k], py = cy + PY[k];
        const dx = px - fx, dy = py - fy, d = dx * dx + dy * dy;
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
    }
    _w[0] = Math.sqrt(f1); _w[1] = Math.sqrt(f2);
    return _w;
  };
}

function makeTexture(data) {
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

const u8 = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
const agora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ── as quatro passagens, uma linha por chamada (funções pequenas: o compilador do navegador as otimiza cedo) ──
// As contas são as da rodada 4 (makeNoiseTextures de então), na mesma ordem.
const N = SIZE, INV = 1 / N, M = N - 1;

/** detail, alturas: h = fBm com o domínio dobrado por um fBm grosso (marolas menos "grade"); h2 = segundo fBm. */
function linhaAlturas(y, T, h, h2) {
  const v = y * INV, o = y * N, ra = T.ra, rb = T.rb, rc = T.rc, fH = T.fH;
  T.fWx.row(y, ra); T.fWy.row(y, rb); T.fH2.row(y, rc);
  for (let x = 0; x < N; x++) {
    const u = x * INV;
    const wx = (ra[x] - 0.5) * 0.09, wy = (rb[x] - 0.5) * 0.09;
    h[o + x] = fH.at(u + wx, v + wy);
    h2[o + x] = rc[x];
  }
}

/** detail, bytes: normal de marola (diferenças centrais) + as duas alturas. */
function linhaDetalhe(y, h, h2, out) {
  const o = y * N, od = ((y + M) & M) * N, ou = ((y + 1) & M) * N;
  for (let x = 0; x < N; x++) {
    const i = o + x;
    const xl = h[o + ((x + M) & M)], xr = h[o + ((x + 1) & M)];
    const yd = h[od + x], yu = h[ou + x];
    const dx = (xr - xl) * 14, dy = (yu - yd) * 14;
    out[i * 4] = u8(0.5 - dx * 0.5); out[i * 4 + 1] = u8(0.5 - dy * 0.5);
    out[i * 4 + 2] = u8((h[i] - 0.5) * 1.9 + 0.5); out[i * 4 + 3] = u8((h2[i] - 0.5) * 1.9 + 0.5);
  }
}

/** foam, campos: renda (paredes finas entre bolhas, duas escalas) e relevo (bolhas arredondadas, três escalas). */
function linhaEspuma(y, T, lace, bil) {
  const v = y * INV, o = y * N, ra = T.ra, rb = T.rb, rc = T.rc, w7 = T.w7, w19 = T.w19, w5 = T.w5, w11 = T.w11, w23 = T.w23;
  T.gWx.row(y, ra); T.gWy.row(y, rb); T.gGrain.row(y, rc);
  for (let x = 0; x < N; x++) {
    const u = x * INV;
    const wx = (ra[x] - 0.5) * 0.12, wy = (rb[x] - 0.5) * 0.12;
    let w = w7(u + wx, v + wy);
    const e1 = 1 - Math.min(1, (w[1] - w[0]) / 0.22);
    w = w19(u + wx * 0.6, v + wy * 0.6);
    const e2 = 1 - Math.min(1, (w[1] - w[0]) / 0.3);
    const grain = rc[x];
    lace[o + x] = Math.min(1, Math.max(e1 * e1 * 0.9, e2 * e2 * 0.75) * (0.75 + 0.5 * grain));
    let b = 0;
    w = w5(u + wx, v + wy); b += (1 - Math.min(1, w[0] * 1.15)) * 0.55;
    w = w11(u + wx * 0.5, v + wy * 0.5); b += (1 - Math.min(1, w[0] * 1.2)) * 0.3;
    w = w23(u, v); b += (1 - Math.min(1, w[0] * 1.25)) * 0.15;
    bil[o + x] = b;
  }
}

/** foam, bytes: renda, relevo e o gradiente do relevo. */
function linhaEspumaBytes(y, lace, bil, out) {
  const o = y * N, od = ((y + M) & M) * N, ou = ((y + 1) & M) * N;
  for (let x = 0; x < N; x++) {
    const i = o + x;
    const xl = bil[o + ((x + M) & M)], xr = bil[o + ((x + 1) & M)];
    const yd = bil[od + x], yu = bil[ou + x];
    out[i * 4] = u8(lace[i]); out[i * 4 + 1] = u8(bil[i] * 1.25);
    out[i * 4 + 2] = u8(0.5 - (xr - xl) * 9); out[i * 4 + 3] = u8(0.5 - (yu - yd) * 9);
  }
}

/**
 * Começa a gerar as duas texturas e devolve já os objetos (mesmos `detail` e `foam` de sempre; os dados chegam
 * depois). O trabalho anda em fatias: `step(ms)` processa linhas até gastar `ms` milissegundos e devolve `true`
 * quando terminou; `finish()` faz o que falta de uma vez. Só no fim as texturas são marcadas para envio à GPU —
 * quem desenha deve esperar `done` (a GameView segura o desenho até lá).
 * @returns {{detail: THREE.DataTexture, foam: THREE.DataTexture, done: boolean, step: (ms?: number) => boolean, finish: () => void}}
 */
export function startNoiseTextures() {
  const detail = new Uint8Array(N * N * 4), foam = new Uint8Array(N * N * 4);
  const job = { detail: makeTexture(detail), foam: makeTexture(foam), done: false, step: null, finish: null };
  let T = null, a = null, b = null, fase = 0, y = 0;
  const linha = () => {
    if (fase === 0) {                                   // tabelas de hash
      T = {
        fWx: makeFbm(3, 2, 71), fWy: makeFbm(3, 2, 93), fH: makeFbm(5, 5, 11, 0.55), fH2: makeFbm(4, 5, 301, 0.52),
        gWx: makeFbm(4, 3, 5), gWy: makeFbm(4, 3, 9), gGrain: makeFbm(24, 3, 41),
        w7: makeWorley(7, 3), w19: makeWorley(19, 7), w5: makeWorley(5, 21), w11: makeWorley(11, 27), w23: makeWorley(23, 33),
        ra: new Float64Array(N), rb: new Float64Array(N), rc: new Float64Array(N),
      };
      a = new Float32Array(N * N); b = new Float32Array(N * N);
      fase = 1; y = 0;
      return;
    }
    if (fase === 1) linhaAlturas(y, T, a, b);
    else if (fase === 2) linhaDetalhe(y, a, b, detail);
    else if (fase === 3) linhaEspuma(y, T, a, b);
    else linhaEspumaBytes(y, a, b, foam);
    if (++y < N) return;
    y = 0;
    if (++fase === 5) {
      T = a = b = null;
      job.detail.needsUpdate = true; job.foam.needsUpdate = true;
      job.done = true;
    }
  };
  job.step = (ms = 6) => {
    if (job.done) return true;
    const fim = agora() + ms;
    do { linha(); } while (!job.done && agora() < fim);
    return job.done;
  };
  job.finish = () => { while (!job.done) linha(); };
  return job;
}

/** As duas texturas, prontas (gera tudo de uma vez). @returns {{detail: THREE.DataTexture, foam: THREE.DataTexture}} */
export function makeNoiseTextures() {
  const job = startNoiseTextures();
  job.finish();
  return { detail: job.detail, foam: job.foam };
}

/** fBm periódico exposto para quem gera geometria (cenário) na CPU. */
export function cpuFbm(x, y, p0 = 4, oct = 4, seed = 1) { return fbm(x - Math.floor(x), y - Math.floor(y), p0, oct, seed); }
