// Esquema "Borda": relativo à prancha, como um volante.
// Arrasto horizontal = pressão na borda. Para a direita a prancha gira no sentido horário NA TELA,
// para a esquerda no anti-horário, seja qual for o rumo; de volta ao centro ela mantém a linha.
// A distância é a força da curva. O comando sai como "rumo atual girado de bordaLead graus", o que
// exige o estado do surfista. No ar não existe rumo útil: vale o vetor de tela, como no Direção.
// Só o eixo horizontal da tela conta na água, com qualquer câmera: o gesto é "girar o volante", não
// "apontar para onde ir", então não depende de onde a crista aparece.
import { DEG } from '../../core/math.js';
import { DEFAULT_ENV, blank, followCenter, headingOf, pick, shape } from './common.js';
import { rawStick } from './direcao.js';

export const borda = {
  id: 'borda',
  label: 'Borda',
  feedback: 'track',

  down(f) { f.x0 = f.x; f.y0 = f.y; },

  move(f, settings, env) {
    if (f.role !== 'steer') return;
    const limit = env.radius * settings.follow;
    if (env.air) { followCenter(f, limit); return; }
    // Na água só o eixo horizontal conta. O vertical acompanha o dedo para o deslize natural do
    // polegar não contaminar o comando nem sobrar como flip na decolagem.
    const dx = f.x - f.x0;
    if (dx > limit) f.x0 = f.x - limit; else if (dx < -limit) f.x0 = f.x + limit;
    f.y0 = f.y;
  },

  map(touches, state, settings, env = DEFAULT_ENV, out = {}) {
    blank(out);
    out.action = !!pick(touches, 'action');
    const f = pick(touches, 'steer');
    if (!f) return out;
    if (env.air) return rawStick(f, settings, env, out);

    const c = (f.x - f.x0) / env.radius;
    const m = shape(Math.abs(c), settings.deadZone, settings.curve);
    if (m === 0) return out;
    // +1 = horário na tela. No espaço da face (s para a direita quando side = +1) horário é ângulo
    // decrescente; numa direita (side = −1) a tela é espelhada e o sinal inverte. Quem manda é o
    // espelhamento da face NA TELA (env.hand, tirado dos eixos da câmera); sem câmera, o lado da onda.
    const clockwise = (c > 0 ? 1 : -1) * (settings.bordaInvert ? -1 : 1);
    const target = headingOf(state) - (env.hand || env.side) * clockwise * settings.bordaLead * DEG;
    out.steerX = Math.cos(target) * m;
    out.steerY = Math.sin(target) * m;
    return out;
  },
};
