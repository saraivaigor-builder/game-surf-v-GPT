// Formatação e vocabulário em português do Brasil. Nada aqui decide regra de jogo: só traduz
// números e ids em texto para o jogador.

/** Inteiro com ponto de milhar: 12480 → "12.480". */
export function int(n) {
  n = Math.round(Number(n) || 0);
  const neg = n < 0;
  let s = String(Math.abs(n));
  let out = '';
  while (s.length > 3) { out = '.' + s.slice(-3) + out; s = s.slice(0, -3); }
  return (neg ? '−' : '') + s + out;
}

/** Decimal com vírgula: (8.667, 2) → "8,67". */
export function dec(n, places = 1) {
  const v = Number(n) || 0;
  return v.toFixed(places).replace('.', ',').replace('-', '−');
}

/** Nota de juiz: sempre duas casas. */
export const nota = (n) => dec(n, 2);

/** Segundos: "3,2 s". */
export const secs = (n) => `${dec(n, 1)} s`;

/** Metros: "1,8 m". */
export const meters = (n) => `${dec(n, 1)} m`;

/** Faixa de tamanho de um pico: [1.5, 2.4, 3.5] → "1,5 a 3,5 m". */
export function sizeRange(heights) {
  if (!heights || !heights.length) return '';
  return `${dec(heights[0], 1)} a ${dec(heights[heights.length - 1], 1)} m`;
}

/** Lado da onda a partir da fração de esquerdas. */
export function sideInfo(leftShare) {
  const s = Number(leftShare);
  if (s >= 0.85) return { text: 'Esquerda', left: 1, right: 0 };
  if (s >= 0.6) return { text: 'Mais esquerdas', left: 1, right: 0.45 };
  if (s <= 0.15) return { text: 'Direita', left: 0, right: 1 };
  if (s <= 0.4) return { text: 'Mais direitas', left: 0.45, right: 1 };
  return { text: 'Os dois lados', left: 1, right: 1 };
}

export const BOTTOMS = {
  areia: 'Fundo de areia', recife: 'Bancada de coral', laje: 'Laje de pedra', 'pedra-e-areia': 'Pedra e areia',
};

/** Os seis medidores 1–5 do pico, na língua do jogador. */
export const BEACH_METERS = [
  { key: 'vel', label: 'Rápida' },
  { key: 'tub', label: 'Tubular' },
  { key: 'pot', label: 'Potente' },
  { key: 'comp', label: 'Longa' },
  { key: 'vari', label: 'Imprevisível' },
  { key: 'dif', label: 'Difícil', tone: 'coral' },
];

export const BOARD_STATS = [
  { key: 'solto', label: 'Solta' },
  { key: 'drive', label: 'Velocidade' },
  { key: 'borda', label: 'Borda' },
  { key: 'pop', label: 'Impulso' },
  { key: 'firmeza', label: 'Firmeza' },
  { key: 'remada', label: 'Remada' },
];

export const SURFER_STATS = [
  { key: 'linha', label: 'Linha' },
  { key: 'borda', label: 'Borda' },
  { key: 'aereo', label: 'Aéreo' },
  { key: 'tubo', label: 'Tubo' },
  { key: 'base', label: 'Equilíbrio' },
];

export const STANCES = {
  regular: { name: 'Regular', note: 'Pé esquerdo na frente' },
  goofy: { name: 'Goofy', note: 'Pé direito na frente' },
};

export const MODES = {
  livre: 'Sessão livre', arcade: 'Arcade', competitivo: 'Competitivo', bateria: 'Bateria',
  campeonato: 'Campeonato', desafio: 'Desafio do dia', treino: 'Treino',
};
export const modeName = (id) => (id ? MODES[id] || String(id) : '');

export const REGION_SHORT = { noronha: 'Noronha', sp: 'São Paulo', rj: 'Rio' };

export const HOUR_NAMES = {
  amanhecer: 'Amanhecer', manha: 'Manhã', 'meio-dia': 'Meio-dia', tarde: 'Tarde', 'por-do-sol': 'Pôr do sol', noite: 'Noite',
};

export const QUALITY_NAMES = { auto: 'Automática', alta: 'Alta', media: 'Média', baixa: 'Baixa' };

/** Rótulo de qualidade de uma manobra (mesmo vocabulário do HUD). */
export function qualityLabel(q) {
  const v = Number(q) || 0;
  if (v >= 0.9) return { text: 'Perfeita', tone: 'agua' };
  if (v >= 0.7) return { text: 'Limpa', tone: 'espuma' };
  if (v >= 0.45) return { text: 'No limite', tone: 'sol' };
  return { text: 'Suja', tone: 'coral' };
}
export const QUALITY_TONES = { Perfeita: 'agua', Limpa: 'espuma', 'No limite': 'sol', Suja: 'coral' };

/** Colocação: 1 → "1º". */
export const place = (n) => `${n}º`;

/** Nome curto de condição a partir da lista de opções recebida. */
export function optionName(list, id) {
  if (!list) return '';
  const o = list.find((x) => x.id === id);
  return o ? o.name : '';
}

/** Comprimento de prancha em polegadas a partir de "5'10\"". */
export function boardInches(size) {
  const m = /(\d+)'\s*(\d+)?/.exec(size || '');
  return m ? Number(m[1]) * 12 + Number(m[2] || 0) : 72;
}

/** Texto do nome de uma praia, venha como objeto ou como string. */
export const beachName = (b) => (b && typeof b === 'object' ? b.name : b || '');
