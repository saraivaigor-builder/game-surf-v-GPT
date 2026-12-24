// Esquema "Um toque" (Alto's Odyssey, Tiny Wings, Go Surf): um dedo, sem arrasto na água.
//   segurar            = subir a face        soltar = descer
//   toque duplo e segura = cutback (volta para a espuma enquanto segura; soltar retoma a linha)
//   segundo dedo       = ação (agachar/travar/carregar; grab no ar) — opcional
//   no ar: tocar e segurar = girar; soltar = parar a rotação para pousar
//          arrastar para o lado = escolher o sentido do giro
//          puxar o dedo para baixo (borda de baixo do aparelho) = comando de flip. A física só vira o
//          flip com o segundo dedo apertado no gesto ou com salto carregado; sem isso o puxão só ajusta
//          a descida. (Um toque duplo não caberia na janela de comando do flip, no começo do voo.)
// "Inverter vertical" não existe aqui: não há arrasto vertical na água, e no ar o flip é sempre para baixo.
// A direção ao longo da onda é automática (sempre +s, menos no cutback). A única dimensão analógica
// de um toque é o tempo: a intensidade nasce em toqueStart no mesmo quadro do contato e chega a 1 em
// toqueRamp segundos. Toque curto = bombada leve; segurar = curva no limite.
// Solto, este esquema NÃO devolve (0, 0): ele desce a face. Só fica neutro fora da água (no ar, na
// queda, sem partida) e na linha de descanso (toqueRestAfter segundos sem toque: sobe ao meio da face
// e entrega ao neutro do simulador). Por isso o app precisa de setEnabled(false) fora da onda.
import { DEG, TAU, clamp, lerp, smooth } from '../../core/math.js';
import { DEFAULT_ENV, airReach, blank, headingOf, onWater, pick } from './common.js';

const FLOOR_UP = 10 * DEG;     // no pé da onda a descida vira uma linha levemente para cima
const CUT_FINAL = Math.PI + 12 * DEG;   // alvo do cutback: para trás (−s), um pouco para baixo
const CUT_LEAD = 100 * DEG;    // quanto à frente do bico o alvo gira durante o cutback
const REST_UP = 30 * DEG;      // subida de volta para a linha de descanso
const REST_PRESS = 0.7;        // intensidade dessa subida
const REST_EASE = 0.6;         // s para a subida de descanso ganhar força (sem tranco)
const REST_HYST = 0.14;        // folga de u antes de voltar a subir (o neutro do simulador oscila um pouco)
const AIR_DRAG = 0.45;          // fração do raio que o dedo precisa andar no ar para virar flip/sentido

export function createUmToque() {
  let lastUp = -1e12;          // ms do último levantar do dedo de direção
  let lastDur = 1e12;          // s que o último toque durou
  let resting = false;         // na linha de descanso: saída neutra, o simulador mantém a altura

  const ramp = (settings, t) => {
    if (!(settings.toqueRamp > 0)) return 1;
    return settings.toqueStart + (1 - settings.toqueStart) * clamp(t / settings.toqueRamp, 0, 1);
  };

  return {
    id: 'umtoque',
    label: 'Um toque',
    feedback: 'dot',

    down(f, settings) {
      f.x0 = f.x; f.y0 = f.y;
      if (f.role !== 'steer') return;
      const gap = (f.t0 - lastUp) / 1000;
      f.mode = gap >= 0 && gap <= settings.toqueDouble && lastDur <= settings.toqueTap ? 'duplo' : '';
    },

    move() {},

    up(f, settings, env, cancelled) {
      if (f.role !== 'steer' || f.dormant) return;
      lastUp = env.now;
      lastDur = cancelled ? 1e12 : (env.now - f.t0) / 1000;   // toque cancelado não arma o toque duplo
    },

    reset() { lastUp = -1e12; lastDur = 1e12; resting = false; },

    map(touches, state, settings, env = DEFAULT_ENV, out = {}) {
      blank(out);
      out.action = !!pick(touches, 'action');
      if (!state) return out;
      const f = pick(touches, 'steer');
      const held = !!f && !f.stale;

      if (state.phase === 'air') {
        if (!f) return out;
        // O arrasto conta a partir de onde o dedo estava na decolagem (o gerenciador reancora) ou
        // de onde encostou, se o toque nasceu no ar. Perto de uma borda da tela o curso encolhe (airReach).
        const dx = f.x - f.x0, pull = f.y - f.y0;
        const B = env.bounds, R = env.radius;
        const limY = (B ? airReach(R, f.y0, 1, B.top, B.bottom) : R) * AIR_DRAG;
        const limX = (B && dx !== 0 ? airReach(R, f.x0, dx, B.left, B.right) : R) * AIR_DRAG;
        if (pull > limY && pull * limX >= Math.abs(dx) * limY) out.steerY = -1;   // puxar para baixo: comando de flip
        else if (Math.abs(dx) > limX) out.steerX = env.side * (dx > 0 ? 1 : -1);  // sentido escolhido
        else if (held) out.steerX = settings.toqueAirSpin;                       // só segurar: giro padrão
        return out;
      }
      if (!onWater(state.phase)) return out;

      if (held) {
        const m = ramp(settings, (env.now - f.t0) / 1000);
        let a = settings.toqueUp * DEG;
        if (f.mode === 'duplo') {
          // Cutback: gira no sentido do top turn (passando por "para baixo") até apontar para a espuma.
          const h = headingOf(state);
          let rest = (h - CUT_FINAL) % TAU;
          if (rest < 0) rest += TAU;
          if (rest > TAU - 0.6) rest = 0;                    // passou um pouco do alvo: já chegou
          a = rest <= CUT_LEAD ? CUT_FINAL : h - CUT_LEAD;
        }
        out.steerX = Math.cos(a) * m;
        out.steerY = Math.sin(a) * m;
        return out;
      }

      // Solto: desce. Perto do pé da onda a descida amacia até virar linha reta, para não afundar no flat.
      const u = typeof state.u === 'number' && state.u === state.u ? state.u : 1;
      const since = (env.now - lastUp) / 1000;
      const after = settings.toqueRestAfter;
      if (settings.toqueRest > settings.toqueLow && since >= after) {
        // Descanso: ninguém toca há um tempo. Sobe de volta até o meio da face e entrega ao neutro do
        // simulador (que mantém a linha). Quem não toca fica igual ao jogador parado dos outros
        // esquemas, em vez de ser engolido pela espuma lá embaixo; quem está bombando toca de novo
        // antes disso e continua com a face inteira.
        if (u >= settings.toqueRest) resting = true;
        else if (u < settings.toqueRest - REST_HYST) resting = false;
        if (resting) return out;
        const e = smooth(after, after + REST_EASE, since);
        const a = lerp(FLOOR_UP, REST_UP, e), m = lerp(0.5, REST_PRESS, e);
        out.steerX = Math.cos(a) * m;
        out.steerY = Math.sin(a) * m;
        return out;
      }
      resting = false;
      const k = smooth(settings.toqueLow, settings.toqueLow + settings.toqueBand, u);
      const a = lerp(FLOOR_UP, -settings.toqueDown * DEG, k);
      const m = lerp(0.5, ramp(settings, since), k);
      out.steerX = Math.cos(a) * m;
      out.steerY = Math.sin(a) * m;
      return out;
    },
  };
}
