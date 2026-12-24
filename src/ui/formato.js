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

/** Rótulo de qualidade de uma manobra: mesmo vocabulário e mesmos cortes do HUD (src/app/tracker.js, 0,90 / 0,65 / 0,40). */
export function qualityLabel(q) {
  const v = Number(q) || 0;
  if (v >= 0.9) return { text: 'Perfeita', tone: 'agua' };
  if (v >= 0.65) return { text: 'Limpa', tone: 'espuma' };
  if (v >= 0.4) return { text: 'No limite', tone: 'sol' };
  return { text: 'Suja', tone: 'coral' };
}
export const QUALITY_TONES = { Perfeita: 'agua', Limpa: 'espuma', 'No limite': 'sol', Suja: 'coral' };

/** Colocação: 1 → "1º". */
export const place = (n) => `${n}º`;

/** Contagem com a palavra no número certo: (1, 'manobra') → "1 manobra"; (0, 'ponto') → "0 pontos"; (1.234, 'ponto') → "1.234 pontos". */
export function quanto(n, um, muitos = `${um}s`) {
  const v = Math.round(Number(n) || 0);
  return `${int(v)} ${v === 1 || v === -1 ? um : muitos}`;
}

/** "Falta 1 onda." / "Faltam 3 ondas." */
export const faltam = (n) => (n === 1 ? 'Falta 1 onda.' : `Faltam ${quanto(n, 'onda')}.`);

/**
 * Leitura da bateria para o jogador: onde ele está no placar agora. A interface não decide regra: lê o que o app
 * manda e escolhe o estado visual e a frase.
 *
 * O app manda (docs/UI-CONTRATO.md, HeatView): `ahead` (está na zona de classificação), `need` (nota que falta na
 * próxima onda; nulo SÓ para quem está na zona; pode passar de 10), `canTurn` (ainda dá para virar), `needSum` (soma
 * que duas ondas precisam dar quando uma só não basta), `missing` (quanto faltou no total) e os textos prontos
 * `statusText`, `wavesText`. Com um HeatView antigo (sem `ahead`), a zona é deduzida do placar: `need` nulo de quem
 * não é líder só vale como "classificando" se a diferença para o surfista de cima coubesse numa onda.
 *
 * estado, bateria em andamento: 'inicio' ninguém surfou · 'frente' lidera · 'zona' classificando sem liderar ·
 * 'empate' mesma soma de um rival que importa · 'atras' fora da zona, uma onda vira · 'longe' uma onda não vira.
 * Encerrada: 'venceu' · 'avancou' · 'eliminado' · 'fim' (sem informação de avanço).
 */
export function heatRead(heat) {
  const me = (heat && heat.me) || {};
  const rivals = (heat && heat.rivals) || [];
  const pos = (heat && heat.placing) || me.pos || 1;
  const total = Number(me.total) || 0;
  const left = (heat && heat.wavesLeft) || 0;
  const out = { estado: 'frente', tom: 'agua', rotulo: 'Na frente', pos, need: null, needSum: null, missing: 0, rival: '', ganha: false, left, ultima: false };
  if (!heat) return out;
  const set = (estado, tom, rotulo) => { out.estado = estado; out.tom = tom; out.rotulo = rotulo; return out; };
  if (heat.missing > 0) out.missing = heat.missing;
  if (heat.finished) {
    if (heat.advanced === true) return pos === 1 ? set('venceu', 'agua', 'Vitória') : set('avancou', 'agua', 'Classificado');
    return heat.advanced === false ? set('eliminado', 'coral', 'Eliminado') : set('fim', 'espuma', 'Encerrada');
  }
  out.ultima = left === 1;
  const need = typeof heat.need === 'number' && heat.need > 0 ? heat.need : null;
  const top = rivals.reduce((m, r) => Math.max(m, Number(r.total) || 0), 0);
  if (!(me.waves || []).length && top === 0 && total === 0) return set('inicio', 'espuma', 'Placar zerado');

  let inZone;
  if (typeof heat.ahead === 'boolean') inZone = heat.ahead;
  else if (need != null) inZone = false;
  else if (pos <= 1) inZone = true;
  else if (pos > rivals.length) inZone = false;                    // último: sempre fora
  else {
    const above = rivals.map((r) => Number(r.total) || 0).sort((a, b) => b - a)[pos - 2] ?? top;
    inZone = above - (Number((me.best || [])[0]) || 0) + 0.01 <= 10;
  }

  // Empate que importa: dentro da zona, com qualquer rival de mesma soma; fora dela, só quando o empate é com quem
  // segura a vaga (aí a nota que falta é a que supera a segunda melhor onda do jogador, por um centésimo).
  const second = Number((me.best || [])[1]) || 0;
  const tied = rivals.find((r) => Math.abs((Number(r.total) || 0) - total) < 0.005);
  if (tied && (inZone || (need != null && Math.abs(need - (second + 0.01)) < 0.006))) {
    out.rival = tied.name || '';
    out.need = inZone ? null : need;
    out.ganha = inZone && tied.pos != null && pos < tied.pos;      // leva no desempate (melhor onda)
    return set('empate', 'espuma', 'Empate');
  }
  if (inZone) return pos <= 1 ? set('frente', 'agua', 'Na frente') : set('zona', 'agua', 'Classificando');
  const canTurn = typeof heat.canTurn === 'boolean' ? heat.canTurn : need != null && need <= 10;
  if (need != null && need <= 10 && canTurn) { out.need = need; return set('atras', 'sol', 'Atrás'); }
  if (canTurn && heat.needSum > 0) out.needSum = heat.needSum;
  return set('longe', 'coral', out.needSum != null ? 'Atrás' : 'Sem virada');
}

/** A bateria numa frase (linha do resultado). Com HeatView novo, o texto é o do app; senão, sai da leitura. */
export function heatLine(heat, r = heatRead(heat)) {
  if (heat && typeof heat.statusText === 'string' && heat.statusText) {
    const resto = typeof heat.wavesText === 'string' ? heat.wavesText : heat.finished ? 'Bateria encerrada.' : faltam(r.left);
    return heat.finished ? `${resto} ${heat.statusText}` : `${heat.statusText} ${resto}`;
  }
  const resto = faltam(r.left);
  switch (r.estado) {
    case 'venceu': return 'Bateria encerrada. Você venceu.';
    case 'avancou': return `Bateria encerrada. Você avançou em ${place(r.pos)}.`;
    case 'eliminado': return `Bateria encerrada. Você ficou em ${place(r.pos)}.`;
    case 'fim': return 'Bateria encerrada.';
    case 'inicio': return `Placar zerado. ${resto}`;
    case 'frente': return `Você está na frente. ${resto}`;
    case 'zona': return `Você está em ${place(r.pos)}, classificando. ${resto}`;
    case 'empate': return `Empate com ${r.rival || 'um rival'}${r.need != null ? `: precisa de ${nota(r.need)} para desempatar` : r.ganha ? ': você leva pela melhor onda' : ''}. ${resto}`;
    case 'atras': return `Precisa de ${nota(r.need)} para virar. ${resto}`;
    default: return r.needSum != null ? `Uma onda não basta: precisa de duas somando ${nota(r.needSum)}. ${resto}` : `Não dá mais para virar esta bateria. ${resto}`;
  }
}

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
