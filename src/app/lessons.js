// Treino interativo: oito lições curtas, cada uma numa onda fixa e fácil. A lição observa a onda
// (estado e eventos da simulação) e avança as dicas sozinha; nada é roteirizado no surfista.
import { BEACH_BY_ID } from '../data/beaches.js';

const KMH = 3.6;
const calm = (over = {}) => ({ size: 'medio', wind: 'sem-vento', tide: 'meia', hour: 'manha', side: 'auto', ...over });


class LessonRun {
  constructor(def) {
    this.def = def;
    this.m = {
      t: 0, faceTime: 0, lineTime: 0, maxSpeed: 0, speedRatio: 0, fam: {}, tricks: 0, launches: 0, landings: 0, cleanLandings: 0,
      tubeTime: 0, tubeClean: 0, floaters: 0, comboMax: 0, wipeouts: 0, ended: false, crouchTime: 0, topReached: 0, bottomReached: 0,
    };
    this.step = 0;
    this.snap = { ...this.m };       // métricas no instante em que o passo atual começou
    this._d = { top: 0, bottom: 0, line: 0, tricks: 0 };
  }
  sample(s, dt) {
    const m = this.m;
    m.t = s.t;
    if (s.phase === 'face') {
      m.faceTime += dt;
      if (s.vel.x > 2 && !s.inFoam) m.lineTime += dt;
      if (s.u > 0.8) m.topReached += dt;
      if (s.u < 0.25) m.bottomReached += dt;
      if (s.crouch > 0.6) m.crouchTime += dt;
    }
    if (s.speed * KMH > m.maxSpeed) m.maxSpeed = s.speed * KMH;
    if (s.tubeDepth > 0) m.tubeTime += dt;
    this._advance();
  }
  onEvent(ev) {
    const m = this.m;
    switch (ev.type) {
      case 'trick': {
        m.tricks++;
        // conta pela família e pelo id (e pelo id sem o sufixo de grab), para as lições pedirem qualquer um
        const keys = new Set([ev.family, ev.id, ev.id && ev.id.replace(/-grab$/, ''), ev.grab || (ev.id && /-grab$/.test(ev.id)) ? 'grab' : null]);
        for (const k of keys) if (k) m.fam[k] = (m.fam[k] || 0) + 1;
        break;
      }
      case 'combo': if (ev.banked !== false && (ev.count || 0) > m.comboMax) m.comboMax = ev.count; break;
      case 'launch': m.launches++; break;
      case 'land': if ((ev.quality ?? 0) > 0) { m.landings++; if (ev.quality >= 0.65) m.cleanLandings++; } break;
      case 'tubeOut': if (ev.clean && (ev.time || 0) > m.tubeClean) m.tubeClean = ev.time; break;
      case 'floaterOut': if (ev.clean !== false) m.floaters++; break;
      case 'wipeout': m.wipeouts++; break;
      case 'end': m.ended = true; break;
      default:
    }
    this._advance();
  }
  _advance() {
    const st = this.def.steps;
    while (this.step < st.length && st[this.step].done(this.m, this._since())) { this.step++; this.snap = { ...this.m }; }
  }
  /** O que aconteceu desde que o passo atual começou (para dicas em sequência: "agora desça"). */
  _since() {
    const d = this._d, m = this.m, s = this.snap;
    d.top = m.topReached - s.topReached; d.bottom = m.bottomReached - s.bottomReached;
    d.line = m.lineTime - s.lineTime; d.tricks = m.tricks - s.tricks;
    return d;
  }
  get complete() { return this.step >= this.def.steps.length; }
  hintIndex() { return this.step; }
  hint() { return this.def.steps[this.step] || null; }
  progress() { return this.step / this.def.steps.length; }
  /** 0 = não cumpriu; 1 = cumpriu; 2 e 3 = cumpriu com folga (critério de cada lição). */
  stars() {
    if (this.step < this.def.steps.length) return 0;
    return 1 + (this.def.star2(this.m) ? 1 : 0) + (this.def.star3(this.m) ? 1 : 0);
  }
}

const has = (m, ...families) => families.reduce((n, f) => n + (m.fam[f] || 0), 0);

/** @type {object[]} */
export const LESSONS = [
  {
    id: 'linha', title: 'A linha', icon: 'linha',
    goalText: 'Desça a onda e siga pela parede, à frente da espuma.',
    beachId: 'macumba', cond: calm(), seed: 1101, boardId: 'funboard',
    steps: [
      { text: 'Arraste o polegar para o lado em que a onda abre.', icon: 'arrastar', done: (m) => m.lineTime > 1.5 },
      { text: 'Solte o dedo: a prancha mantém a linha sozinha.', icon: 'soltar', done: (m) => m.lineTime > 4 },
      { text: 'Fique na parede. A espuma vem atrás de você.', icon: 'parede', done: (m) => m.lineTime > 8 },
    ],
    star2: (m) => m.wipeouts === 0, star3: (m) => m.lineTime > 16,
  },
  {
    id: 'velocidade', title: 'Velocidade', icon: 'velocidade',
    goalText: 'Não existe botão de acelerar: a velocidade vem de subir e descer a face.',
    beachId: 'macumba', cond: calm({ size: 'grande' }), seed: 1202, boardId: 'funboard',
    steps: [
      { text: 'Suba até o terço de cima da onda.', icon: 'subir', done: (m) => m.topReached > 0.25 },
      { text: 'Agora desça: é na descida que a prancha acelera.', icon: 'descer', done: (m) => m.bottomReached > 0.2 && m.topReached > 0.25 },
      { text: 'Repita no ritmo. Suba, desça, suba.', icon: 'ritmo', done: (m) => m.maxSpeed >= 30 },
    ],
    star2: (m) => m.maxSpeed >= 34, star3: (m) => m.maxSpeed >= 38,
  },
  {
    id: 'cavada', title: 'Cavada e batida', icon: 'batida',
    goalText: 'Vire forte na base e acerte o lábio.',
    beachId: 'itamambuca', cond: calm(), seed: 1303, boardId: 'pranchinha',
    steps: [
      { text: 'Desça até a base e arraste forte em direção à crista: é a cavada.', icon: 'cavada', done: (m) => has(m, 'cavada') > 0 },
      { text: 'Suba reto até o lábio e vire de volta lá em cima.', icon: 'batida', done: (m) => has(m, 'batida', 'rasgada', 'snap') > 0 },
      { text: 'De novo: cavada embaixo, manobra em cima.', icon: 'ritmo', done: (m) => has(m, 'batida', 'rasgada', 'snap') > 1 },
    ],
    star2: (m) => has(m, 'batida', 'rasgada', 'snap') >= 3, star3: (m) => m.wipeouts === 0 && has(m, 'batida', 'rasgada', 'snap') >= 4,
  },
  {
    id: 'cutback', title: 'Cutback', icon: 'cutback',
    goalText: 'Fugiu para o ombro? Volte para perto da espuma, onde está a força.',
    beachId: 'macumba', cond: calm({ size: 'grande' }), seed: 1404, boardId: 'fish',
    steps: [
      { text: 'Ganhe velocidade e se afaste da espuma.', icon: 'velocidade', done: (m) => m.lineTime > 3 },
      { text: 'Arraste o polegar para trás, em direção à espuma.', icon: 'cutback', done: (m) => has(m, 'cutback', 'roundhouse') > 0 },
      { text: 'Rebata na espuma e siga a linha de novo.', icon: 'linha', done: (m) => has(m, 'cutback', 'roundhouse') > 1 },
    ],
    star2: (m) => has(m, 'roundhouse') > 0, star3: (m) => m.wipeouts === 0 && has(m, 'cutback', 'roundhouse') >= 3,
  },
  {
    id: 'floater', title: 'Floater', icon: 'floater',
    goalText: 'A seção quebrou na sua frente? Passe por cima dela.',
    beachId: 'conceicao', cond: calm({ wind: 'lateral' }), seed: 1505, boardId: 'pranchinha',
    steps: [
      { text: 'Quando a crista pentear à frente, suba em diagonal, sem virar reto.', icon: 'subir', done: (m) => m.topReached > 0.4 },
      { text: 'Deslize por cima da espuma e desça com ela.', icon: 'floater', done: (m) => has(m, 'floater') > 0 || m.floaters > 0 },
    ],
    star2: (m) => m.wipeouts === 0, star3: (m) => Math.max(m.floaters, has(m, 'floater')) >= 2,
  },
  {
    id: 'tubo', title: 'Tubo', icon: 'tubo',
    goalText: 'Deixe o lábio passar por cima de você e saia do outro lado.',
    beachId: 'bode', cond: calm({ wind: 'terral', tide: 'seca' }), seed: 1606, boardId: 'pranchinha',
    steps: [
      { text: 'Segure um segundo dedo na tela: você agacha e freia.', icon: 'segundo-dedo', done: (m) => m.crouchTime > 0.5 },
      { text: 'Fique no meio da face e espere o lábio te cobrir.', icon: 'tubo', done: (m) => m.tubeTime > 0.6 },
      { text: 'Solte o freio e acompanhe a onda até sair.', icon: 'sair', done: (m) => m.tubeClean >= 1 },
    ],
    star2: (m) => m.tubeClean >= 2, star3: (m) => m.tubeClean >= 3.5,
  },
  {
    id: 'aereo', title: 'Aéreo', icon: 'aereo',
    goalText: 'Velocidade, rampa e coragem. Não existe botão de pular.',
    beachId: 'maresias', cond: calm({ wind: 'maral', size: 'pequeno' }), seed: 1707, boardId: 'pranchinha',
    steps: [
      { text: 'Ganhe velocidade na base.', icon: 'velocidade', done: (m) => m.maxSpeed >= 26 },
      { text: 'Suba em diagonal e saia pelo lábio sem frear.', icon: 'aereo', done: (m) => m.launches > 0 },
      { text: 'No ar, aponte para a face da onda e pouse.', icon: 'pouso', done: (m) => m.landings > 0 },
    ],
    star2: (m) => m.cleanLandings > 0, star3: (m) => has(m, 'air-reverse', 'aereo-360', 'grab') > 0,
  },
  {
    id: 'combo', title: 'Combo', icon: 'combo',
    goalText: 'Ligue as manobras. O combo só vale quando você fecha sem cair.',
    beachId: 'arpoador', cond: calm({ hour: 'por-do-sol' }), seed: 1808, boardId: 'pranchinha',
    steps: [
      { text: 'Faça uma manobra. Os pontos ficam em aberto, lá em cima.', icon: 'batida', done: (m) => m.tricks > 0 },
      { text: 'Emende outra antes de o combo fechar.', icon: 'combo', done: (m) => m.tricks > 1 },
      { text: 'Três no mesmo combo, sem cair.', icon: 'combo', done: (m) => m.comboMax >= 3 },
    ],
    star2: (m) => m.comboMax >= 4, star3: (m) => m.comboMax >= 5 && m.wipeouts === 0,
  },
];

for (const def of LESSONS) {
  def.start = () => new LessonRun(def);
  if (!BEACH_BY_ID[def.beachId]) throw new Error(`lição ${def.id}: praia desconhecida`);
}
/**
 * Primeira onda da vida do jogador, no surfe livre: três dicas que avançam sozinhas e somem para sempre.
 * Não é lição: não troca de praia, não trava nada, a onda vale ponto normalmente.
 */
const FIRST_WAVE_TEXT = {
  // "Crista" e "base" em vez de "cima" e "baixo": em retrato a câmera gira e a face aparece inclinada na tela.
  direcao: ['Arraste o polegar em direção à crista: a prancha sobe a onda.', 'Agora em direção à base: é na descida que ela ganha velocidade.', 'Suba de novo e vire com força lá em cima.'],
  borda: ['Arraste para o lado para inclinar a prancha e subir a onda.', 'Incline para o outro lado e desça: é na descida que ela ganha velocidade.', 'Suba de novo e vire com força lá em cima.'],
  umtoque: ['Segure o dedo na tela: a prancha sobe a onda.', 'Agora solte: é na descida que ela ganha velocidade.', 'Segure de novo até lá em cima e solte.'],
};
const FIRST_WAVE_DONE = [(m, d) => d.top > 0.12, (m, d) => d.bottom > 0.2, (m, d) => d.tricks > 0 || d.top > 0.5];
const FIRST_WAVE_ICON = ['subir', 'descer', 'batida'];

/** Treinador da primeira onda no esquema de controle em uso. */
export function firstWave(scheme) {
  const texts = FIRST_WAVE_TEXT[scheme] || FIRST_WAVE_TEXT.direcao;
  return {
    id: 'primeira-onda', title: 'Primeira onda', icon: 'onda', goalText: 'A onda é sua.',
    steps: texts.map((text, i) => ({ text, icon: FIRST_WAVE_ICON[i], done: FIRST_WAVE_DONE[i] })),
    star2: () => false, star3: () => false,
    start() { return new LessonRun(this); },
  };
}
export const FIRST_WAVE = firstWave('direcao');

export const LESSON_BY_ID = Object.fromEntries(LESSONS.map((l) => [l.id, l]));

/** Lições no formato da interface. */
export function lessonViews(saved) {
  return LESSONS.map((l) => ({ id: l.id, title: l.title, text: l.goalText, icon: l.icon, stars: saved[l.id] || 0, done: (saved[l.id] || 0) > 0 }));
}
