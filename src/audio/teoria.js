// Teoria musical mínima para o sequenciador: nomes de nota, acordes, vozes e escalas.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'F#4' → 66 (C4 = 60). */
export function nota(s) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
  if (!m) throw new Error('nota inválida: ' + s);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}
export function classe(s) {
  const m = /^([A-G])([#b]?)/.exec(s);
  if (!m) throw new Error('classe inválida: ' + s);
  return (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
  7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], add9: [0, 4, 7, 14],
  13: [0, 4, 10, 14, 21], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], dim: [0, 3, 6],
  '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15],
};

const cache = new Map();
/** 'Em7' → { raiz: 4, ints: [0,3,7,10], menor: true, nome } */
export function acorde(sym) {
  let c = cache.get(sym);
  if (c) return c;
  const m = /^([A-G][#b]?)(.*)$/.exec(sym);
  if (!m || !(m[2] in QUAL)) throw new Error('acorde inválido: ' + sym);
  const ints = QUAL[m[2]];
  c = { raiz: classe(m[1]), ints, menor: ints[1] === 3, nome: sym, classes: ints.map((i) => (classe(m[1]) + i) % 12) };
  cache.set(sym, c);
  return c;
}

/**
 * Vozes do acorde em posição fechada em torno de `centro` (cada classe vai para a oitava mais próxima
 * do centro — isso dá condução de vozes suave de graça). n limita a quantidade de notas, priorizando
 * terça, sétima, nona, fundamental e quinta.
 */
export function vozes(sym, centro = 62, n = 3, semRaiz = false) {
  const c = acorde(sym);
  let ints = c.ints.slice();
  if (ints.length > n || semRaiz) {
    const prio = (i) => { const k = i % 12; return k === 3 || k === 4 ? 0 : k === 10 || k === 11 ? 1 : k === 2 || k === 1 || k === 9 ? 2 : k === 0 ? (semRaiz ? 9 : 3) : 4; };
    ints = ints.slice().sort((a, b) => prio(a) - prio(b)).slice(0, n);
  }
  const out = ints.map((i) => {
    const pc = (c.raiz + i) % 12;
    let m = pc + 12 * Math.round((centro - pc) / 12);
    return m;
  });
  return out.sort((a, b) => a - b);
}

/** Grau relativo ao acorde → semitons. R T F S O e números (1, 2, b3, 3, 4, 5, 6, b7, 7, 8, 9). */
export function grau(tok, sym) {
  const c = acorde(sym);
  switch (tok) {
    case 'R': case '1': return 0;
    case 'T': return c.ints[1] === 3 || c.ints[1] === 4 ? c.ints[1] : 4;
    case 'F': case '5': return 7;
    case 'S': { const s = c.ints.find((i) => i === 10 || i === 11); return s != null ? s : (c.menor ? 10 : 9); }
    case 'O': case '8': return 12;
    case '2': return 2; case 'b3': return 3; case '3': return 4; case '4': return 5; case 'b5': return 6;
    case '6': return 9; case 'b7': return 10; case '7': return 11; case '9': return 14;
    case 'b2': return 1; case 'b6': return 8; case 'N': return 19;   // N = quinta acima da oitava
    default: throw new Error('grau inválido: ' + tok);
  }
}

/** Pentatônica do tom (maior ou menor) como classes de altura a partir da tônica. */
export function pentatonica(tom) {
  const menor = /m$/.test(tom);
  const t = classe(tom);
  return (menor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map((i) => (t + i) % 12);
}

/** Escada pentatônica: grau n (0 = tônica na oitava base) → midi. */
export function escada(tom, n, base = 72) {
  const menor = /m$/.test(tom);
  const ints = menor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  const t = classe(tom);
  let b = base - ((base - t) % 12 + 12) % 12;      // tônica em ou abaixo de base
  if (base - b > 6) b += 12;
  const o = Math.floor(n / 5), k = ((n % 5) + 5) % 5;
  return b + ints[k] + 12 * o;
}
