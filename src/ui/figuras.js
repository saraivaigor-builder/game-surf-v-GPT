// Figuras do quiver: silhueta das pranchas vistas de cima e pictograma dos surfistas.
// Mesmo espírito dos ícones: formas simples, sem rosto, sem textura. Sem ids (dá para repetir à vontade).
import { boardInches } from './formato.js';

const r = (n) => Math.round(n * 10) / 10;

// Contorno de meia prancha (lado direito), do bico (y = 0) à rabeta (y = L), com meia largura hw.
const OUTLINES = {
  shortboard: (hw, L) => `C${r(hw * 0.5)} ${r(L * 0.07)} ${r(hw)} ${r(L * 0.27)} ${r(hw)} ${r(L * 0.5)}C${r(hw)} ${r(L * 0.74)} ${r(hw * 0.74)} ${r(L * 0.94)} ${r(hw * 0.36)} ${r(L)}`,
  fish: (hw, L) => `C${r(hw * 0.62)} ${r(L * 0.05)} ${r(hw)} ${r(L * 0.22)} ${r(hw)} ${r(L * 0.44)}C${r(hw)} ${r(L * 0.72)} ${r(hw * 0.9)} ${r(L * 0.9)} ${r(hw * 0.62)} ${r(L)}L0 ${r(L * 0.86)}`,
  funboard: (hw, L) => `C${r(hw * 0.66)} 0 ${r(hw)} ${r(L * 0.15)} ${r(hw)} ${r(L * 0.45)}C${r(hw)} ${r(L * 0.76)} ${r(hw * 0.82)} ${r(L * 0.96)} ${r(hw * 0.4)} ${r(L)}`,
  longboard: (hw, L) => `C${r(hw * 0.72)} 0 ${r(hw)} ${r(L * 0.1)} ${r(hw)} ${r(L * 0.38)}C${r(hw)} ${r(L * 0.76)} ${r(hw * 0.9)} ${r(L * 0.95)} ${r(hw * 0.56)} ${r(L)}`,
  gun: (hw, L) => `C${r(hw * 0.34)} ${r(L * 0.1)} ${r(hw)} ${r(L * 0.3)} ${r(hw)} ${r(L * 0.47)}C${r(hw)} ${r(L * 0.72)} ${r(hw * 0.56)} ${r(L * 0.92)} 0 ${r(L)}`,
};
const WIDTH_IN = { shortboard: 18.6, fish: 20.6, funboard: 21.6, longboard: 22.8, gun: 18.8 };
const FINS = { shortboard: 3, fish: 2, funboard: 1, longboard: 1, gun: 3 };

function outline(model, hw, L) {
  const right = (OUTLINES[model] || OUTLINES.shortboard)(hw, L);
  // espelha: refaz o lado esquerdo trocando o sinal de x (os comandos são absolutos e simétricos)
  const nums = right.match(/[CL]|-?[\d.]+/g);
  const segs = [];
  for (let i = 0; i < nums.length;) {
    const c = nums[i++]; const n = c === 'C' ? 3 : 1; const pts = [];
    for (let k = 0; k < n; k++) pts.push([+nums[i++], +nums[i++]]);
    segs.push([c, pts]);
  }
  let left = '';
  let prev = segs[segs.length - 1][1][segs[segs.length - 1][1].length - 1];
  for (let s = segs.length - 1; s >= 0; s--) {
    const [c, pts] = segs[s];
    const start = s > 0 ? segs[s - 1][1][segs[s - 1][1].length - 1] : [0, 0];
    if (c === 'C') left += `C${r(-pts[1][0])} ${pts[1][1]} ${r(-pts[0][0])} ${pts[0][1]} ${r(-start[0])} ${start[1]}`;
    else left += `L${r(-start[0])} ${start[1]}`;
    prev = start;
  }
  void prev;
  const end = segs[segs.length - 1][1][segs[segs.length - 1][1].length - 1];
  return `M0 0${right}${end[0] === 0 ? '' : `L${r(-end[0])} ${end[1]}`}${left}Z`;
}

/**
 * Prancha vista de cima, bico para cima. A altura do desenho é proporcional ao tamanho real.
 * @param {object} board  objeto de data/boards.js
 * @param {{scale?:number, cls?:string}} [o]  scale = unidades do viewBox por polegada (padrão 2)
 */
export function boardSvg(board, o = {}) {
  const k = o.scale || 2;
  const L = boardInches(board.size) * k;
  const hw = ((WIDTH_IN[board.model] || 19) * k * 1.22) / 2;
  const { deck = '#f4f1ea', rail = '#f4f1ea', accent = '#ff5a36' } = board.colors || {};
  const pad = 4;
  const W = hw * 2 + pad * 2; const H = L + pad * 2;
  const d = outline(board.model, hw, L);
  const fins = FINS[board.model] || 3;
  const yF = L * (board.model === 'fish' ? 0.8 : 0.88);
  let fin = '';
  if (fins === 1) fin = `<path d="M0 ${r(yF - 9)}v11"/>`;
  else if (fins === 2) fin = `<path d="M${r(-hw * 0.46)} ${r(yF - 6)}l1.500 9M${r(hw * 0.46)} ${r(yF - 6)}l-1.500 9"/>`;
  else fin = `<path d="M${r(-hw * 0.4)} ${r(yF - 9)}l1.400 8M${r(hw * 0.4)} ${r(yF - 9)}l-1.400 8M0 ${r(yF - 2)}v8"/>`;
  const yS = L * 0.6;
  return `<svg viewBox="0 0 ${r(W)} ${r(H)}" aria-hidden="true" focusable="false"${o.cls ? ` class="${o.cls}"` : ''}><g transform="translate(${r(W / 2)} ${pad})">` +
    `<path d="${d}" fill="none" stroke="#f4f1ea" stroke-opacity=".38" stroke-width="5.400" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="${deck}" stroke="${rail}" stroke-width="3.200" stroke-linejoin="round"/>` +
    `<path d="M0 ${r(L * 0.05)}V${r(L * (board.model === 'fish' ? 0.84 : 0.96))}" stroke="#0b1418" stroke-opacity=".22" stroke-width="1"/>` +
    `<path d="M${r(-hw * 0.74)} ${r(yS)}h${r(hw * 1.48)}M${r(-hw * 0.7)} ${r(yS + 6)}h${r(hw * 1.4)}" stroke="${accent}" stroke-width="3"/>` +
    `<path d="M${r(-hw * 0.34)} ${r(L * 0.27)}q${r(hw * 0.2)} ${r(-hw * 0.5)} ${r(hw * 0.66)} ${r(-hw * 0.34)}q${r(-hw * 0.3)} ${r(hw * 0.02)} ${r(-hw * 0.4)} ${r(hw * 0.34)}z" fill="${accent}"/>` +
    `<g stroke="#0b1418" stroke-opacity=".34" stroke-width="2" stroke-linecap="round" fill="none">${fin}</g>` +
    `</g></svg>`;
}

/** Tamanho do viewBox de uma prancha (para alinhar o rack pela rabeta). */
export function boardBox(board, k = 2) {
  const L = boardInches(board.size) * k;
  const hw = ((WIDTH_IN[board.model] || 19) * k * 1.22) / 2;
  return { w: hw * 2 + 8, h: L + 8 };
}

// ───────── surfista ─────────
const HAIR = {
  curto: (c) => `<circle cx="60.800" cy="29" r="10.200" fill="${c}"/>`,
  raspado: (c) => `<circle cx="61.600" cy="29.800" r="9.500" fill="${c}" opacity=".85"/>`,
  medio: (c) => `<circle cx="60.400" cy="29" r="10.600" fill="${c}"/><circle cx="54.500" cy="35.500" r="5.600" fill="${c}"/>`,
  cacheado: (c) => `<circle cx="58" cy="24" r="6.800" fill="${c}"/><circle cx="65" cy="21.600" r="6.200" fill="${c}"/><circle cx="53.500" cy="30" r="6.600" fill="${c}"/><circle cx="54" cy="37" r="5.600" fill="${c}"/><circle cx="71" cy="24.500" r="4.600" fill="${c}"/>`,
  rabo: (c) => `<circle cx="60.800" cy="29" r="10.200" fill="${c}"/><path d="M53 27q-9 0-12 10" stroke="${c}" stroke-width="5.600" stroke-linecap="round" fill="none"/>`,
  'trança': (c) => `<circle cx="60.800" cy="29" r="10.200" fill="${c}"/><path d="M54 32q-7 8-8 24" stroke="${c}" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M47.500 44l-3.400-1M46.400 51l-3.400-1" stroke="#0b1418" stroke-opacity=".35" stroke-width="1.200" stroke-linecap="round"/>`,
};

/**
 * Pictograma do surfista na base de surfe. Regular olha para a direita, goofy para a esquerda.
 * @param {object} surfer  objeto de data/surfers.js
 * @param {{cls?:string, boardColor?:string, accent?:string}} [o]
 */
export function surferSvg(surfer, o = {}) {
  const look = surfer.look || {};
  const skin = look.skin || '#a8714a';
  const hair = look.hair || '#151010';
  const top = look.top || skin;
  const bottom = look.bottom || '#0f2a3a';
  const deck = o.boardColor || '#f4f1ea';
  const accent = o.accent || '#ff5a36';
  const flip = surfer.stance === 'goofy';
  // Base de surfe vista da praia: pés afastados, joelhos dobrados, braços abertos ao longo da prancha.
  const limbs = [
    ['M30 80L25 97', skin, 8.5], ['M69 79L75 95', skin, 8.5],          // canelas
    ['M46 68L30 80', bottom, 11], ['M53 68L69 79', bottom, 11],        // coxas (bermuda)
    ['M49.500 67L49.600 67', bottom, 14.8],                            // quadril
    ['M50 63L54 46', top, 14],                                         // tronco
    ['M51 47L36 53L24 46', skin, 7], ['M56 47L71 54L85 50', skin, 7],  // braços
  ];
  const stroke = (d, c, w, op) => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"${op ? ` stroke-opacity="${op}"` : ''}/>`;
  const hairSvg = `<g transform="translate(-5.700 1)">${(HAIR[look.hairStyle] || HAIR.curto)(hair)}</g>`;
  const body =
    `<path d="M3 101Q50 109 97 95Q50 103 3 101Z" fill="${deck}" stroke="${deck}" stroke-width="2.400" stroke-linejoin="round"/>` +
    `<path d="M62 103.500q17-1.600 29-6" stroke="${accent}" stroke-width="2.400" stroke-linecap="round" fill="none"/>` +
    // contraluz: um fio claro por trás, para roupa escura não sumir no fundo escuro
    limbs.map(([d, , w]) => stroke(d, '#f4f1ea', w + 2.6, 0.2)).join('') +
    `<circle cx="55.100" cy="30" r="11.500" fill="#f4f1ea" fill-opacity=".2"/>` +
    limbs.map(([d, c, w]) => stroke(d, c, w)).join('') +
    hairSvg + `<circle cx="57.500" cy="32.200" r="8.800" fill="${skin}"/>`;
  return `<svg viewBox="0 0 100 112" aria-hidden="true" focusable="false"${o.cls ? ` class="${o.cls}"` : ''}><g${flip ? ' transform="translate(100 0) scale(-1 1)"' : ''}>${body}</g></svg>`;
}
