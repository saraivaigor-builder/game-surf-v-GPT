// RNG determinístico (mulberry32). Toda aleatoriedade da simulação passa por aqui:
// mesma semente + mesmas entradas = mesma onda, mesmo replay.
export class RNG {
  constructor(seed = 1) { this.s = (seed >>> 0) || 1; }
  next() {
    let t = (this.s += 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  /** Sorteia uma chave de um objeto {chave: peso}. */
  weighted(weights) {
    let total = 0;
    for (const k in weights) total += Math.max(0, weights[k]);
    let r = this.next() * total;
    for (const k in weights) { r -= Math.max(0, weights[k]); if (r <= 0) return k; }
    return Object.keys(weights)[0];
  }
  fork() { return new RNG((this.next() * 0xFFFFFFFF) >>> 0); }
}

/** Hash de string estável (FNV-1a) para derivar sementes de nomes/datas. */
export function hashSeed(str) {
  let h = 0x811C9DC5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
