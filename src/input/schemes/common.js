// Peças comuns aos esquemas de controle. Tudo puro: sem DOM, testável em Node.
import { clamp } from '../../core/math.js';

/**
 * Um dedo rastreado pela camada de toque. O papel é decidido no contato e nunca muda.
 * @typedef {object} Finger
 * @property {number|string} id   identificador do Touch (ou 'mouse'/'mouse2')
 * @property {boolean} touch      true = dedo de verdade; false = mouse
 * @property {'steer'|'action'|'extra'} role
 * @property {number} x  @property {number} y     posição atual (px CSS, coordenadas do viewport)
 * @property {number} x0 @property {number} y0    centro flutuante
 * @property {number} sx @property {number} sy    onde o dedo encostou
 * @property {number} t0 início do gesto (ms)     @property {number} t último evento (ms)
 * @property {string} mode     marca do esquema (ex.: 'duplo' no Um toque)
 * @property {boolean} dormant ignorado até dar sinal de vida (depois de freeze ou reset forçado)
 * @property {boolean} stale   segurado através de uma decolagem/pouso (o Um toque exige tocar de novo)
 * @property {boolean} rebase  o viewport mudou: reancorar o centro no próximo movimento
 * @property {import('../axes.js').Axes|null} [axes] eixos da face na tela para este gesto (dedo de
 *           direção, só com getAxes); ausente ou null = câmera lateral
 *
 * Ambiente de um mapeamento.
 * @typedef {object} SchemeEnv
 * @property {1|-1} side  sinal de +s na tela: +1 se "descer a linha" aparece indo para a direita
 * @property {number} now  relógio em ms
 * @property {number} radius  px CSS até o comando máximo (já com a sensibilidade)
 * @property {boolean} air  surfista no ar
 * @property {1|-1} [hand]  espelhamento da face na tela: +1 se, da linha para "subir", gira-se no
 *           sentido anti-horário. Vem dos eixos da câmera; ausente = igual a `side`
 * @property {{left:number, top:number, right:number, bottom:number}} [bounds] retângulo da superfície de
 *           toque no viewport (px CSS); ausente = sem limite conhecido (o curso no ar é sempre o raio inteiro)
 */

/** Raio automático: ~10 mm de curso do polegar no iPhone, um pouco mais no iPad. */
export function autoRadius(w, h) { return clamp(0.165 * Math.min(w, h), 52, 84); }

export function effectiveRadius(settings, w, h) {
  const base = settings.radius > 0 ? settings.radius : autoRadius(w, h);
  return base / settings.sensitivity;
}

/**
 * Zona morta radial + curva de resposta.
 * @param {number} d distância normalizada (1 = raio)
 * @returns {number} intensidade 0..1
 */
export function shape(d, deadZone, curve) {
  if (!(d > deadZone)) return 0;
  const t = Math.min(1, (d - deadZone) / (1 - deadZone));
  return curve === 1 ? t : Math.pow(t, curve);
}

/** Margem da borda da tela em que o centro do dedo já não chega (px CSS). */
export const EDGE = 8;

/**
 * Curso de um gesto NO AR a partir de `from`, na direção de `dir` (+1 = coordenada crescente), num eixo que
 * vai de `lo` a `hi`. O gesto do ar nasce onde o dedo está na decolagem; se dali até a borda da tela não cabe
 * o raio inteiro (polegar apoiado embaixo, no canto), o curso encolhe até caber — senão o comando cheio (o
 * puxão do flip, o giro) ficaria fora do vidro. Nunca menos que metade do raio: colado na borda não há gesto.
 */
export function airReach(radius, from, dir, lo, hi) {
  const room = dir > 0 ? hi - EDGE - from : from - lo - EDGE;
  return room >= radius ? radius : room > radius * 0.5 ? room : radius * 0.5;
}

/** Primeiro dedo ativo com o papel pedido. */
export function pick(touches, role) {
  for (let i = 0; i < touches.length; i++) {
    const f = touches[i];
    if (f.role === role && !f.dormant) return f;
  }
  return null;
}

/** O centro flutuante segue o dedo quando ele passa de `limit` px (inverter sem desfazer o arrasto). */
export function followCenter(f, limit) {
  const dx = f.x - f.x0, dy = f.y - f.y0;
  const d = Math.hypot(dx, dy);
  if (d > limit && d > 0) {
    const k = (d - limit) / d;
    f.x0 += dx * k; f.y0 += dy * k;
  }
}

export const onWater = (phase) => phase === 'drop' || phase === 'face' || phase === 'floater';

/**
 * Rumo do surfista no espaço da face, em radianos: 0 = descendo a linha (+s), +π/2 = subindo reto.
 * Usa `state.heading` se a física publicar; senão deriva do vetor `fwd` (ou `vel`) no referencial da
 * onda. A derivação vale na face surfável e no flat (u ∈ [−1, 1]), onde a tangente "para cima da face"
 * tem y ≥ 0 e z ≤ 0: fwd = a·ts + b·tu ⇒ sinal(b) = sinal(fwd.y − fwd.z).
 */
export function headingOf(state) {
  if (!state) return 0;
  const h = state.heading;
  if (typeof h === 'number' && h === h) return h;
  const v = usable(state.fwd) || usable(state.vel);
  if (!v) return 0;
  const up = Math.hypot(v.y, v.z) * (v.y - v.z < 0 ? -1 : 1);
  return Math.atan2(up, v.x);
}

function usable(v) {
  if (!v || typeof v.x !== 'number') return null;
  const y = v.y || 0, z = v.z || 0;
  return v.x * v.x + y * y + z * z > 1e-8 ? { x: v.x, y, z } : null;
}

/** Ambiente padrão para chamar scheme.map() fora do gerenciador (testes, bots). */
export const DEFAULT_ENV = Object.freeze({ side: 1, now: 0, radius: 64, air: false });

export function blank(out) { out.steerX = 0; out.steerY = 0; out.action = false; return out; }
