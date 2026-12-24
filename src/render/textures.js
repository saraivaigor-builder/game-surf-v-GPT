// MARÉ ALTA — texturas procedurais (geradas uma vez na inicialização, sem rede).
// Duas texturas 256² repetíveis alimentam todos os shaders:
//   detail: RG = normal de marola (dx, dy), B = altura fBm, A = segundo fBm independente (nuvens, terreno)
//   foam:   R = renda (rede de bolhas, F2−F1 de Worley), G = relevo "couve-flor" (espuma com corpo),
//           BA = gradiente do relevo (para iluminar a espuma)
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

/** Worley periódico: devolve [F1, F2] normalizados pelo tamanho da célula. */
const _w = [0, 0];
function worley(x, y, p, seed) {
  const fx = x * p, fy = y * p;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j;
      const wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p;
      const px = cx + hash2(wx, wy, seed), py = cy + hash2(wx, wy, seed + 101);
      const dx = px - fx, dy = py - fy, d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  }
  _w[0] = Math.sqrt(f1); _w[1] = Math.sqrt(f2);
  return _w;
}

function makeTexture(data) {
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const u8 = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

/** @returns {{detail: THREE.DataTexture, foam: THREE.DataTexture}} */
export function makeNoiseTextures() {
  const N = SIZE, inv = 1 / N;
  // ── detail ──
  const h = new Float32Array(N * N), h2 = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x * inv, v = y * inv;
      // dobra o domínio com um fBm grosso: marolas menos "grade", mais orgânicas
      const wx = (fbm(u, v, 3, 2, 71) - 0.5) * 0.09, wy = (fbm(u, v, 3, 2, 93) - 0.5) * 0.09;
      h[y * N + x] = fbm(u + wx, v + wy, 5, 5, 11, 0.55);
      h2[y * N + x] = fbm(u, v, 4, 5, 301, 0.52);
    }
  }
  const detail = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const xl = h[y * N + ((x + N - 1) % N)], xr = h[y * N + ((x + 1) % N)];
      const yd = h[((y + N - 1) % N) * N + x], yu = h[((y + 1) % N) * N + x];
      const dx = (xr - xl) * 14, dy = (yu - yd) * 14;
      detail[i * 4] = u8(0.5 - dx * 0.5); detail[i * 4 + 1] = u8(0.5 - dy * 0.5);
      detail[i * 4 + 2] = u8((h[i] - 0.5) * 1.9 + 0.5); detail[i * 4 + 3] = u8((h2[i] - 0.5) * 1.9 + 0.5);
    }
  }
  // ── foam ──
  const lace = new Float32Array(N * N), bil = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x * inv, v = y * inv;
      const wx = (fbm(u, v, 4, 3, 5) - 0.5) * 0.12, wy = (fbm(u, v, 4, 3, 9) - 0.5) * 0.12;
      // renda: paredes finas entre bolhas em duas escalas
      let w = worley(u + wx, v + wy, 7, 3);
      const e1 = 1 - Math.min(1, (w[1] - w[0]) / 0.22);
      w = worley(u + wx * 0.6, v + wy * 0.6, 19, 7);
      const e2 = 1 - Math.min(1, (w[1] - w[0]) / 0.3);
      const grain = fbm(u, v, 24, 3, 41);
      lace[y * N + x] = Math.min(1, Math.max(e1 * e1 * 0.9, e2 * e2 * 0.75) * (0.75 + 0.5 * grain));
      // relevo: bolhas arredondadas somadas em três escalas
      let b = 0;
      w = worley(u + wx, v + wy, 5, 21); b += (1 - Math.min(1, w[0] * 1.15)) * 0.55;
      w = worley(u + wx * 0.5, v + wy * 0.5, 11, 27); b += (1 - Math.min(1, w[0] * 1.2)) * 0.3;
      w = worley(u, v, 23, 33); b += (1 - Math.min(1, w[0] * 1.25)) * 0.15;
      bil[y * N + x] = b;
    }
  }
  const foam = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const xl = bil[y * N + ((x + N - 1) % N)], xr = bil[y * N + ((x + 1) % N)];
      const yd = bil[((y + N - 1) % N) * N + x], yu = bil[((y + 1) % N) * N + x];
      foam[i * 4] = u8(lace[i]); foam[i * 4 + 1] = u8(bil[i] * 1.25);
      foam[i * 4 + 2] = u8(0.5 - (xr - xl) * 9); foam[i * 4 + 3] = u8(0.5 - (yu - yd) * 9);
    }
  }
  return { detail: makeTexture(detail), foam: makeTexture(foam) };
}

/** fBm periódico exposto para quem gera geometria (cenário) na CPU. */
export function cpuFbm(x, y, p0 = 4, oct = 4, seed = 1) { return fbm(x - Math.floor(x), y - Math.floor(y), p0, oct, seed); }
