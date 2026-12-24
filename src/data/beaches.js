// Os 14 picos. Números 1–5 vêm de docs/pesquisa/02-picos-brasileiros.md (parte 4): são tradução de
// design feita sobre fontes de busca, não medição. A direção de arte dos cenários saiu de descrições
// em texto; nenhuma foto foi consultada.
//
// Convenções:
//  - leftShare: fração de esquerdas, do ponto de vista do surfista.
//  - x em scenery: −1 = extremo esquerdo, +1 = extremo direito, para quem está na areia olhando o mar.
//  - where: 'mar' (ilhota ou pedra dentro d'água), 'ponta' (costão que fecha o canto da praia),
//    'fundo' (atrás da areia).
import { clamp, lerp } from '../core/math.js';
import { RNG, hashSeed } from '../core/rng.js';

export const REGIONS = [
  { id: 'noronha', name: 'Fernando de Noronha', uf: 'PE', note: 'Ilha oceânica. Água quente, swell de norte no verão.' },
  { id: 'sp', name: 'Litoral Norte de São Paulo', uf: 'SP', note: 'Serra do Mar caindo na areia. Swell de sul no outono e no inverno.' },
  { id: 'rj', name: 'Rio de Janeiro', uf: 'RJ', note: 'Da pedra do Arpoador ao Maracanã do surfe.' },
];

export const HOURS = [
  { id: 'amanhecer', name: 'Amanhecer' },
  { id: 'manha', name: 'Manhã' },
  { id: 'meio-dia', name: 'Meio-dia' },
  { id: 'tarde', name: 'Tarde' },
  { id: 'por-do-sol', name: 'Pôr do sol' },
  { id: 'noite', name: 'Noite' },
];
export const TIDES = [
  { id: 'seca', name: 'Maré seca' },
  { id: 'meia', name: 'Meia maré' },
  { id: 'cheia', name: 'Maré cheia' },
];
export const WINDS = [
  { id: 'terral', name: 'Terral', note: 'Vento da terra: face lisa, lábio segurando.' },
  { id: 'sem-vento', name: 'Sem vento', note: 'Mar de azeite.' },
  { id: 'lateral', name: 'Lateral', note: 'Face mexida, seções irregulares.' },
  { id: 'maral', name: 'Maral', note: 'Vento do mar: onda gorda, desabando e ótima para aéreos.' },
];
export const SIZES = [
  { id: 'pequeno', name: 'Pequeno' },
  { id: 'medio', name: 'Médio' },
  { id: 'grande', name: 'Grande' },
];

const ALL_TIDES = ['seca', 'meia', 'cheia'];
const DAY = ['amanhecer', 'manha', 'meio-dia', 'tarde', 'por-do-sol'];

/** @type {Beach[]} */
export const BEACHES = [
  // ───────────────────────────── Fernando de Noronha ─────────────────────────────
  {
    id: 'cacimba', name: 'Cacimba do Padre', short: 'Cacimba', region: 'noronha',
    tagline: 'Entuba ou é esmagado',
    about: 'A esquerda mais pesada do Brasil quebra curta e quadrada na frente do Morro Dois Irmãos. Não dá tempo de pensar.',
    leftShare: 0.7, heights: [1.5, 2.4, 3.5],
    vel: 5, tub: 5, pot: 5, comp: 2, vari: 4, dif: 5,
    archetype: 'tubo', bottom: 'areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'por-do-sol', bestWind: 'terral',
    scenery: {
      sand: '#f3e2b8', water: { shallow: '#35d3c5', deep: '#0b6fa0', clarity: 0.95 }, coast: 'ilha',
      backdrop: [
        { kind: 'dois-irmaos', where: 'mar', x: -0.72, h: 95 },
        { kind: 'morro', where: 'fundo', x: 0.1, h: 70, w: 0.9, cover: 'mata-seca' },
        { kind: 'costao', where: 'ponta', x: 1, h: 40 },
      ],
      props: [], crowd: 0.15,
    },
  },
  {
    id: 'boldro', name: 'Boldró', short: 'Boldró', region: 'noronha',
    tagline: 'A laje que só acorda na maré seca',
    about: 'Bancada rasa de coral. Tubo para os dois lados, água transparente e nenhum espaço para erro.',
    leftShare: 0.5, heights: [1.0, 1.8, 3.0],
    vel: 5, tub: 5, pot: 4, comp: 3, vari: 2, dif: 5,
    archetype: 'laje', bottom: 'recife', peak: 'pico',
    tides: ['seca'], bestTide: 'seca', hours: DAY, bestHour: 'por-do-sol', bestWind: 'terral',
    scenery: {
      sand: '#efdcae', water: { shallow: '#4be0cf', deep: '#0a6a9c', clarity: 1 }, coast: 'ilha',
      backdrop: [
        { kind: 'dois-irmaos', where: 'mar', x: -0.95, h: 55 },
        { kind: 'falesia', where: 'fundo', x: 0, h: 35, w: 1 },
        { kind: 'forte', where: 'fundo', x: 0.15, h: 8 },
        { kind: 'pico', where: 'fundo', x: 0.8, h: 160 },
      ],
      props: ['recife-exposto'], crowd: 0.05,
    },
  },
  {
    id: 'bode', name: 'Praia do Bode', short: 'Bode', region: 'noronha',
    tagline: 'A direita de régua de Noronha',
    about: 'Menos bruta que a vizinha Cacimba, mais longa e mais perfeita. Uma laje desenhando a mesma linha, série atrás de série.',
    leftShare: 0.35, heights: [1.0, 1.7, 2.5],
    vel: 4, tub: 4, pot: 3, comp: 4, vari: 2, dif: 4,
    archetype: 'laje', bottom: 'laje', peak: 'point',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'manha', bestWind: 'terral',
    scenery: {
      sand: '#f2e0b4', water: { shallow: '#3ad6c8', deep: '#0b6c9e', clarity: 1 }, coast: 'ilha',
      backdrop: [
        { kind: 'pedra', where: 'mar', x: 0.55, h: 14, name: 'Pedra do Bode' },
        { kind: 'dois-irmaos', where: 'mar', x: -0.9, h: 40 },
        { kind: 'morro', where: 'fundo', x: 0, h: 60, w: 1, cover: 'mata-seca' },
      ],
      props: ['piscinas-naturais'], crowd: 0.05,
    },
  },
  {
    id: 'conceicao', name: 'Praia da Conceição', short: 'Conceição', region: 'noronha',
    tagline: 'A porta de entrada da ilha',
    about: 'Beach break amigável aos pés do Morro do Pico. Passou de dois metros e meio, fecha de ponta a ponta.',
    leftShare: 0.5, heights: [0.6, 1.3, 2.4],
    vel: 3, tub: 2, pot: 2, comp: 3, vari: 4, dif: 2,
    archetype: 'beach', bottom: 'areia', peak: 'pico', closesWhenBig: true,
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'manha', bestWind: 'terral',
    scenery: {
      sand: '#f4e4bc', water: { shallow: '#40d4c6', deep: '#0c70a2', clarity: 0.9 }, coast: 'ilha',
      backdrop: [
        { kind: 'pico', where: 'fundo', x: -0.65, h: 190 },
        { kind: 'morro', where: 'fundo', x: 0.4, h: 45, w: 0.8, cover: 'mata-seca' },
        { kind: 'costao', where: 'ponta', x: 1, h: 30 },
      ],
      props: ['guarda-sois'], crowd: 0.35,
    },
  },

  // ───────────────────────────── São Paulo, Litoral Norte ─────────────────────────────
  {
    id: 'maresias', name: 'Maresias', short: 'Maresias', region: 'sp',
    tagline: 'O quintal dos campeões',
    about: 'Picos triangulares, tubo rápido e junção. Beach break de alta performance com a Serra do Mar de plateia.',
    leftShare: 0.5, heights: [1.0, 1.8, 3.0],
    vel: 5, tub: 5, pot: 5, comp: 2, vari: 4, dif: 4,
    archetype: 'tubo', bottom: 'areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'manha', bestWind: 'terral',
    scenery: {
      sand: '#f6efe0', water: { shallow: '#3fb7a3', deep: '#0d5a6e', clarity: 0.6 }, coast: 'mata',
      backdrop: [
        { kind: 'serra', where: 'fundo', x: 0, h: 320, w: 1.4, cover: 'mata-atlantica', mist: 0.4 },
        { kind: 'costao', where: 'ponta', x: 1, h: 60, name: 'Canto do Moreira' },
        { kind: 'costao', where: 'ponta', x: -1, h: 45 },
        { kind: 'ilhota', where: 'mar', x: -0.35, h: 30, far: true },
      ],
      props: ['casas-baixas', 'coqueiros'], crowd: 0.3,
    },
  },
  {
    id: 'itamambuca', name: 'Itamambuca', short: 'Itamambuca', region: 'sp',
    tagline: 'A direita longa da boca do rio',
    about: 'Parede para manobra atrás de manobra, com a mata descendo até a areia. O pico mais constante de Ubatuba.',
    leftShare: 0.35, heights: [0.5, 1.3, 2.5],
    vel: 3, tub: 3, pot: 4, comp: 4, vari: 2, dif: 3,
    archetype: 'parede', bottom: 'areia', peak: 'point',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'amanhecer', bestWind: 'terral',
    scenery: {
      sand: '#eadfc6', water: { shallow: '#4ab59a', deep: '#0e5560', clarity: 0.5 }, coast: 'mata',
      backdrop: [
        { kind: 'serra', where: 'fundo', x: 0, h: 260, w: 1.4, cover: 'mata-atlantica', mist: 0.7 },
        { kind: 'pedra', where: 'ponta', x: 0.95, h: 12 },
        { kind: 'foz-do-rio', where: 'fundo', x: 0.85 },
        { kind: 'costao', where: 'ponta', x: -1, h: 50 },
      ],
      props: [], crowd: 0.15,
    },
  },
  {
    id: 'camburi', name: 'Camburi', short: 'Camburi', region: 'sp',
    tagline: 'Dobra de tamanho em cima da laje',
    about: 'Onda triangular, rápida e cavada no canto da pedra. Quem erra a leitura paga na laje.',
    leftShare: 0.5, heights: [1.2, 1.9, 3.0],
    vel: 5, tub: 4, pot: 4, comp: 2, vari: 4, dif: 4,
    archetype: 'beach', bottom: 'pedra-e-areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'tarde', bestWind: 'terral',
    scenery: {
      sand: '#efe6d0', water: { shallow: '#45b39c', deep: '#0d5868', clarity: 0.55 }, coast: 'mata',
      backdrop: [
        { kind: 'serra', where: 'fundo', x: 0, h: 300, w: 1.4, cover: 'mata-atlantica', mist: 0.3 },
        { kind: 'laje', where: 'mar', x: -0.8, h: 3 },
        { kind: 'costao', where: 'ponta', x: -1, h: 55 },
        { kind: 'costao', where: 'ponta', x: 1, h: 40 },
        { kind: 'foz-do-rio', where: 'fundo', x: 0.7 },
      ],
      props: ['casas-baixas'], crowd: 0.25,
    },
  },
  {
    id: 'felix', name: 'Praia do Félix', short: 'Félix', region: 'sp',
    tagline: 'Tudo ou nada em segundos',
    about: 'Esquerda curta e cavada, de tombo, num anfiteatro de Mata Atlântica. A sombra das árvores chega na areia.',
    leftShare: 0.7, heights: [0.8, 1.4, 2.0],
    vel: 4, tub: 4, pot: 4, comp: 1, vari: 3, dif: 4,
    archetype: 'beach', bottom: 'pedra-e-areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'meio-dia', bestWind: 'terral',
    scenery: {
      sand: '#ece2cb', water: { shallow: '#46b89f', deep: '#0c5a63', clarity: 0.7 }, coast: 'mata',
      backdrop: [
        { kind: 'serra', where: 'fundo', x: 0, h: 220, w: 1.2, cover: 'mata-atlantica', mist: 0.2, near: true },
        { kind: 'costao', where: 'ponta', x: -1, h: 70 },
        { kind: 'costao', where: 'ponta', x: 1, h: 70 },
      ],
      props: ['arvores-na-areia'], crowd: 0.1,
    },
  },
  {
    id: 'praia-grande', name: 'Praia Grande de Ubatuba', short: 'Praia Grande', region: 'sp',
    tagline: 'A praia-escola de Ubatuba',
    about: 'Três picos, onda para todo nível e a orla cheia. O lugar certo para a primeira manobra.',
    leftShare: 0.55, heights: [0.5, 1.0, 1.8],
    vel: 2, tub: 2, pot: 2, comp: 3, vari: 3, dif: 2,
    archetype: 'escola', bottom: 'areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'tarde', bestWind: 'sem-vento',
    scenery: {
      sand: '#efe3c6', water: { shallow: '#52b8a0', deep: '#11606a', clarity: 0.45 }, coast: 'urbana',
      backdrop: [
        { kind: 'serra', where: 'fundo', x: 0, h: 240, w: 1.4, cover: 'mata-atlantica', mist: 0.5, far: true },
        { kind: 'predios', where: 'fundo', x: 0, h: 22, w: 0.9, style: 'baixos' },
        { kind: 'costao', where: 'ponta', x: -1, h: 45 },
        { kind: 'costao', where: 'ponta', x: 1, h: 45 },
      ],
      props: ['quiosques', 'guarda-sois', 'coqueiros'], crowd: 0.7,
    },
  },

  // ───────────────────────────── Rio de Janeiro ─────────────────────────────
  {
    id: 'arpoador', name: 'Arpoador', short: 'Arpoador', region: 'rj',
    tagline: 'A esquerda da pedra',
    about: 'Drop atrás do Pontão, uma seção cheia para carvar e um final rápido e cavado. No pôr do sol, a pedra aplaude.',
    leftShare: 0.9, heights: [0.5, 1.3, 2.5],
    vel: 3, tub: 3, pot: 3, comp: 4, vari: 2, dif: 3,
    archetype: 'parede', bottom: 'areia', peak: 'point',
    // Assinatura do pico: começo cheio, final rápido e buraco.
    script: ['parede', 'parede', 'cheia', 'corrida', 'tubo'],
    tides: ALL_TIDES, bestTide: 'meia', hours: [...DAY, 'noite'], bestHour: 'por-do-sol', bestWind: 'terral',
    scenery: {
      sand: '#f0e4c8', water: { shallow: '#3fae9f', deep: '#0d5273', clarity: 0.5 }, coast: 'urbana',
      backdrop: [
        { kind: 'pedra-arpoador', where: 'ponta', x: -1, h: 22, crowd: true },
        { kind: 'predios', where: 'fundo', x: 0.1, h: 60, w: 1, style: 'orla' },
        { kind: 'dois-irmaos-rio', where: 'fundo', x: 0.85, h: 330, far: true },
        { kind: 'pedra-da-gavea', where: 'fundo', x: 1.05, h: 420, far: true },
      ],
      props: ['refletores', 'coqueiros', 'guarda-sois'], crowd: 0.8,
    },
  },
  {
    id: 'prainha', name: 'Prainha', short: 'Prainha', region: 'rj',
    tagline: 'O anfiteatro da elite carioca',
    about: 'Enseada pequena fechada por dois morros de mata. Ondas fortes e tubulares para os dois lados.',
    leftShare: 0.5, heights: [0.5, 1.6, 3.0],
    vel: 4, tub: 4, pot: 4, comp: 3, vari: 4, dif: 4,
    archetype: 'beach', bottom: 'areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'amanhecer', bestWind: 'terral',
    scenery: {
      sand: '#eee0c2', water: { shallow: '#3fc09a', deep: '#0c5f5c', clarity: 0.65 }, coast: 'mata',
      backdrop: [
        { kind: 'morro', where: 'ponta', x: -1, h: 150, w: 0.6, cover: 'mata-atlantica' },
        { kind: 'morro', where: 'ponta', x: 1, h: 170, w: 0.6, cover: 'mata-atlantica' },
        { kind: 'morro', where: 'fundo', x: 0, h: 110, w: 1, cover: 'mata-atlantica' },
      ],
      props: ['quiosque'], crowd: 0.3,
    },
  },
  {
    id: 'grumari', name: 'Grumari', short: 'Grumari', region: 'rj',
    tagline: 'Selvagem, aberta e sem aviso',
    about: 'Dois quilômetros e meio de areia sem nenhuma construção. Beach break forte, com correnteza e bancos que mudam.',
    leftShare: 0.45, heights: [0.5, 1.6, 3.0],
    vel: 4, tub: 3, pot: 5, comp: 2, vari: 5, dif: 4,
    archetype: 'beach', bottom: 'areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'tarde', bestWind: 'terral',
    scenery: {
      sand: '#e9c9a0', water: { shallow: '#44b596', deep: '#0d5a58', clarity: 0.5 }, coast: 'restinga',
      backdrop: [
        { kind: 'morro', where: 'fundo', x: 0, h: 180, w: 1.4, cover: 'mata-atlantica', mist: 0.3 },
        { kind: 'costao', where: 'ponta', x: -1, h: 80 },
        { kind: 'costao', where: 'ponta', x: 1, h: 60 },
      ],
      props: ['nevoa-salina'], crowd: 0.1,
    },
  },
  {
    id: 'macumba', name: 'Praia da Macumba', short: 'Macumba', region: 'rj',
    tagline: 'O paraíso do longboard',
    about: 'Paredes longas e cheias que não fecham. Tempo de sobra para desenhar a linha que você quiser.',
    leftShare: 0.55, heights: [0.5, 1.1, 2.0],
    vel: 1, tub: 1, pot: 2, comp: 5, vari: 2, dif: 1,
    archetype: 'escola', bottom: 'areia', peak: 'pico',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'tarde', bestWind: 'sem-vento',
    scenery: {
      sand: '#eddcb8', water: { shallow: '#58b39a', deep: '#14605f', clarity: 0.4 }, coast: 'urbana',
      backdrop: [
        { kind: 'pedra', where: 'mar', x: -0.92, h: 55, name: 'Pedra do Pontal' },
        { kind: 'predios', where: 'fundo', x: -0.2, h: 38, w: 0.8, style: 'orla' },
        { kind: 'morro', where: 'fundo', x: 0.8, h: 200, w: 0.7, cover: 'mata-atlantica', far: true },
      ],
      props: ['calcadao', 'coqueiros', 'guarda-sois'], crowd: 0.5,
    },
  },
  {
    id: 'itauna', name: 'Itaúna', short: 'Itaúna', region: 'rj', place: 'Saquarema',
    tagline: 'O Maracanã do surfe',
    about: 'Esquerda longa e poderosa que nasce na laje do Point, alterna seção de tubo com seção de aéreo e termina diante da arquibancada.',
    leftShare: 0.75, heights: [1.0, 2.0, 4.0],
    vel: 4, tub: 4, pot: 5, comp: 5, vari: 3, dif: 5,
    archetype: 'parede', bottom: 'pedra-e-areia', peak: 'point',
    tides: ALL_TIDES, bestTide: 'meia', hours: DAY, bestHour: 'manha', bestWind: 'terral',
    scenery: {
      sand: '#efe2c0', water: { shallow: '#3aa9a6', deep: '#0b4f74', clarity: 0.55 }, coast: 'restinga',
      backdrop: [
        { kind: 'costao', where: 'ponta', x: -1, h: 35, name: 'Point' },
        { kind: 'laje', where: 'mar', x: -0.85, h: 2 },
        { kind: 'morro', where: 'ponta', x: 1.05, h: 45, w: 0.3, cover: 'pedra' },
        { kind: 'igreja', where: 'ponta', x: 1.05, h: 12 },
        { kind: 'predios', where: 'fundo', x: 0.4, h: 14, w: 0.6, style: 'baixos' },
      ],
      props: ['palanque', 'bandeiras'], crowd: 0.9,
    },
  },
];

export const BEACH_BY_ID = Object.fromEntries(BEACHES.map((b) => [b.id, b]));
export const DEFAULT_BEACH = 'arpoador';

// ───────────────────────────── condições → parâmetros de onda ─────────────────────────────

const HOLLOW = [0, 0.12, 0.28, 0.45, 0.62, 0.8];
const PEEL_K = [0, 1.10, 1.24, 1.40, 1.56, 1.72];        // múltiplos da celeridade da onda
const LENGTH = [0, 95, 125, 165, 210, 270];              // m
const POWER = [0, 0.84, 0.92, 1.0, 1.07, 1.14];
const KIND_PEEL = { parede: 1, corrida: 1.36, tubo: 1.06, cheia: 0.56, fechada: 4.5 };   // espelha SECTION_KINDS
const KIND_LEN = { parede: 41, corrida: 32, tubo: 36, cheia: 27, fechada: 12 };
const MIX = {
  tubo: { parede: 2, corrida: 2, tubo: 5, cheia: 0.3, fechada: 0.4 },
  laje: { parede: 2, corrida: 1.5, tubo: 4.5, cheia: 0.3, fechada: 0.2 },
  parede: { parede: 5, corrida: 2, tubo: 1.4, cheia: 1.4, fechada: 0.3 },
  beach: { parede: 3, corrida: 2.4, tubo: 2, cheia: 1.2, fechada: 0.9 },
  escola: { parede: 4, corrida: 0.6, tubo: 0.06, cheia: 3.5, fechada: 0.2 },
};

/**
 * Condições padrão do pico (as "clássicas"), ou sorteadas quando há semente.
 * @returns {Conditions}
 */
export function defaultConditions(beach) {
  return { size: 'medio', wind: beach.bestWind, tide: beach.bestTide, hour: beach.bestHour, side: 'auto' };
}

/** Condições do dia para um pico, iguais para todo mundo (desafio diário, campeonato). */
export function conditionsOfTheDay(beach, seedText) {
  const rng = new RNG(hashSeed(`${beach.id}|${seedText}`));
  return {
    size: rng.weighted({ pequeno: 2, medio: 4, grande: 2 }),
    wind: rng.weighted({ terral: 5, 'sem-vento': 2, lateral: 1.5, maral: 1 }),
    tide: rng.pick(beach.tides),
    hour: rng.pick(beach.hours.filter((h) => h !== 'noite')),
    side: 'auto',
  };
}

/** Altura (m) para o tamanho pedido. */
export function heightFor(beach, size) {
  const [lo, mid, hi] = beach.heights;
  const real = size === 'pequeno' ? lerp(lo, mid, 0.35) : size === 'grande' ? lerp(mid, hi, 0.75) : mid;
  return gameHeight(real);
}

/**
 * Altura real da face (m, do cadastro) → altura no jogo. Onda de 1 m na tela de um telefone vira um degrau:
 * todo jogo de surfe engorda a onda. Aqui a curva é suave (1,0 → 1,4; 1,3 → 1,7; 2,4 → 2,8; 3,5 → 3,6) e
 * preserva a ordem entre as praias; o teto fica dentro da faixa em que a física foi afinada.
 */
// Roteiro de abertura por tipo de pico (a primeira seção é sempre a parede da decolagem).
// Pico de tubo entrega o tubo logo na segunda seção: é a assinatura da praia.
const SCRIPT = {
  tubo: ['parede', 'tubo', 'parede'],
  laje: ['parede', 'tubo', 'parede'],
  escola: ['parede', 'cheia', 'parede'],
};

export function gameHeight(real) { return Math.min(3.6, Math.max(1.0, 1.4 * Math.pow(real, 0.8))); }

/** Sorteia o lado da onda (+1 esquerda, −1 direita) respeitando a escolha do jogador. */
export function pickSide(beach, cond, rng) {
  if (cond.side === 'esquerda' && beach.leftShare > 0.05) return 1;
  if (cond.side === 'direita' && beach.leftShare < 0.95) return -1;
  return rng.chance(beach.leftShare) ? 1 : -1;
}

/**
 * Traduz pico + condições nos parâmetros de `makeWaveSpec`.
 * Vento e maré mexem em quanto a onda cava, corre e fecha — cada combinação joga diferente.
 */
export function waveParams(beach, cond) {
  const height = heightFor(beach, cond.size);
  const c = 3.55 * Math.sqrt(height);
  let hollow = HOLLOW[beach.tub];
  let peelK = PEEL_K[beach.vel];
  let power = POWER[beach.pot];
  const mix = { ...MIX[beach.archetype] };
  mix.fechada += (beach.vari - 1) * 0.28;
  let heightVar = 0.06 + beach.vari * 0.02;
  let steepTime = lerp(2.9, 1.9, (beach.dif - 1) / 4);

  // Maré: seca cava e acelera; cheia engorda e segura.
  if (cond.tide === 'seca') { hollow += 0.08; peelK *= 1.05; mix.tubo *= 1.25; mix.cheia *= 0.6; }
  if (cond.tide === 'cheia') { hollow -= 0.1; peelK *= 0.95; mix.cheia *= 1.6; mix.tubo *= 0.7; }

  // Vento: terral segura o lábio; maral derruba a onda e abre rampa.
  if (cond.wind === 'terral') { hollow += 0.06; mix.tubo *= 1.15; heightVar *= 0.8; }
  if (cond.wind === 'lateral') { hollow -= 0.05; mix.fechada += 0.5; mix.corrida *= 1.2; heightVar *= 1.4; }
  if (cond.wind === 'maral') { hollow -= 0.16; power *= 0.94; mix.cheia *= 1.5; mix.fechada += 0.7; mix.tubo *= 0.45; heightVar *= 1.6; }

  // Tamanho: mar grande corre mais e perdoa menos.
  if (cond.size === 'grande') { peelK *= 1.04; power *= 1.04; steepTime *= 0.94; if (beach.closesWhenBig) mix.fechada += 2.2; }
  if (cond.size === 'pequeno') { peelK *= 0.96; power *= 0.96; hollow -= 0.04; }

  const peel = peelK * c;
  // Comprimento limitado pela duração: uma onda dura de 12 a 40 s, contando as seções lentas e rápidas.
  let wSum = 0, slow = 0;
  for (const k in mix) { wSum += mix[k] * KIND_LEN[k]; slow += mix[k] * KIND_LEN[k] / KIND_PEEL[k]; }
  const eff = peel * wSum / slow;
  const length = clamp(LENGTH[beach.comp], eff * 13, eff * 30) / 1.04;
  return {
    height, hollow: clamp(hollow, 0.03, 0.95), peel, length, power, mix, heightVar, steepTime,
    shoulderAngle: lerp(30, 38, (beach.tub - 1) / 4),
    ending: beach.peak === 'point' ? 'ombro' : undefined,
    otherSide: beach.peak === 'pico' ? 'pico' : 'quebrada',
    script: beach.script || SCRIPT[beach.archetype], maxDuration: 30,
  };
}

/**
 * Corredor de surfe, em coordenadas do cenário (origem na linha d'água, x ao longo da praia, z negativo = mar).
 * A onda corre em x = ±s (até `halfWidth`) enquanto a praia chega: a linha da onda fica entre 48 e 200 m da
 * areia. Dentro do corredor não pode existir nada acima da água — senão o surfista atravessa o morro.
 * @param {object} beach
 * @returns {{halfWidth:number, zNear:number, zFar:number}}
 */
export function surfCorridor(beach) {
  let len = 0;
  for (const size of ['pequeno', 'medio', 'grande']) len = Math.max(len, waveParams(beach, { ...defaultConditions(beach), size }).length);
  return { halfWidth: Math.ceil(len * 1.2 + 90), zNear: -15, zFar: -260 };
}

/**
 * @typedef {object} Conditions
 * @property {'pequeno'|'medio'|'grande'} size
 * @property {'terral'|'sem-vento'|'lateral'|'maral'} wind
 * @property {'seca'|'meia'|'cheia'} tide
 * @property {'amanhecer'|'manha'|'meio-dia'|'tarde'|'por-do-sol'|'noite'} hour
 * @property {'auto'|'esquerda'|'direita'} side
 *
 * @typedef {object} Beach
 * @property {string} id @property {string} name @property {string} short
 * @property {'noronha'|'sp'|'rj'} region @property {string} [place]
 * @property {string} tagline @property {string} about
 * @property {number} leftShare @property {[number,number,number]} heights
 * @property {number} vel @property {number} tub @property {number} pot
 * @property {number} comp @property {number} vari @property {number} dif
 * @property {'tubo'|'laje'|'parede'|'beach'|'escola'} archetype
 * @property {string} bottom @property {'pico'|'point'} peak
 * @property {string[]} tides @property {string[]} hours
 * @property {string} bestTide @property {string} bestHour @property {string} bestWind
 * @property {string[]} [script] @property {boolean} [closesWhenBig]
 * @property {object} scenery
 */
