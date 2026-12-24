// Intent: o que os controles entregam à simulação (docs/ARQUITETURA.md, seção 6).
// steerX/steerY saem em passos de 1/127 para o replay reproduzir a partida bit a bit.

/** @typedef {{ steerX:number, steerY:number, action:boolean }} Intent */

export const STEER_STEPS = 127;
const LIMIT2 = STEER_STEPS * STEER_STEPS;

/** @returns {Intent} */
export function makeIntent() { return { steerX: 0, steerY: 0, action: false }; }

/** @param {Intent} out */
export function neutral(out) { out.steerX = 0; out.steerY = 0; out.action = false; return out; }

function toSteps(v) {
  if (!(v === v)) return 0;                         // NaN vira neutro
  const c = v < -1 ? -1 : v > 1 ? 1 : v;
  return Math.round(c * STEER_STEPS) || 0;          // "|| 0" elimina o −0
}

/**
 * Quantiza um comando bruto. Garante: cada eixo em [−1, 1], múltiplo exato de 1/127, e módulo ≤ 1
 * (o arredondamento nunca empurra o vetor para fora do círculo unitário).
 * @param {Intent} out
 */
export function quantize(out, x, y, action) {
  let qx = toSteps(x), qy = toSteps(y);
  while (qx * qx + qy * qy > LIMIT2) {
    if (Math.abs(qx) >= Math.abs(qy)) qx -= Math.sign(qx); else qy -= Math.sign(qy);
  }
  out.steerX = qx / STEER_STEPS;
  out.steerY = qy / STEER_STEPS;
  out.action = !!action;
  return out;
}

/** Intent → inteiro de 17 bits (para gravar replays compactos). */
export function packIntent(i) {
  const qx = Math.round(i.steerX * STEER_STEPS) + STEER_STEPS;
  const qy = Math.round(i.steerY * STEER_STEPS) + STEER_STEPS;
  return qx | (qy << 8) | (i.action ? 1 << 16 : 0);
}

/** @param {number} n @param {Intent} [out] */
export function unpackIntent(n, out = makeIntent()) {
  out.steerX = (((n & 0xff) - STEER_STEPS) / STEER_STEPS) || 0;
  out.steerY = ((((n >> 8) & 0xff) - STEER_STEPS) / STEER_STEPS) || 0;
  out.action = !!(n & (1 << 16));
  return out;
}
