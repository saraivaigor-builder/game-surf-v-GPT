// Treino interativo: oito lições curtas, cada uma numa onda fixa e fácil. A lição observa a onda
// (estado e eventos da simulação) e avança as dicas sozinha; nada é roteirizado no surfista.
//
// Três regras que os testes de tests/app/lessons.test.js cobrem:
//  1. Lição só conta com COMANDO do jogador. Com a assistência cheia a prancha segura a linha sozinha;
//     por isso o tempo na parede, a altura na face, a velocidade e as manobras só valem enquanto o
//     jogador está no comando (comandou há menos de ENGAGE segundos). Quem não toca na tela não cumpre
//     passo nenhum, não ganha estrela e não ganha XP.
//  2. Cada passo mede o que aconteceu DEPOIS que a dica dele apareceu (deltas desde o início do passo)
//     e fica na tela pelo menos MIN_STEP segundos: dica que pisca não ensina.
//  3. Os textos dependem do esquema de controle em uso (Direção, Borda, Um toque). Os nomes dos gestos
//     são os de docs/GUIA-DE-CONTROLES.md. Use `lessonFor(id, esquema)`.
import { BEACH_BY_ID } from '../data/beaches.js';

const KMH = 3.6;
const calm = (over = {}) => ({ size: 'medio', wind: 'sem-vento', tide: 'meia', hour: 'manha', side: 'auto', ...over });

/** Segundos em que o jogador continua "no comando" depois do último toque (medidas contínuas). */
export const ENGAGE = 1.5;
/** Janela maior para eventos: o pouso de um aéreo chega até uns 2 s depois do último comando. */
export const ENGAGE_EVENT = 3.5;
/** Tempo mínimo de tela de cada dica antes de o passo poder ser dado como cumprido (s de onda). */
export const MIN_STEP = 0.8;

const SCHEMES = ['direcao', 'borda', 'umtoque'];
const TOP = ['batida', 'rasgada', 'snap'];
const SPINS = ['air-reverse', 'aereo-360', 'aereo-540', 'aereo-720'];

/** Medidas contínuas (s) e contadores: tudo o que entra em `desde o início do passo`. */
const COUNTERS = [
  'face', 'line', 'upper', 'lower', 'top', 'bottom', 'action', 'tube',
  'tricks', 'launches', 'landings', 'cleanLandings', 'floaterIns', 'floaters', 'tubeOuts', 'combos3', 'wipeouts',
];

class LessonRun {
  constructor(def) {
    this.def = def;
    const m = { t: 0, cmd: 0, maxSpeed: 0, tubeClean: 0, comboMax: 0, ended: false, fam: {} };
    for (const k of COUNTERS) m[k] = 0;
    /** Medidas da onda inteira (para as estrelas). */
    this.m = m;
    this.step = 0;
    /** Dica extra em exibição depois de a lição estar cumprida (não muda estrelas nem conclusão). */
    this.extra = 0;
    this.clock = 0;                  // s de onda observados pela lição
    this.idle = Infinity;            // s desde o último comando do jogador
    this._d = { maxSpeed: 0, _fam0: {}, _fam: m.fam, fam: famSince };
    for (const k of COUNTERS) this._d[k] = 0;
    this._begin();
  }

  _begin() {
    const d = this._d, m = this.m;
    this.snap = {}; for (const k of COUNTERS) this.snap[k] = m[k];
    d._fam0 = { ...m.fam };
    d.maxSpeed = 0;
    this.stepAt = this.clock;
  }

  /**
   * Chamado a cada passo da simulação.
   * @param {object} s estado do surfista @param {number} dt
   * @param {boolean} cmd o jogador está comandando neste passo (dedo na tela, tecla, controle)
   * @param {boolean} [action] o segundo dedo (ação) está apertado
   */
  sample(s, dt, cmd = false, action = false) {
    const m = this.m;
    m.t = s.t; this.clock += dt;
    if (cmd) { this.idle = 0; m.cmd += dt; } else this.idle += dt;
    if (this.idle < ENGAGE) {
      if (s.phase === 'face') {
        m.face += dt;
        if (s.vel.x > 2 && !s.inFoam) m.line += dt;
        if (s.u > 0.6) m.upper += dt;
        if (s.u < 0.4) m.lower += dt;
        if (s.u > 0.8) m.top += dt;
        if (s.u < 0.25) m.bottom += dt;
        if (action) m.action += dt;
      }
      const kmh = s.speed * KMH;
      if (kmh > m.maxSpeed) m.maxSpeed = kmh;
      if (kmh > this._d.maxSpeed) this._d.maxSpeed = kmh;
      if (s.tubeDepth > 0) m.tube += dt;
    }
    this._advance();
  }

  onEvent(ev) {
    const m = this.m;
    if (ev.type === 'end') m.ended = true;
    if (ev.type === 'wipeout') m.wipeouts++;
    // Sem comando recente, o que a onda fez sozinha não é do jogador.
    if (this.idle < ENGAGE_EVENT) {
      switch (ev.type) {
        case 'trick': {
          m.tricks++;
          // conta pela família e pelo id (e pelo id sem o sufixo de grab), para as lições pedirem qualquer um
          const grab = ev.grab || (ev.id && /-grab$/.test(ev.id));
          const id = ev.id ? ev.id.replace(/-grab$/, '') : null;
          if (ev.family) m.fam[ev.family] = (m.fam[ev.family] || 0) + 1;
          if (ev.id && ev.id !== ev.family) m.fam[ev.id] = (m.fam[ev.id] || 0) + 1;
          if (id && id !== ev.id && id !== ev.family) m.fam[id] = (m.fam[id] || 0) + 1;
          if (grab) m.fam.grab = (m.fam.grab || 0) + 1;
          break;
        }
        case 'combo':
          if (ev.banked !== false) { if ((ev.count || 0) > m.comboMax) m.comboMax = ev.count; if ((ev.count || 0) >= 3) m.combos3++; }
          break;
        case 'launch': m.launches++; break;
        case 'land': if ((ev.quality ?? 0) > 0) { m.landings++; if (ev.quality >= 0.65) m.cleanLandings++; } break;
        case 'tubeOut': if (ev.clean) { if ((ev.time || 0) > m.tubeClean) m.tubeClean = ev.time; if ((ev.time || 0) >= 1) m.tubeOuts++; } break;
        case 'floaterIn': m.floaterIns++; break;
        case 'floaterOut': if (ev.clean !== false) m.floaters++; break;
        default:
      }
    }
    this._advance();
  }

  _advance() {
    const st = this.def.steps, ex = this.def.extras;
    // Um passo por vez, e só depois de a dica ter ficado MIN_STEP na tela.
    if (this.clock - this.stepAt < MIN_STEP) return;
    if (this.step < st.length) {
      if (st[this.step].done(this._since(), this.m)) { this.step++; this._begin(); }
    } else if (ex && this.extra < ex.length) {
      if (ex[this.extra].done(this._since(), this.m)) { this.extra++; this._begin(); }
    }
  }

  /** O que aconteceu desde que a dica atual apareceu (para dicas em sequência: "agora desça"). */
  _since() {
    const d = this._d, m = this.m, s = this.snap;
    for (let i = 0; i < COUNTERS.length; i++) { const k = COUNTERS[i]; d[k] = m[k] - s[k]; }
    return d;
  }

  get complete() { return this.step >= this.def.steps.length; }
  /** Índice da dica em exibição: passos da lição e, depois de cumprida, as dicas extras. */
  hintIndex() { return this.step + this.extra; }
  hint() {
    if (this.step < this.def.steps.length) return this.def.steps[this.step];
    return (this.def.extras && this.def.extras[this.extra]) || null;
  }
  progress() { return Math.min(1, this.step / this.def.steps.length); }
  /** 0 = não cumpriu; 1 = cumpriu; 2 e 3 = cumpriu com folga (critério de cada lição). */
  stars() {
    if (this.step < this.def.steps.length) return 0;
    return 1 + (this.def.star2(this.m) ? 1 : 0) + (this.def.star3(this.m) ? 1 : 0);
  }
}

/** `d.fam('batida', 'snap')`: quantas manobras dessas famílias (ou ids) saíram desde o início do passo. */
function famSince(...names) {
  let n = 0;
  for (const k of names) n += (this._fam[k] || 0) - (this._fam0[k] || 0);
  return n;
}
const has = (m, ...names) => names.reduce((n, f) => n + (m.fam[f] || 0), 0);

/** Texto igual nos três esquemas. */
const all = (text) => ({ direcao: text, borda: text, umtoque: text });

/**
 * Roteiro das seções da onda do floater: uma parede curta para ficar de pé e, logo depois, uma seção
 * que fecha (o aviso "Seção fechando" sai aos ~3 s de onda); depois, parede e fechadeira alternadas,
 * para o jogador ter três ou quatro tentativas na mesma onda. Sem roteiro, a Conceição com vento
 * lateral sorteia quatro paredes seguidas e a lição fica sem seção para passar por cima.
 */
const FLOATER_SCRIPT = ['parede', 'fechada', 'parede', 'fechada', 'parede', 'fechada', 'parede', 'fechada'];

/** @type {object[]} */
export const LESSONS = [
  {
    id: 'linha', title: 'A linha', icon: 'linha',
    goalText: all('Desça a onda e siga pela parede, à frente da espuma.'),
    beachId: 'macumba', cond: calm(), seed: 1101, boardId: 'funboard',
    steps: [
      {
        icon: 'arrastar', done: (d) => d.line > 1.2,
        text: {
          direcao: 'Arraste o polegar no sentido em que a onda corre: a prancha segue a parede.',
          borda: 'Arraste para um lado até o bico apontar para onde a onda corre.',
          umtoque: 'Toque e segure um instante: a prancha sobe e segue a parede.',
        },
      },
      {
        icon: 'parede', done: (d) => d.upper > 0.3 && d.lower > 0.3,
        text: {
          direcao: 'Aponte um pouco para a crista, depois um pouco para a base: ande pelo meio da parede.',
          borda: 'Incline de leve para um lado e para o outro: ande pelo meio da parede.',
          umtoque: 'Segure para subir, solte para descer: ande pelo meio da parede.',
        },
      },
      { icon: 'linha', done: (d) => d.line > 4, text: all('Continue na parede. A espuma vem atrás de você.') },
    ],
    star2: (m) => m.wipeouts === 0, star3: (m) => m.line > 14,
  },
  {
    id: 'velocidade', title: 'Velocidade', icon: 'velocidade',
    goalText: all('Não existe botão de acelerar: a velocidade vem de subir e descer a face.'),
    beachId: 'macumba', cond: calm({ size: 'grande' }), seed: 1202, boardId: 'funboard',
    steps: [
      {
        icon: 'subir', done: (d) => d.top > 0.25,
        text: {
          direcao: 'Arraste em direção à crista e suba até o terço de cima da onda.',
          borda: 'Incline a prancha para a crista e suba até o terço de cima da onda.',
          umtoque: 'Segure o dedo e suba até o terço de cima da onda.',
        },
      },
      {
        icon: 'descer', done: (d) => d.bottom > 0.2,
        text: {
          direcao: 'Agora arraste em direção à base: é na descida que a prancha acelera.',
          borda: 'Agora incline para a base: é na descida que a prancha acelera.',
          umtoque: 'Agora solte: é na descida que a prancha acelera.',
        },
      },
      { icon: 'ritmo', done: (d) => d.top > 0.15 && d.bottom > 0.15 && d.maxSpeed >= 30, text: all('Repita no ritmo: suba, desça, suba. Passe de 30 km/h.') },
    ],
    star2: (m) => m.maxSpeed >= 34, star3: (m) => m.maxSpeed >= 38,
  },
  {
    id: 'cavada', title: 'Cavada e batida', icon: 'batida',
    goalText: all('Vire forte na base e acerte o lábio.'),
    beachId: 'itamambuca', cond: calm(), seed: 1303, boardId: 'pranchinha',
    steps: [
      {
        icon: 'cavada', done: (d) => d.fam('cavada') > 0,
        text: {
          direcao: 'Desça até a base e arraste forte em direção à crista: é a cavada.',
          borda: 'Desça até a base e incline forte a prancha para a crista: é a cavada.',
          umtoque: 'Solte para descer até a base. Lá embaixo, toque e segure firme: é a cavada.',
        },
      },
      {
        icon: 'batida', done: (d) => d.fam(...TOP) > 0,
        text: {
          direcao: 'Suba reto até o lábio e vire de volta lá em cima.',
          borda: 'Suba reto até o lábio e incline para o outro lado lá em cima.',
          umtoque: 'Continue segurando até o lábio e solte lá em cima: a prancha vira de volta.',
        },
      },
      { icon: 'ritmo', done: (d) => d.fam(...TOP) > 0, text: all('De novo: cavada embaixo, manobra em cima.') },
    ],
    star2: (m) => has(m, ...TOP) >= 3, star3: (m) => m.wipeouts === 0 && has(m, ...TOP) >= 4,
  },
  {
    id: 'cutback', title: 'Cutback', icon: 'cutback',
    goalText: all('Fugiu para o ombro? Volte para perto da espuma, onde está a força.'),
    beachId: 'macumba', cond: calm({ size: 'grande' }), seed: 1404, boardId: 'fish',
    steps: [
      {
        icon: 'velocidade', done: (d) => d.line > 3,
        text: {
          direcao: 'Ganhe velocidade e se afaste da espuma.',
          borda: 'Ganhe velocidade e se afaste da espuma.',
          umtoque: 'Segure e solte no ritmo para ganhar velocidade e se afastar da espuma.',
        },
      },
      {
        icon: 'cutback', done: (d) => d.fam('cutback') > 0,
        text: {
          direcao: 'Arraste o polegar de volta, em direção à espuma.',
          borda: 'Incline a prancha até o bico apontar de volta para a espuma.',
          umtoque: 'Dois toques rápidos e segure: a prancha volta para a espuma.',
        },
      },
      {
        icon: 'linha', done: (d) => d.fam('cutback') > 0,
        text: {
          direcao: 'Rebata na espuma, siga a linha e faça mais um.',
          borda: 'Rebata na espuma, siga a linha e faça mais um.',
          umtoque: 'Solte para retomar a linha e faça mais um.',
        },
      },
    ],
    star2: (m) => has(m, 'roundhouse') > 0, star3: (m) => m.wipeouts === 0 && has(m, 'cutback') >= 3,
  },
  {
    id: 'floater', title: 'Floater', icon: 'floater',
    goalText: all('A seção quebrou na sua frente? Passe por cima dela.'),
    beachId: 'conceicao', cond: calm({ wind: 'lateral' }), seed: 1505, boardId: 'pranchinha', script: FLOATER_SCRIPT,
    steps: [
      {
        icon: 'subir', done: (d) => d.floaterIns > 0,
        text: {
          direcao: 'Saiu o aviso "Seção fechando"? Siga em frente e suba em diagonal para cima da espuma, sem virar reto.',
          borda: 'Saiu o aviso "Seção fechando"? Siga em frente e incline de leve para a crista: suba em diagonal para cima da espuma.',
          umtoque: 'Saiu o aviso "Seção fechando"? Segure o dedo de leve e suba em diagonal para cima da espuma.',
        },
      },
      { icon: 'floater', done: (d) => d.floaters > 0 || d.fam('floater') > 0, text: all('Deslize por cima da espuma e desça com ela.') },
    ],
    star2: (m) => m.wipeouts === 0, star3: (m) => Math.max(m.floaters, has(m, 'floater')) >= 2,
  },
  {
    id: 'tubo', title: 'Tubo', icon: 'tubo',
    goalText: all('Deixe o lábio passar por cima de você e saia do outro lado.'),
    beachId: 'bode', cond: calm({ wind: 'terral', tide: 'seca' }), seed: 1606, boardId: 'pranchinha',
    steps: [
      { icon: 'segundo-dedo', done: (d) => d.action > 0.4, text: all('Segure um segundo dedo na tela: você agacha e freia.') },
      { icon: 'tubo', done: (d) => d.tube > 0.6, text: all('Fique no meio da face e espere o lábio te cobrir.') },
      { icon: 'sair', done: (d) => d.tubeOuts > 0, text: all('Solte o segundo dedo e acompanhe a onda até sair.') },
    ],
    star2: (m) => m.tubeClean >= 2, star3: (m) => m.tubeClean >= 3.5,
  },
  {
    id: 'aereo', title: 'Aéreo', icon: 'aereo',
    goalText: all('Velocidade, rampa e coragem. No ar, o segundo dedo agarra a prancha.'),
    beachId: 'maresias', cond: calm({ wind: 'maral', size: 'pequeno' }), seed: 1707, boardId: 'pranchinha',
    steps: [
      { icon: 'velocidade', done: (d) => d.maxSpeed >= 26, text: all('Ganhe velocidade: desça até a base.') },
      {
        icon: 'aereo', done: (d) => d.launches > 0,
        text: {
          direcao: 'Suba em diagonal e saia pelo lábio sem frear.',
          borda: 'Segure o segundo dedo na subida e solte ao chegar no lábio: a prancha decola.',
          umtoque: 'Segure o dedo até o lábio: a prancha decola.',
        },
      },
      {
        icon: 'pouso', done: (d) => d.landings > 0,
        text: {
          direcao: 'No ar, solte o dedo: a prancha para de girar e você pousa de pé.',
          borda: 'No ar, solte o dedo: a prancha para de girar e você pousa de pé.',
          umtoque: 'No ar, não toque em nada: a prancha para de girar e você pousa de pé.',
        },
      },
    ],
    // Depois de cumprida, a onda continua: giro, grab e flip valem estrela, não a conclusão.
    extras: [
      {
        icon: 'aereo', done: (d) => d.fam(...SPINS) > 0,
        text: {
          direcao: 'Agora com giro: no ar, arraste para um lado. Solte antes de pousar.',
          borda: 'Agora com giro: no ar, arraste para um lado. Solte antes de pousar.',
          umtoque: 'Agora com giro: no ar, arraste o dedo para um lado, ou toque de novo e segure. Solte antes de pousar.',
        },
      },
      { icon: 'segundo-dedo', done: (d) => d.fam('grab') > 0, text: all('Grab: no ar, segure o segundo dedo para agarrar a prancha. Solte antes de pousar.') },
      {
        icon: 'aereo', done: (d) => d.fam('backflip') > 0,
        text: {
          direcao: 'Flip: com o segundo dedo na tela, puxe o primeiro para baixo ao sair do lábio. Solte antes de pousar.',
          borda: 'Flip: com o segundo dedo na tela, puxe o primeiro para baixo ao sair do lábio. Solte antes de pousar.',
          umtoque: 'Flip: com o segundo dedo na tela, puxe o primeiro para baixo ao decolar. Solte antes de pousar.',
        },
      },
    ],
    star2: (m) => m.cleanLandings > 0, star3: (m) => has(m, ...SPINS, 'grab', 'backflip') > 0,
  },
  {
    id: 'combo', title: 'Combo', icon: 'combo',
    goalText: all('Ligue as manobras. O combo só vale quando você fecha sem cair.'),
    beachId: 'arpoador', cond: calm({ hour: 'por-do-sol' }), seed: 1808, boardId: 'pranchinha',
    steps: [
      { icon: 'batida', done: (d) => d.tricks > 0, text: all('Faça uma manobra. Os pontos ficam em aberto, lá em cima.') },
      { icon: 'combo', done: (d) => d.tricks > 0, text: all('Emende outra antes de o combo fechar.') },
      { icon: 'combo', done: (d, m) => d.combos3 > 0 || m.comboMax >= 3, text: all('Três no mesmo combo, sem cair.') },
    ],
    star2: (m) => m.comboMax >= 4, star3: (m) => m.comboMax >= 5 && m.wipeouts === 0,
  },
];

const pick = (text, scheme) => (typeof text === 'string' ? text : text[scheme] || text.direcao);

/** Definição com os textos de um esquema já escolhidos (é o que o jogo e a interface usam). */
function resolve(def, scheme) {
  const steps = (list) => (list || []).map((s) => ({ ...s, text: pick(s.text, scheme) }));
  const out = { ...def, scheme, goalText: pick(def.goalText, scheme), steps: steps(def.steps), extras: steps(def.extras) };
  out.start = () => new LessonRun(out);
  return out;
}

const RESOLVED = {};
for (const def of LESSONS) {
  if (!BEACH_BY_ID[def.beachId]) throw new Error(`lição ${def.id}: praia desconhecida`);
  RESOLVED[def.id] = Object.fromEntries(SCHEMES.map((s) => [s, resolve(def, s)]));
}

/** Lição `id` com as dicas no esquema de controle `scheme` (padrão: Direção). Nula se a lição não existe. */
export function lessonFor(id, scheme = 'direcao') {
  const r = RESOLVED[id];
  return r ? r[scheme] || r.direcao : null;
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
const FIRST_WAVE_DONE = [(d) => d.top > 0.12, (d) => d.bottom > 0.2, (d) => d.tricks > 0 || d.top > 0.5];
const FIRST_WAVE_ICON = ['subir', 'descer', 'batida'];

/** Treinador da primeira onda no esquema de controle em uso. */
export function firstWave(scheme) {
  const texts = FIRST_WAVE_TEXT[scheme] || FIRST_WAVE_TEXT.direcao;
  return {
    id: 'primeira-onda', title: 'Primeira onda', icon: 'onda', goalText: 'A onda é sua.',
    steps: texts.map((text, i) => ({ text, icon: FIRST_WAVE_ICON[i], done: FIRST_WAVE_DONE[i] })),
    extras: [],
    star2: () => false, star3: () => false,
    start() { return new LessonRun(this); },
  };
}
export const FIRST_WAVE = firstWave('direcao');

/** Lições no esquema padrão (compatibilidade: quem precisa das dicas certas usa `lessonFor`). */
export const LESSON_BY_ID = Object.fromEntries(LESSONS.map((l) => [l.id, RESOLVED[l.id].direcao]));

/** Lições no formato da interface. */
export function lessonViews(saved, scheme = 'direcao') {
  const s = saved && typeof saved === 'object' ? saved : {};
  return LESSONS.map((l) => ({ id: l.id, title: l.title, text: pick(l.goalText, scheme), icon: l.icon, stars: s[l.id] || 0, done: (s[l.id] || 0) > 0 }));
}
