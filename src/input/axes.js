// Eixos da face na TELA: para onde apontam, com a câmera atual, "descer a linha" e "subir a face".
// O esquema Direção interpreta o arrasto nessa base (em geral não ortogonal: em retrato a câmera fica
// na diagonal), para o surfista ir para onde o polegar aponta. Tudo puro: sem DOM, testável em Node.
//
// Convenção: x da tela para a direita, y da tela para CIMA (a mesma de view.faceAxesOnScreen()).
// Uma base é { lx, ly, ux, uy }: dois vetores unitários, `l` = linha, `u` = subir.

/** @typedef {{lx:number, ly:number, ux:number, uy:number}} Axes */

/** |seno| mínimo do ângulo entre os dois eixos (~17°). Abaixo disso a inversa amplifica demais o tremor do dedo. */
export const AXES_MIN_DET = 0.3;

export const makeAxes = () => ({ lx: 1, ly: 0, ux: 0, uy: 1 });

/** Base da câmera lateral: a linha corre na horizontal para o lado `side`; subir a face é para cima. */
export function fixedAxes(side, out) {
  out.lx = side < 0 ? -1 : 1; out.ly = 0; out.ux = 0; out.uy = 1;
  return out;
}

export function copyAxes(to, from) {
  to.lx = from.lx; to.ly = from.ly; to.ux = from.ux; to.uy = from.uy;
  return to;
}

/** Determinante da base: +1 = da linha para "subir" gira-se no sentido anti-horário da tela; −1 = espelhada. */
export const detAxes = (b) => b.lx * b.uy - b.ly * b.ux;

/**
 * Lê a resposta de getAxes() e normaliza os dois vetores (o comprimento é ignorado).
 * @param {{line:{x:number,y:number}, up:{x:number,y:number}}|null|undefined} sample
 * @param {Axes} out
 * @returns {boolean} false = sem resposta, vetor nulo, número inválido ou eixos quase paralelos
 */
export function readAxes(sample, out) {
  if (!sample) return false;
  const l = sample.line, u = sample.up;
  if (!l || !u) return false;
  const ll = Math.hypot(l.x, l.y), ul = Math.hypot(u.x, u.y);
  if (!(ll > 1e-6) || !(ul > 1e-6)) return false;
  const lx = l.x / ll, ly = l.y / ll, ux = u.x / ul, uy = u.y / ul;
  const det = lx * uy - ly * ux;
  if (!(det >= AXES_MIN_DET || det <= -AXES_MIN_DET)) return false;   // também barra NaN e infinito
  out.lx = lx; out.ly = ly; out.ux = ux; out.uy = uy;
  return true;
}

/** Gira (x, y) de `k` × o ângulo até (tx, ty), pelo arco mais curto. Devolve por `out` nas chaves kx/ky. */
function turn(b, kx, ky, tx, ty, k) {
  const x = b[kx], y = b[ky];
  const a = Math.atan2(x * ty - y * tx, x * tx + y * ty) * k;
  const c = Math.cos(a), s = Math.sin(a);
  b[kx] = x * c - y * s; b[ky] = x * s + y * c;
}

/**
 * Leva a base `b` uma fração `k` do caminho até `target` (filtro de 1ª ordem: k = 1 − e^(−dt/τ)).
 * Cada eixo gira pelo arco mais curto, então a base nunca passa por um estado esticado.
 * Se a tela espelhou (o determinante trocou de sinal) não existe caminho suave: assume o alvo de uma vez.
 */
export function followAxes(b, target, k) {
  if (!(k > 0)) return b;
  if (k >= 1 || detAxes(b) * detAxes(target) <= 0) return copyAxes(b, target);
  turn(b, 'lx', 'ly', target.lx, target.ly, k);
  turn(b, 'ux', 'uy', target.ux, target.uy, k);
  const det = detAxes(b);
  if (!(det >= AXES_MIN_DET || det <= -AXES_MIN_DET)) copyAxes(b, target);
  return b;
}

/**
 * Decompõe um vetor de tela na base: (dx, dy) = a·linha + b·subir. `dy` com y para CIMA.
 * @param {Axes} b @param {{a:number, b:number}} out
 */
export function solveAxes(b, dx, dy, out) {
  const det = detAxes(b);
  out.a = (dx * b.uy - dy * b.ux) / det;
  out.b = (b.lx * dy - b.ly * dx) / det;
  return out;
}
