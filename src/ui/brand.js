// Marca MARÉ ALTA — lettering e símbolo desenhados em código (nenhuma fonte convertida).
// Tudo sai como string SVG sem ids, para poder ser usado inline várias vezes na mesma página.
// Os arquivos de docs/marca/ são gerados a partir daqui (docs/marca/gerar.mjs).
//
// Ideia: a maré sobe pelo M (a parte submersa fica verde-água, a linha d'água sobe da esquerda
// para a direita) e o acento agudo do É é a crista da onda, em coral.

export const CORES = Object.freeze({
  noite: '#0b1418', mar: '#0f2a3a', fundo: '#0d5a6e',
  coral: '#ff5a36', agua: '#39e0c0', sol: '#f2c230', espuma: '#f4f1ea',
});

const TAN = Math.tan((11 * Math.PI) / 180);   // inclinação do itálico
const CAP = 100;                               // altura das maiúsculas

// Glifos em coordenadas retas (y cresce para baixo, 0 = topo, 100 = linha de base).
const GLYPHS = {
  M: { w: 88, d: 'M0 100 L0 0 L27 0 L44 50 L61 0 L88 0 L88 100 L65 100 L65 40 L51 84 L37 84 L23 40 L23 100 Z' },
  A: { w: 70, d: 'M0 100 L22 0 L48 0 L70 100 L46.5 100 L35 36 L23.5 100 Z' },
  R: { w: 64, d: 'M0 0 L34 0 C52 0 62 12 62 29 C62 42 55.5 51.5 45 56 L64 100 L39.5 100 L25.5 62 L23 62 L23 100 L0 100 Z M23 20 L32 20 C36.5 20 39 24 39 30 C39 36 36.5 41 32 41 L23 41 Z' },
  E: { w: 52, d: 'M0 0 L52 0 L52 20 L23 20 L23 40 L47 40 L47 59 L23 59 L23 80 L52 80 L52 100 L0 100 Z' },
  L: { w: 50, d: 'M0 0 L23 0 L23 80 L50 80 L50 100 L0 100 Z' },
  T: { w: 58, d: 'M0 0 L58 0 L58 20 L40.5 20 L40.5 100 L17.5 100 L17.5 20 L0 20 Z' },
};
// Crista: o acento agudo que quebra como lábio de onda. Origem na base esquerda do acento.
const CREST = 'M0 -8 C8 -26 22 -42 42 -46 C58 -49 72 -40 76 -24 C67 -33 56 -34 47 -28 C39 -22 33 -15 29 -8 Z';
const KERN = { MA: 1, AR: 1, AL: -2, LT: 0, TA: -5, RE: 0 };
const GAP = 7;
const SPACE = 30;

const r1 = (n) => Math.round(n * 10) / 10;
const tokens = (d) => d.match(/[MLCZ]|-?[\d.]+/g);

/** Aplica itálico + escala + deslocamento a um caminho (comandos M, L, C, Z absolutos). */
function place(d, ox = 0, oy = 0, s = 1, slant = TAN) {
  const t = tokens(d);
  let out = '';
  let i = 0;
  while (i < t.length) {
    const c = t[i++];
    if (c === 'Z') { out += 'Z'; continue; }
    const n = c === 'C' ? 3 : 1;
    out += c;
    for (let k = 0; k < n; k++) {
      const x = +t[i++];
      const y = +t[i++];
      out += `${r1((x + (CAP - y) * slant) * s + ox)} ${r1(y * s + oy)}${k < n - 1 ? ' ' : ''}`;
    }
  }
  return out;
}

/** Pontos de um glifo poligonal, já em itálico. */
function polyPoints(d, ox, oy, s) {
  const t = tokens(d);
  const pts = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === 'M' || t[i] === 'L') { const x = +t[i + 1]; const y = +t[i + 2]; pts.push([(x + (CAP - y) * TAN) * s + ox, y * s + oy]); i += 2; }
  }
  return pts;
}

/** Recorta um polígono por um semiplano (Sutherland–Hodgman). keep(p) > 0 = dentro. */
function clipHalf(pts, f) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const k = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  }
  return out;
}
const polyPath = (pts) => (pts.length ? `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join('L')}Z` : '');

/**
 * O M com a maré: devolve as duas metades (acima e abaixo da linha d'água).
 * level = fração da altura onde a linha passa no meio do glifo (0 = topo). rise = quanto sobe de ponta a ponta.
 */
function tideM(ox, oy, s, level = 0.36, rise = 5, gap = 5) {
  const pts = polyPoints(GLYPHS.M.d, ox, oy, s);
  const w = (GLYPHS.M.w + CAP * TAN) * s;
  const yMid = oy + CAP * s * level;
  const lineY = (x) => yMid + rise * s * (1 - (2 * (x - ox)) / w);
  const g = (gap * s) / 2;
  const above = clipHalf(pts, (p) => lineY(p[0]) - g - p[1]);
  const below = clipHalf(pts, (p) => p[1] - lineY(p[0]) - g);
  return { above: polyPath(above), below: polyPath(below), w };
}

/** Compõe uma palavra. Devolve caminhos separados para poder colorir M, letras e crista. */
function setWord(text, ox, oy, s, { tide = true } = {}) {
  let x = 0;
  let letters = '';
  let mAbove = '';
  let mBelow = '';
  let crest = '';
  let crestRight = 0;
  let prev = '';
  for (const ch of text) {
    if (ch === ' ') { x += SPACE; prev = ''; continue; }
    const key = ch === 'É' ? 'E' : ch;
    const g = GLYPHS[key];
    x += KERN[prev + key] || 0;
    if (key === 'M' && tide) {
      const m = tideM(ox + x * s, oy, s);
      mAbove += m.above; mBelow += m.below;
    } else {
      letters += place(g.d, ox + x * s, oy, s);
    }
    if (ch === 'É') { crest += place(CREST, ox + (x - 6) * s, oy, s * 0.86); crestRight = (x - 6 + (76 + 124 * TAN) * 0.86) * s; }
    x += g.w + GAP;
    prev = key;
  }
  // a crista avança além do É: entra na largura para não ser cortada quando o É fecha a linha
  const width = Math.max((x - GAP + CAP * TAN) * s, crestRight + 1);
  return { letters, mAbove, mBelow, crest, width };
}

function palette(tone) {
  if (tone === 'claro') return { ink: CORES.noite, water: CORES.fundo, crest: CORES.coral };
  if (tone === 'mono') return { ink: 'currentColor', water: 'currentColor', crest: 'currentColor' };
  return { ink: CORES.espuma, water: CORES.agua, crest: CORES.coral };
}

function wrap(w, h, body, { title, cls, standalone, bg } = {}) {
  const a11y = title ? `role="img" aria-label="${title}"` : 'aria-hidden="true" focusable="false"';
  const ns = standalone ? ' xmlns="http://www.w3.org/2000/svg"' : '';
  const size = standalone ? ` width="${Math.round(w)}" height="${Math.round(h)}"` : '';
  return `<svg${ns} viewBox="0 0 ${r1(w)} ${r1(h)}"${size} ${a11y}${cls ? ` class="${cls}"` : ''}>${title && standalone ? `<title>${title}</title>` : ''}${bg || ''}${body}</svg>`;
}

function paint(word, c) {
  return `<path fill="${c.ink}" fill-rule="evenodd" d="${word.letters}${word.mAbove}"/>` +
    (word.mBelow ? `<path fill="${c.water}" d="${word.mBelow}"/>` : '') +
    (word.crest ? `<path fill="${c.crest}" d="${word.crest}"/>` : '');
}

/**
 * Logomarca.
 * @param {{layout?:'horizontal'|'empilhado', tone?:'escuro'|'claro'|'mono', title?:string, cls?:string, standalone?:boolean, pad?:number}} [o]
 *   tone 'escuro' = para fundo escuro (letras cor de espuma); 'claro' = para fundo claro.
 */
export function logoSvg(o = {}) {
  const { layout = 'horizontal', tone = 'escuro', title = 'Maré Alta', cls, standalone = false, pad = 0 } = o;
  const c = palette(tone);
  const top = 44;                          // espaço da crista acima das maiúsculas
  if (layout === 'empilhado') {
    const lead = 118;                      // entrelinha
    const l1 = setWord('MARÉ', pad + lead * TAN, pad + top, 1);
    const l2 = setWord('ALTA', pad, pad + top + lead, 1);
    const w = Math.max(l1.width + lead * TAN, l2.width) + pad * 2;
    const h = top + lead + CAP + pad * 2;
    return wrap(w, h, paint(l1, c) + paint(l2, c), { title, cls, standalone });
  }
  const word = setWord('MARÉ ALTA', pad, pad + top, 1);
  return wrap(word.width + pad * 2, top + CAP + pad * 2, paint(word, c), { title, cls, standalone });
}

/**
 * Símbolo: o M na maré alta com a crista. container = quadrado arredondado (ícone do app).
 * @param {{tone?:'escuro'|'claro'|'mono', container?:boolean|'cheio'|'seguro', title?:string, cls?:string, standalone?:boolean}} [o]
 *   container: true = cantos arredondados; 'cheio' = quadrado sangrado (apple-touch-icon); 'seguro' = sangrado com margem (mascarável)
 */
export function simboloSvg(o = {}) {
  const { tone = 'escuro', container = false, title, cls, standalone = false } = o;
  const c = palette(tone);
  const size = 200;
  const s = container === 'seguro' ? 0.8 : 1;   // 'seguro' = margem para ícone mascarável
  const mw = (GLYPHS.M.w + CAP * TAN) * s;
  const cw = (31 + 106) * s;                     // a crista avança além do M
  const total = Math.max(mw, cw);
  const ox = (size - total) / 2;
  const oy = (size - 150 * s) / 2 + 50 * s;
  const m = tideM(ox, oy, s, 0.34, 5, 5.5);
  const crest = place(CREST, ox + 31 * s, oy - 2 * s, s);
  const body = `<path fill="${c.ink}" d="${m.above}"/><path fill="${c.water}" d="${m.below}"/><path fill="${c.crest}" d="${crest}"/>`;
  let bg = '';
  if (container) {
    const fill = tone === 'claro' ? CORES.espuma : '#0c1d26';
    const rx = container === true ? 46 : 0;
    bg = `<rect width="${size}" height="${size}" rx="${rx}" fill="${fill}"/>`;
    return wrap(size, size, body, { title, cls, standalone, bg });
  }
  // sem contêiner: caixa justa ao desenho
  const x0 = ox - 2;
  const y0 = oy - 52 * s;
  const w = total + 4;
  const h = CAP * s + 52 * s + 1;
  const inner = `<g transform="translate(${r1(-x0)} ${r1(-y0)})">${body}</g>`;
  return wrap(w, h, inner, { title, cls, standalone });
}

/** Só a crista (marca-d'água, marcador de seleção, detalhe de botão). */
export function cristaSvg({ cls, color = 'currentColor' } = {}) {
  return `<svg viewBox="0 0 80 42" aria-hidden="true" focusable="false"${cls ? ` class="${cls}"` : ''}><path fill="${color}" d="${place(CREST, 0, 50, 1, 0)}"/></svg>`;
}
