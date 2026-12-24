// MARÉ ALTA — cenário: ruído e sorteio determinísticos (o mesmo litoral em toda carga, sem Math.random).
const U32 = 4294967296;

export function hash2(ix, iy, s) {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / U32;
}

/** Ruído de valor (não periódico), 0..1. */
export function ruido(x, y, s = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), tx = x - ix, ty = y - iy;
  const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
  const a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** fBm, 0..1 (média ≈ 0,5). */
export function fbm(x, y, oct = 4, s = 0, g = 0.5) {
  let v = 0, a = 1, n = 0, f = 1;
  for (let i = 0; i < oct; i++) { v += a * ruido(x * f, y * f, s + i * 17); n += a; a *= g; f *= 2.03; }
  return v / n;
}

/** Ruído de crista (espigões e gargantas): 1 na crista, 0 no fundo do vale. */
export function crista(x, y, oct = 3, s = 0) {
  let v = 0, a = 1, n = 0, f = 1;
  for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(2 * ruido(x * f, y * f, s + i * 31) - 1); v += a * r * r; n += a; a *= 0.5; f *= 2.1; }
  return v / n;
}

/** Semente inteira a partir de texto (id da praia). */
export function semente(txt) {
  let h = 2166136261;
  for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Gerador mulberry32: devolve função () → [0,1). */
export function sorteio(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / U32;
  };
  r.entre = (lo, hi) => lo + (hi - lo) * r();
  r.escolhe = (lista) => lista[Math.min(lista.length - 1, Math.floor(r() * lista.length))];
  return r;
}
