// Esquema "Direção": analógico absoluto com centro flutuante.
// Tocar em qualquer lugar cria o centro; o vetor do arrasto é PARA ONDE IR na tela; a distância é
// a intensidade. O vetor é decomposto nos eixos da face como a câmera os mostra (f.axes, mantido pelo
// gerenciador a partir de getAxes()): arrastar na direção em que a linha corre na tela = seguir a
// linha; na direção em que a crista aparece = subir a face. Sem f.axes vale a câmera lateral:
// horizontal = ao longo da onda (respeita o lado), para cima = subir a face.
// No ar os eixos são fixos: horizontal = giro, para baixo (borda de baixo do aparelho) = comando de flip
// (o centro é zerado na decolagem). "Inverter vertical" é uma preferência de como subir e descer a face:
// no ar não vale, o flip é sempre para baixo. A física só vira o flip com o segundo dedo (ação) apertado
// no gesto ou com salto carregado; sem isso, puxar para baixo só ajusta a descida.
import { DEFAULT_ENV, airReach, blank, followCenter, pick, shape } from './common.js';

export const direcao = {
  id: 'direcao',
  label: 'Direção',
  feedback: 'stick',

  down(f) { f.x0 = f.x; f.y0 = f.y; },

  move(f, settings, env) { if (f.role === 'steer') followCenter(f, env.radius * settings.follow); },

  /**
   * @param {import('./common.js').Finger[]} touches
   * @param {object|null} state SurferState (não usado: o esquema é absoluto)
   * @param {object} settings
   * @param {import('./common.js').SchemeEnv} [env]
   * @returns {{steerX:number, steerY:number, action:boolean}} comando bruto (o gerenciador quantiza)
   */
  map(touches, state, settings, env = DEFAULT_ENV, out = {}) {
    blank(out);
    out.action = !!pick(touches, 'action');
    const f = pick(touches, 'steer');
    if (!f) return out;
    return rawStick(f, settings, env, out);
  },
};

/**
 * Vetor de tela → comando no espaço da face. Compartilhado com o Borda no ar.
 * A intensidade vem sempre do curso do polegar na tela (igual em todas as direções); a base só decide
 * a direção. Com a base da câmera lateral — (side, 0) e (0, 1) — o resultado é idêntico ao caminho sem base.
 */
export function rawStick(f, settings, env, out) {
  let dx = f.x - f.x0, dy = f.y - f.y0;
  const B = env.air ? env.bounds : null;
  if (B) {
    // No ar, perto de uma borda da tela, o curso para aquele lado encolhe até caber (ver airReach).
    const R = env.radius;
    if (dx !== 0) dx *= R / airReach(R, f.x0, dx, B.left, B.right);
    if (dy !== 0) dy *= R / airReach(R, f.y0, dy, B.top, B.bottom);
  }
  const d = Math.hypot(dx, dy);
  if (!(d > 0)) return out;
  const m = shape(d / env.radius, settings.deadZone, settings.curve);
  if (m === 0) return out;
  const inv = settings.invertY && !env.air ? -1 : 1;
  const b = f.axes;
  if (!b) {                                   // câmera lateral
    const k = m / d;
    out.steerX = env.side * dx * k;
    out.steerY = -inv * dy * k;
    return out;
  }
  // arrasto = a·linha + c·subir, com o y da tela para cima (dy do DOM cresce para baixo)
  const det = b.lx * b.uy - b.ly * b.ux;
  const a = (dx * b.uy + dy * b.ux) / det;
  const c = -(b.lx * dy + b.ly * dx) / det;
  const n = Math.hypot(a, c);
  if (!(n > 0)) return out;
  const k = m / n;
  out.steerX = a * k;
  out.steerY = inv * c * k;
  return out;
}
