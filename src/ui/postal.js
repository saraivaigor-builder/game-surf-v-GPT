// Cartões-postais das praias: ilustração vetorial procedural a partir de beach.scenery.
// Estilo: pôster de viagem moderno — formas chapadas, poucas camadas, um céu por horário.
// Ponto de vista: do mar olhando para a areia (por isso o x do cenário é espelhado: quem está
// na água vê à direita o que o banhista vê à esquerda). É um diorama, não uma perspectiva exata:
// os marcos que ficam dentro d'água aparecem maiores, em primeiro plano.
// Nenhum filtro, nenhuma imagem externa. Degradês usam ids únicos por instância.

const FORMATS = {
  retrato: { W: 240, H: 300, sand: 0.57, sandH: 0.07, hs: 0.36 },
  paisagem: { W: 320, H: 200, sand: 0.54, sandH: 0.085, hs: 0.42 },
  faixa: { W: 480, H: 200, sand: 0.56, sandH: 0.08, hs: 0.44 },
};

const SKIES = {
  amanhecer: { stops: ['#27346c', '#8d6aa2', '#f1a18b', '#ffdcae'], sun: [0.3, 0.96, 0.12, '#fff0c4'], tint: '#4c3f72', amt: 0.32, sea: '#f4b79c', seaAmt: 0.26, glow: '#ffe1b8', haze: '#b79ab8' },
  manha: { stops: ['#1c7fca', '#4fadE2', '#a4dbf1', '#e2f4f4'], sun: [0.78, 0.3, 0.05, '#fffbe2'], tint: '#bfe6f2', amt: 0.04, sea: '#ffffff', seaAmt: 0, glow: '#ffffff' },
  'meio-dia': { stops: ['#0d64b8', '#2a8fd9', '#79c9ee', '#c6ecf5'], sun: [0.5, 0.15, 0.045, '#ffffff'], tint: '#ffffff', amt: 0, sea: '#ffffff', seaAmt: 0, glow: '#ffffff' },
  tarde: { stops: ['#2a6fb2', '#70b0d4', '#efd9a8', '#fae6b8'], sun: [0.24, 0.46, 0.06, '#fff2be'], tint: '#d99a55', amt: 0.14, sea: '#f6dfae', seaAmt: 0.12, glow: '#fff0c8' },
  'por-do-sol': { stops: ['#231e4f', '#8b2f6c', '#f0633f', '#ffc264'], sun: [0.68, 0.9, 0.15, '#ffd96c'], tint: '#261a44', amt: 0.66, sea: '#ff8f52', seaAmt: 0.34, glow: '#ffb35c', haze: '#6d3466' },
  noite: { stops: ['#03071a', '#091434', '#122852', '#1c3964'], sun: [0.74, 0.22, 0.05, '#f3f0dc'], tint: '#050b20', amt: 0.74, sea: '#0a1838', seaAmt: 0.6, glow: '#9fb6e8', night: true, haze: '#0c1836' },
};

const COVER = {
  'mata-atlantica': ['#1b5a3e', '#2a7850', '#3f9665'],
  'mata-seca': ['#5d7236', '#7d8d44', '#9ba758'],
  pedra: ['#555a5e', '#6f757a', '#8a9095'],
};
const ROCK = ['#394144', '#515b60', '#6b767b'];
const BASALT = ['#433f3a', '#5c564e', '#766f64'];
const GRANITE = ['#9c8a70', '#b9a68a', '#d3c2a6'];

// ───────── utilidades ─────────
const r = (n) => Math.round(n * 10) / 10;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) {
  const A = hex(a); const B = hex(b);
  const m = (i) => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0');
  return `#${m(0)}${m(1)}${m(2)}`;
}
function hash(str) { let x = 2166136261; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Polilinha suavizada (curvas quadráticas pelos pontos médios). */
function smooth(pts) {
  let d = `M${r(pts[0][0])} ${r(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2; const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += `Q${r(pts[i][0])} ${r(pts[i][1])} ${r(mx)} ${r(my)}`;
  }
  const l = pts[pts.length - 1];
  return `${d}L${r(l[0])} ${r(l[1])}`;
}
const poly = (pts) => `M${pts.map((p) => `${r(p[0])} ${r(p[1])}`).join('L')}Z`;

/**
 * Ilustração de um pico.
 * @param {object} beach  objeto de data/beaches.js
 * @param {{hour?:string, format?:'retrato'|'paisagem'|'faixa', cls?:string}} [o]
 * @returns {string} SVG
 */
let uid = 0;
const cache = new Map();
export function postcardSvg(beach, o = {}) {
  const hour = SKIES[o.hour] ? o.hour : SKIES[beach.bestHour] ? beach.bestHour : 'manha';
  const format = FORMATS[o.format] ? o.format : 'retrato';
  const key = `${beach.id}|${hour}|${format}`;
  let tpl = cache.get(key);
  if (!tpl) { tpl = build(beach, hour, format); cache.set(key, tpl); }
  const id = `pc${(uid++).toString(36)}`;
  return tpl.replace(/@@/g, id).replace('<svg ', `<svg ${o.cls ? `class="${o.cls}" ` : ''}`);
}

function build(beach, hour, format) {
  const F = FORMATS[format];
  const { W, H } = F;
  const sky = SKIES[hour];
  const sc = beach.scenery || {};
  const rnd = rngOf(hash(beach.id));
  const ySand = H * F.sand;
  const yShore = ySand + H * F.sandH;
  const HS = H * F.hs;
  const hpx = (h) => HS * Math.pow(clamp(h, 1, 460) / 320, 0.6);
  const X = (x) => W * (0.5 - clamp(x, -1.04, 1.04) * 0.43);
  const tone = (c, k = 1) => mix(c, sky.tint, clamp(sky.amt * k, 0, 1));
  const far = (c) => mix(tone(c), sky.haze || sky.stops[2], 0.5);
  const L = { sky: '', far: '', back: '', point: '', sand: '', sea: '', fore: '' };

  // ── céu ──
  L.sky += `<defs><linearGradient id="@@s" x1="0" y1="0" x2="0" y2="1">${sky.stops.map((c, i) => `<stop offset="${[0, 0.42, 0.78, 1][i]}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
  L.sky += `<rect width="${W}" height="${r(ySand + 2)}" fill="url(#@@s)"/>`;
  const [sx, sy, sr, sunC] = sky.sun;
  const sunX = W * sx; const sunY = ySand * sy; const sunR = H * sr;
  if (sky.night) {
    for (let i = 0; i < 38; i++) L.sky += `<circle cx="${r(rnd() * W)}" cy="${r(rnd() * ySand * 0.86)}" r="${r(0.4 + rnd() * 0.8)}" fill="#fff" opacity="${r(0.35 + rnd() * 0.6)}"/>`;
    L.sky += `<circle cx="${r(sunX)}" cy="${r(sunY)}" r="${r(sunR)}" fill="${sunC}"/><circle cx="${r(sunX + sunR * 0.42)}" cy="${r(sunY - sunR * 0.22)}" r="${r(sunR * 0.86)}" fill="${sky.stops[1]}"/>`;
  } else {
    const low = hour === 'por-do-sol' || hour === 'amanhecer';
    L.sky += `<circle cx="${r(sunX)}" cy="${r(sunY)}" r="${r(sunR * (low ? 1.9 : 2.3))}" fill="${sky.glow}" opacity="${low ? 0.2 : 0.12}"/><circle cx="${r(sunX)}" cy="${r(sunY)}" r="${r(sunR)}" fill="${sunC}"/>`;
    // nuvens em faixa, discretas
    const nClouds = hour === 'meio-dia' ? 1 : 2;
    for (let i = 0; i < nClouds; i++) {
      const cx = W * (0.15 + rnd() * 0.7); const cy = ySand * (0.2 + rnd() * 0.3); const cw = W * (0.16 + rnd() * 0.16);
      const cc = hour === 'por-do-sol' ? '#ff9a6a' : hour === 'amanhecer' ? '#ffd0c0' : '#ffffff';
      L.sky += `<path d="M${r(cx - cw / 2)} ${r(cy)}h${r(cw)}M${r(cx - cw * 0.28)} ${r(cy + 4.5)}h${r(cw * 0.8)}" stroke="${cc}" stroke-width="2.6" stroke-linecap="round" opacity="${hour === 'por-do-sol' ? 0.55 : 0.7}"/>`;
    }
  }

  // ── desenhistas de marcos ──
  const items = (sc.backdrop || []).slice();
  const ridge = (x0, x1, base, top, rough, n = 22, envelope = null) => {
    const pts = [[x0, base]];
    const ph1 = rnd() * 6.28; const ph2 = rnd() * 6.28; const ph3 = rnd() * 6.28;
    for (let i = 0; i <= n; i++) {
      const t = i / n; const x = x0 + (x1 - x0) * t;
      const nse = 0.5 + 0.28 * Math.sin(t * 5.2 + ph1) + 0.14 * Math.sin(t * 11.7 + ph2) + 0.08 * Math.sin(t * 23 + ph3);
      const env = envelope ? envelope(t) : 1;
      pts.push([x, base - top * env * (1 - rough + rough * nse)]);
    }
    pts.push([x1, base]);
    return `${smooth(pts)}Z`;
  };
  const dome = (cx, base, w, h, lean = 0) => `M${r(cx - w / 2)} ${r(base)}C${r(cx - w * 0.36 + lean)} ${r(base - h * 0.62)} ${r(cx - w * 0.2 + lean)} ${r(base - h)} ${r(cx + lean)} ${r(base - h)}C${r(cx + w * 0.22 + lean)} ${r(base - h)} ${r(cx + w * 0.34)} ${r(base - h * 0.55)} ${r(cx + w / 2)} ${r(base)}Z`;

  const drawers = {
    serra(it, layer) {
      const k = it.far ? 0.62 : it.near ? 1.1 : 1;
      const h = hpx(it.h) * k;
      const cols = COVER[it.cover] || COVER['mata-atlantica'];
      const c = (i) => (it.far ? far(cols[i]) : tone(cols[i]));
      // três planos: o de trás mais alto e mais claro
      let s = `<path d="${ridge(-4, W + 4, ySand, h, 0.34, 26)}" fill="${it.far ? far(cols[1]) : mix(c(1), sky.stops[2], 0.3)}"/>`;
      s += `<path d="${ridge(-4, W + 4, ySand, h * 0.74, 0.42, 22)}" fill="${c(1)}"/>`;
      s += `<path d="${ridge(-4, W + 4, ySand, h * 0.44, 0.5, 18)}" fill="${c(0)}"/>`;
      if (it.mist) {
        const m = clamp(it.mist, 0, 1);
        s += `<rect x="0" y="${r(ySand - h * 0.52)}" width="${W}" height="${r(h * 0.16)}" fill="#fff" opacity="${r(0.1 + m * 0.26)}"/><rect x="0" y="${r(ySand - h * 0.3)}" width="${W}" height="${r(h * 0.1)}" fill="#fff" opacity="${r(0.08 + m * 0.2)}"/>`;
      }
      L[layer] += s;
    },
    morro(it, layer) {
      const cols = COVER[it.cover] || COVER['mata-atlantica'];
      const k = it.far ? 0.6 : 1;
      const h = hpx(it.h) * k;
      const c = (i) => (it.far ? far(cols[i]) : tone(cols[i]));
      if (it.where === 'ponta') {
        const small = (it.w || 0.5) < 0.45;
        const cx = small ? X(Math.sign(it.x) * 0.8) : it.x < 0 ? W + 6 : -6;
        const w = small ? W * 0.3 : W * (it.w || 0.6) * 1.15;
        const base = small ? yShore + 3 : yShore + H * 0.05;
        L[layer] += `<path d="${dome(cx, base, w, h + (base - ySand), small ? 0 : it.x < 0 ? -w * 0.04 : w * 0.04)}" fill="${c(0)}"/><path d="${dome(cx + (it.x < 0 ? w * 0.08 : -w * 0.08), base, w * 0.72, (h + (base - ySand)) * 0.74)}" fill="${c(1)}" opacity=".7"/>`;
        return { cx, top: base - h - (base - ySand) };
      }
      const w = W * (it.w || 0.6) * 0.92;
      const cx = X(it.x);
      L[layer] += `<path d="${dome(cx, ySand + 1, w, h, w * 0.05)}" fill="${c(1)}"/><path d="${dome(cx - w * 0.16, ySand + 1, w * 0.62, h * 0.66, -w * 0.03)}" fill="${c(0)}"/>`;
      return { cx, top: ySand - h };
    },
    pico(it, layer) {
      // Morro do Pico: um dedo de rocha inclinado sobre uma base verde
      const h = hpx(it.h); const cx = X(it.x); const bw = h * 0.95;
      const cols = COVER['mata-seca'];
      const s1 = `<path d="${dome(cx, ySand + 1, bw, h * 0.5, bw * 0.04)}" fill="${tone(cols[1])}"/>`;
      const t = ySand - h; const lean = h * 0.1;
      const rock = `M${r(cx - h * 0.2)} ${r(ySand - h * 0.4)}L${r(cx - h * 0.11 + lean * 0.4)} ${r(t + h * 0.22)}C${r(cx - h * 0.1 + lean)} ${r(t + h * 0.02)} ${r(cx + h * 0.02 + lean)} ${r(t - h * 0.02)} ${r(cx + h * 0.08 + lean)} ${r(t + h * 0.08)}L${r(cx + h * 0.13 + lean * 0.5)} ${r(t + h * 0.3)}L${r(cx + h * 0.24)} ${r(ySand - h * 0.38)}Z`;
      L[layer] += `${s1}<path d="${rock}" fill="${tone(BASALT[1])}"/><path d="M${r(cx - h * 0.2)} ${r(ySand - h * 0.4)}L${r(cx - h * 0.11 + lean * 0.4)} ${r(t + h * 0.22)}C${r(cx - h * 0.1 + lean)} ${r(t + h * 0.02)} ${r(cx + h * 0.02 + lean)} ${r(t - h * 0.02)} ${r(cx + lean)} ${r(t + h * 0.1)}L${r(cx - h * 0.02)} ${r(ySand - h * 0.4)}Z" fill="${tone(BASALT[0])}"/>`;
    },
    falesia(it, layer) {
      const h = hpx(it.h) * 1.5; const x0 = -4; const x1 = W + 4;
      const pts = [[x0, ySand + 1], [x0, ySand - h * 0.9]];
      for (let i = 1; i < 9; i++) pts.push([x0 + ((x1 - x0) * i) / 9, ySand - h * (0.86 + rnd() * 0.2)]);
      pts.push([x1, ySand - h * 0.94], [x1, ySand + 1]);
      L[layer] += `<path d="${poly(pts)}" fill="${tone(BASALT[1])}"/>`;
      let cap = `M${x0} ${r(ySand - h * 0.9)}`;
      for (let i = 1; i < 9; i++) cap += `L${r(x0 + ((x1 - x0) * i) / 9)} ${r(pts[i + 1][1])}`;
      L[layer] += `<path d="${cap}L${x1} ${r(ySand - h * 0.94)}" fill="none" stroke="${tone(COVER['mata-seca'][1])}" stroke-width="${r(h * 0.22)}" stroke-linejoin="round"/>`;
      for (let i = 0; i < 12; i++) { const x = rnd() * W; L[layer] += `<path d="M${r(x)} ${r(ySand - h * 0.62)}v${r(h * 0.5)}" stroke="${tone(BASALT[0])}" stroke-width="1.6" opacity=".7"/>`; }
      return { top: ySand - h };
    },
    forte(it, layer, ctx) {
      const cx = X(it.x); const base = (ctx.falesiaTop ?? ySand - 6) + 1; const w = W * 0.1; const hh = Math.max(5, hpx(it.h) * 0.7);
      const c = tone('#d9cdb4');
      let s = `<rect x="${r(cx - w / 2)}" y="${r(base - hh)}" width="${r(w)}" height="${r(hh)}" fill="${c}"/>`;
      for (let i = 0; i < 4; i++) s += `<rect x="${r(cx - w / 2 + (w / 4) * i)}" y="${r(base - hh - 2.2)}" width="${r(w / 8)}" height="2.4" fill="${c}"/>`;
      L[layer] += s;
    },
    predios(it, layer) {
      const cx = X(it.x); const span = W * (it.w || 0.8) * 0.86; const x0 = cx - span / 2;
      const hi = hpx(it.h) * (it.style === 'baixos' ? 1.15 : 1);
      const tall = it.style === 'orla';
      const facades = ['#e9e2d2', '#d6cdbb', '#c4bcae', '#f1ebdf'];
      let x = x0; let s = '';
      while (x < x0 + span) {
        const bw = tall ? 7 + rnd() * 7 : 9 + rnd() * 10;
        const bh = hi * (tall ? 0.55 + rnd() * 0.45 : 0.5 + rnd() * 0.5);
        const c = tone(facades[(rnd() * facades.length) | 0], sky.night ? 1.05 : 0.9);
        s += `<rect x="${r(x)}" y="${r(ySand - bh)}" width="${r(bw)}" height="${r(bh + 1)}" fill="${c}"/>`;
        if (tall) {
          const lit = sky.night || hour === 'por-do-sol';
          for (let wy = ySand - bh + 3; wy < ySand - 3; wy += 4.4) {
            for (let wx = x + 1.6; wx < x + bw - 1.8; wx += 3) {
              if (lit ? rnd() < 0.55 : rnd() < 0.8) s += `<rect x="${r(wx)}" y="${r(wy)}" width="1.5" height="2" fill="${lit ? '#ffd88a' : mix(c, '#22323c', 0.42)}"/>`;
            }
          }
        } else if (rnd() < 0.6) {
          s += `<path d="M${r(x - 1)} ${r(ySand - bh)}l${r(bw / 2 + 1)} ${r(-3.2)} ${r(bw / 2 + 1)} 3.2z" fill="${tone('#b5553a', 0.9)}"/>`;
        }
        x += bw + (tall ? 1 + rnd() * 2.4 : 2 + rnd() * 5);
      }
      L[layer] += s;
    },
    'dois-irmaos-rio'(it, layer) {
      const h = hpx(it.h) * 0.56; const cx = X(it.x * 0.8); const c = far(COVER.pedra[0]);
      L[layer] += `<path d="M${r(cx - h * 1.25)} ${r(ySand + 1)}C${r(cx - h * 0.7)} ${r(ySand - h * 0.2)} ${r(cx - h * 0.3)} ${r(ySand - h * 0.98)} ${r(cx - h * 0.12)} ${r(ySand - h)}C${r(cx + h * 0.02)} ${r(ySand - h)} ${r(cx + h * 0.12)} ${r(ySand - h * 0.62)} ${r(cx + h * 0.26)} ${r(ySand - h * 0.56)}C${r(cx + h * 0.4)} ${r(ySand - h * 0.74)} ${r(cx + h * 0.5)} ${r(ySand - h * 0.76)} ${r(cx + h * 0.58)} ${r(ySand - h * 0.7)}C${r(cx + h * 0.8)} ${r(ySand - h * 0.5)} ${r(cx + h * 1.0)} ${r(ySand - h * 0.15)} ${r(cx + h * 1.2)} ${r(ySand + 1)}Z" fill="${c}"/>`;
    },
    'pedra-da-gavea'(it, layer) {
      const h = hpx(it.h) * 0.56; const cx = X(it.x * 0.8); const c = mix(far(COVER.pedra[0]), sky.stops[2], 0.28);
      L[layer] += `<path d="M${r(cx - h * 1.5)} ${r(ySand + 1)}C${r(cx - h * 0.9)} ${r(ySand - h * 0.3)} ${r(cx - h * 0.5)} ${r(ySand - h * 0.66)} ${r(cx - h * 0.3)} ${r(ySand - h * 0.74)}L${r(cx - h * 0.26)} ${r(ySand - h * 0.98)}L${r(cx + h * 0.2)} ${r(ySand - h)}L${r(cx + h * 0.3)} ${r(ySand - h * 0.72)}C${r(cx + h * 0.6)} ${r(ySand - h * 0.56)} ${r(cx + h * 1.0)} ${r(ySand - h * 0.25)} ${r(cx + h * 1.5)} ${r(ySand + 1)}Z" fill="${c}"/>`;
    },
    costao(it, layer) {
      const right = it.x < 0;                       // espelhado: x negativo fica à direita
      const h = hpx(it.h) * 1.25; const reach = W * (0.2 + Math.min(0.1, it.h / 700));
      const e = right ? W + 3 : -3; const d = right ? -1 : 1;
      const base = yShore + H * 0.045;
      const pts = [[e, base], [e, ySand - h], [e + d * reach * 0.22, ySand - h * 0.96], [e + d * reach * 0.5, ySand - h * 0.62], [e + d * reach * 0.74, ySand - h * 0.26], [e + d * reach, base - 2], [e + d * reach * 0.9, base]];
      const top = [[e, ySand - h], [e + d * reach * 0.22, ySand - h * 0.96], [e + d * reach * 0.5, ySand - h * 0.62], [e + d * reach * 0.44, ySand - h * 0.4], [e + d * reach * 0.16, ySand - h * 0.7], [e, ySand - h * 0.66]];
      L[layer] += `<path d="${poly(pts)}" fill="${tone(ROCK[0])}"/><path d="${poly(top)}" fill="${tone(COVER['mata-atlantica'][1])}"/><path d="M${r(e + d * reach * 0.34)} ${r(base)}q${r(d * reach * 0.34)} ${r(-3)} ${r(d * reach * 0.72)} 0" stroke="#fff" stroke-width="1.6" fill="none" opacity=".75" stroke-linecap="round"/>`;
    },
    'pedra-arpoador'(it, layer) {
      const right = it.x < 0; const e = right ? W + 3 : -3; const d = right ? -1 : 1;
      const h = hpx(it.h) * 2.1; const reach = W * 0.4; const base = yShore + H * 0.07;
      const d1 = `M${r(e)} ${r(base)}L${r(e)} ${r(ySand - h)}C${r(e + d * reach * 0.3)} ${r(ySand - h * 1.04)} ${r(e + d * reach * 0.52)} ${r(ySand - h * 0.8)} ${r(e + d * reach * 0.7)} ${r(ySand - h * 0.42)}C${r(e + d * reach * 0.84)} ${r(ySand - h * 0.1)} ${r(e + d * reach * 0.96)} ${r(base - 6)} ${r(e + d * reach)} ${r(base)}Z`;
      const d2 = `M${r(e)} ${r(base)}L${r(e)} ${r(ySand - h * 0.5)}C${r(e + d * reach * 0.3)} ${r(ySand - h * 0.5)} ${r(e + d * reach * 0.6)} ${r(ySand - h * 0.1)} ${r(e + d * reach * 0.86)} ${r(base)}Z`;
      let s = `<path d="${d1}" fill="${tone(GRANITE[1], 0.9)}"/><path d="${d2}" fill="${tone(GRANITE[0], 0.9)}"/>`;
      if (it.crowd) {
        for (let i = 0; i < 16; i++) {
          const t = 0.06 + rnd() * 0.5; const px = e + d * reach * t; const py = ySand - h * (1.0 - t * t * 1.35) - 1.5;
          s += `<path d="M${r(px)} ${r(py)}v-3.4" stroke="${tone(['#1b2a33', '#ff5a36', '#f4f1ea', '#f2c230'][i % 4], 0.8)}" stroke-width="1.6" stroke-linecap="round"/>`;
        }
      }
      s += `<path d="M${r(e + d * reach * 0.6)} ${r(base + 1)}q${r(d * reach * 0.22)} ${r(-3.5)} ${r(d * reach * 0.46)} 0" stroke="#fff" stroke-width="1.8" fill="none" opacity=".8" stroke-linecap="round"/>`;
      L[layer] += s;
    },
    'dois-irmaos'(it, layer) {
      // Os dois cones de Noronha saindo da água
      const h = hpx(it.h) * 2.3; const cx = X(it.x * 0.9); const base = yShore + H * 0.085;
      const cone = (x, hh, w) => `M${r(x - w / 2)} ${r(base)}C${r(x - w * 0.3)} ${r(base - hh * 0.5)} ${r(x - w * 0.16)} ${r(base - hh * 0.96)} ${r(x - w * 0.02)} ${r(base - hh)}C${r(x + w * 0.1)} ${r(base - hh)} ${r(x + w * 0.24)} ${r(base - hh * 0.6)} ${r(x + w / 2)} ${r(base)}Z`;
      const w = h * 0.62;
      let s = `<path d="${cone(cx + w * 0.42, h * 0.86, w)}" fill="${tone(BASALT[1])}"/><path d="${cone(cx - w * 0.3, h, w * 1.04)}" fill="${tone(BASALT[0])}"/>`;
      s += `<path d="M${r(cx - w * 0.72)} ${r(base)}C${r(cx - w * 0.5)} ${r(base - h * 0.3)} ${r(cx - w * 0.2)} ${r(base - h * 0.34)} ${r(cx + w * 0.1)} ${r(base - h * 0.16)}L${r(cx + w * 0.2)} ${r(base)}Z" fill="${tone(COVER['mata-seca'][0])}" opacity=".85"/>`;
      s += `<path d="M${r(cx - w * 0.9)} ${r(base + 0.5)}h${r(w * 1.95)}" stroke="#fff" stroke-width="2" opacity=".8" stroke-linecap="round"/>`;
      L[layer] += s;
    },
    pedra(it, layer) {
      if (it.where === 'ponta') {
        const cx = X(Math.sign(it.x) * 0.86); const h = Math.max(5, hpx(it.h) * 1.3);
        L.point += `<path d="${dome(cx, yShore + 2, h * 2.6, h)}" fill="${tone(ROCK[1])}"/>`;
        return;
      }
      const h = hpx(it.h) * 2.2; const cx = X(it.x * 0.9); const base = yShore + H * 0.1; const w = h * 1.25;
      L[layer] += `<path d="${dome(cx, base, w, h, w * 0.06)}" fill="${tone(ROCK[0])}"/><path d="${dome(cx - w * 0.12, base, w * 0.6, h * 0.7)}" fill="${tone(ROCK[1])}"/><path d="M${r(cx - w * 0.62)} ${r(base + 0.5)}h${r(w * 1.24)}" stroke="#fff" stroke-width="2" opacity=".8" stroke-linecap="round"/>`;
    },
    ilhota(it, layer) {
      const h = hpx(it.h) * 1.1; const cx = X(it.x * 0.9); const base = yShore + H * 0.05; const w = h * 2.2;
      L[layer] += `<path d="${dome(cx, base, w, h)}" fill="${tone(COVER['mata-atlantica'][0])}"/><path d="M${r(cx - w * 0.56)} ${r(base + 0.5)}h${r(w * 1.12)}" stroke="#fff" stroke-width="1.4" opacity=".7" stroke-linecap="round"/>`;
    },
    laje(it, layer) {
      const cx = X(it.x * 0.86); const base = yShore + H * 0.12; const w = W * 0.15;
      L[layer] += `<path d="M${r(cx - w / 2)} ${r(base)}l${r(w * 0.16)} ${r(-4.6)}h${r(w * 0.6)}l${r(w * 0.24)} 4.6z" fill="${tone(ROCK[0])}"/><path d="M${r(cx - w * 0.72)} ${r(base + 0.6)}h${r(w * 1.44)}" stroke="#fff" stroke-width="2.2" opacity=".85" stroke-linecap="round"/>`;
    },
    igreja(it, layer, ctx) {
      const cx = ctx.hillCx ?? X(Math.sign(it.x) * 0.8); const base = (ctx.hillTop ?? ySand - 10) + 2.5; const c = tone('#f6f2e8', 0.8);
      const s = 1.15;
      L[layer] += `<path d="M${r(cx - 7 * s)} ${r(base)}v${r(-6 * s)}l${r(4.5 * s)} ${r(-3 * s)}l${r(4.5 * s)} ${r(3 * s)}v${r(6 * s)}z" fill="${c}"/><rect x="${r(cx + 2 * s)}" y="${r(base - 13 * s)}" width="${r(4.4 * s)}" height="${r(13 * s)}" fill="${c}"/><path d="M${r(cx + 1.4 * s)} ${r(base - 13 * s)}l${r(2.8 * s)} ${r(-4 * s)}l${r(2.8 * s)} ${r(4 * s)}z" fill="${tone('#b5553a', 0.8)}"/><path d="M${r(cx + 4.2 * s)} ${r(base - 17 * s)}v${r(-3.4 * s)}M${r(cx + 2.9 * s)} ${r(base - 19.2 * s)}h${r(2.6 * s)}" stroke="${c}" stroke-width="1"/>`;
    },
    'foz-do-rio'(it) {
      const cx = X(it.x * 0.92); const c = mix(sc.water?.shallow || '#4ab59a', '#ffffff', 0.1);
      L.sand += `<path d="M${r(cx - 2)} ${r(ySand - 1)}C${r(cx + 5)} ${r(ySand + (yShore - ySand) * 0.4)} ${r(cx - 8)} ${r(ySand + (yShore - ySand) * 0.6)} ${r(cx - 10)} ${r(yShore + 3)}L${r(cx + 9)} ${r(yShore + 3)}C${r(cx + 4)} ${r(ySand + (yShore - ySand) * 0.6)} ${r(cx + 10)} ${r(ySand + (yShore - ySand) * 0.4)} ${r(cx + 3)} ${r(ySand - 1)}Z" fill="${tone(c, 0.6)}"/>`;
    },
  };

  // ── ordem de desenho: longe → fundo (mais alto primeiro) → pontas → mar ──
  const ctx = {};
  const fundo = items.filter((i) => i.where === 'fundo');
  const order = { 'pedra-da-gavea': 0, 'dois-irmaos-rio': 1, serra: 2, pico: 3, morro: 4, falesia: 5, predios: 6, forte: 7, igreja: 8, 'foz-do-rio': 9 };
  fundo.sort((a, b) => (order[a.kind] ?? 5) - (order[b.kind] ?? 5) || (b.h || 0) - (a.h || 0));
  for (const it of fundo) {
    const fn = drawers[it.kind]; if (!fn) continue;
    const res = fn(it, it.far ? 'far' : 'back', ctx);
    if (it.kind === 'falesia' && res) ctx.falesiaTop = res.top;
  }
  const ponta = items.filter((i) => i.where === 'ponta');
  ponta.sort((a, b) => (a.kind === 'igreja') - (b.kind === 'igreja'));
  for (const it of ponta) {
    const fn = drawers[it.kind]; if (!fn) continue;
    const res = fn(it, 'point', ctx);
    if (it.kind === 'morro' && res) { ctx.hillTop = res.top; ctx.hillCx = res.cx; }
  }
  for (const it of items.filter((i) => i.where === 'mar')) { const fn = drawers[it.kind]; if (fn) fn(it, 'fore', ctx); }

  // ── areia ──
  const sand = tone(sc.sand || '#efe3c6', 0.55);
  const wet = mix(sand, '#3a2a1a', 0.16);
  const shoreY = (x) => yShore + Math.sin((x / W) * 9 + 1) * 1.6 + Math.sin((x / W) * 21) * 0.8;
  let sandPath = `M-2 ${r(ySand)}L${W + 2} ${r(ySand)}L${W + 2} ${r(shoreY(W) + 3)}`;
  for (let x = W; x >= 0; x -= W / 16) sandPath += `L${r(x)} ${r(shoreY(x) + 3)}`;
  L.sand = `<path d="${sandPath}L-2 ${r(shoreY(0) + 3)}Z" fill="${wet}"/><path d="M-2 ${r(ySand)}h${W + 4}v${r(yShore - ySand - 2.5)}h${-(W + 4)}z" fill="${sand}"/>${L.sand}`;

  // ── detalhes na areia ──
  const props = sc.props || [];
  const has = (p) => props.includes(p);
  const palm = (x, y, s) => {
    const c = tone('#2f6b46', 0.9); const tr = tone('#6b4a2e', 0.9);
    return `<path d="M${r(x)} ${r(y)}q${r(1.6 * s)} ${r(-7 * s)} ${r(0.4 * s)} ${r(-13 * s)}" stroke="${tr}" stroke-width="${r(1.3 * s)}" fill="none" stroke-linecap="round"/><path d="M${r(x + 0.4 * s)} ${r(y - 13 * s)}q${r(-5 * s)} ${r(-3 * s)} ${r(-8 * s)} ${r(1 * s)}M${r(x + 0.4 * s)} ${r(y - 13 * s)}q${r(5 * s)} ${r(-3.4 * s)} ${r(8.5 * s)} ${r(0.4 * s)}M${r(x + 0.4 * s)} ${r(y - 13 * s)}q${r(-2.5 * s)} ${r(-5 * s)} ${r(-6 * s)} ${r(-4.4 * s)}M${r(x + 0.4 * s)} ${r(y - 13 * s)}q${r(3 * s)} ${r(-5 * s)} ${r(6.4 * s)} ${r(-4 * s)}" stroke="${c}" stroke-width="${r(1.7 * s)}" fill="none" stroke-linecap="round"/>`;
  };
  if (has('calcadao')) L.sand += `<rect x="-2" y="${r(ySand - 2.6)}" width="${W + 4}" height="3.4" fill="${tone('#d8d2c6', 0.7)}"/>`;
  if (has('casas-baixas')) {
    for (let i = 0; i < 7; i++) {
      const x = W * (0.12 + rnd() * 0.76); const bw = 7 + rnd() * 5; const bh = 4.5 + rnd() * 2.5;
      L.sand += `<rect x="${r(x)}" y="${r(ySand - bh)}" width="${r(bw)}" height="${r(bh + 0.5)}" fill="${tone('#f0e9da', 0.85)}"/><path d="M${r(x - 1.2)} ${r(ySand - bh)}l${r(bw / 2 + 1.2)} -3.6 ${r(bw / 2 + 1.2)} 3.6z" fill="${tone('#b5553a', 0.85)}"/>`;
    }
  }
  if (has('arvores-na-areia')) {
    for (let i = 0; i < 9; i++) { const x = W * (0.06 + (i / 8) * 0.88) + (rnd() - 0.5) * 8; const rr = 6 + rnd() * 5; L.sand += `<circle cx="${r(x)}" cy="${r(ySand - rr * 0.35)}" r="${r(rr)}" fill="${tone(COVER['mata-atlantica'][i % 2 ? 0 : 1])}"/>`; }
  }
  if (has('quiosques') || has('quiosque')) {
    const n = has('quiosques') ? 3 : 1;
    for (let i = 0; i < n; i++) { const x = W * (n === 1 ? 0.6 : 0.22 + i * 0.28); L.sand += `<rect x="${r(x)}" y="${r(ySand - 4.6)}" width="9" height="5" fill="${tone('#f4f1ea', 0.8)}"/><path d="M${r(x - 2)} ${r(ySand - 4.6)}h13l-2.4 -3.4h-8.200z" fill="${tone('#ff5a36', 0.75)}"/>`; }
  }
  if (has('coqueiros')) {
    const n = 5; for (let i = 0; i < n; i++) L.sand += palm(W * (0.08 + rnd() * 0.84), ySand + 1.5, 0.82 + rnd() * 0.36);
  }
  if (has('palanque')) {
    const x = W * 0.5; const c = tone('#1b2a33', 0.6);
    L.sand += `<path d="M${r(x - 9)} ${r(ySand + 2)}v-15M${r(x + 9)} ${r(ySand + 2)}v-15M${r(x - 9)} ${r(ySand - 5)}h18" stroke="${c}" stroke-width="1.3"/><rect x="${r(x - 11)}" y="${r(ySand - 17)}" width="22" height="6.4" fill="${tone('#ff5a36', 0.5)}"/><rect x="${r(x - 11)}" y="${r(ySand - 10.6)}" width="22" height="1.6" fill="${tone('#f4f1ea', 0.5)}"/>`;
  }
  if (has('bandeiras')) {
    const cols = ['#ff5a36', '#f2c230', '#39e0c0', '#f4f1ea'];
    for (let i = 0; i < 9; i++) { const x = W * (0.14 + i * 0.09); if (Math.abs(x - W * 0.5) < 14) continue; L.sand += `<path d="M${r(x)} ${r(ySand + 3)}v-10" stroke="${tone('#1b2a33', 0.6)}" stroke-width=".9"/><path d="M${r(x)} ${r(ySand - 7)}h5.4l-1.600 1.900 1.600 1.900h-5.400z" fill="${tone(cols[i % 4], 0.45)}"/>`; }
  }
  if (has('refletores')) {
    for (const fx of [0.34, 0.6]) {
      const x = W * fx; const yT = ySand - 26;
      L.sand += `<path d="M${r(x)} ${r(ySand + 2)}V${r(yT)}" stroke="${tone('#cfd6da', 0.6)}" stroke-width="1.2"/><rect x="${r(x - 3.4)}" y="${r(yT - 2.4)}" width="6.800" height="3" fill="${sky.night ? '#fff6d0' : tone('#e8edf0', 0.6)}"/>`;
      if (sky.night) L.fore += `<path d="M${r(x)} ${r(yT)}L${r(x - 34)} ${r(H * 0.86)}L${r(x + 34)} ${r(H * 0.86)}Z" fill="#fff3c0" opacity=".12"/>`;
    }
  }
  if (has('guarda-sois')) {
    const cols = ['#ff5a36', '#f2c230', '#39e0c0', '#f4f1ea', '#ff5a36'];
    const n = 7 + Math.round((sc.crowd || 0.3) * 8);
    for (let i = 0; i < n; i++) { const x = W * (0.08 + rnd() * 0.84); const y = ySand + (yShore - ySand) * (0.3 + rnd() * 0.36); L.sand += `<path d="M${r(x - 3.2)} ${r(y)}a3.2 3.2 0 0 1 6.400 0z" fill="${tone(cols[i % cols.length], 0.4)}"/>`; }
  }
  // gente na areia, conforme o movimento do pico
  const people = Math.round((sc.crowd || 0) * 26);
  for (let i = 0; i < people; i++) {
    const x = W * (0.05 + rnd() * 0.9); const y = ySand + (yShore - ySand) * (0.42 + rnd() * 0.44);
    L.sand += `<path d="M${r(x)} ${r(y)}v-2.600" stroke="${tone(['#1b2a33', '#7a3b1d', '#12343b'][i % 3], 0.5)}" stroke-width="1.2" stroke-linecap="round"/>`;
  }
  if (has('nevoa-salina')) L.sand += `<rect x="0" y="${r(ySand - H * 0.05)}" width="${W}" height="${r(H * 0.07)}" fill="#fff" opacity=".28"/><rect x="0" y="${r(ySand - H * 0.09)}" width="${W}" height="${r(H * 0.05)}" fill="#fff" opacity=".14"/>`;

  // ── mar ──
  const w = sc.water || { shallow: '#3fb7a3', deep: '#0d5a6e', clarity: 0.6 };
  const murk = (1 - (w.clarity ?? 0.6)) * 0.4;
  const shallow = mix(mix(mix(w.shallow, w.deep, murk), sky.sea, sky.seaAmt), sky.tint, sky.amt * 0.3);
  const deep = mix(mix(w.deep, sky.sea, sky.seaAmt * 0.35), sky.tint, sky.amt * 0.5);
  L.sea += `<defs><linearGradient id="@@w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shallow}"/><stop offset=".5" stop-color="${mix(shallow, deep, 0.62)}"/><stop offset="1" stop-color="${deep}"/></linearGradient></defs>`;
  let seaPath = `M-2 ${H + 2}L-2 ${r(shoreY(0))}`;
  for (let x = 0; x <= W; x += W / 16) seaPath += `L${r(x)} ${r(shoreY(x))}`;
  L.sea += `<path d="${seaPath}L${W + 2} ${H + 2}Z" fill="url(#@@w)"/>`;
  let foam = `M-2 ${r(shoreY(0))}`;
  for (let x = 0; x <= W; x += W / 16) foam += `L${r(x)} ${r(shoreY(x))}`;
  L.sea += `<path d="${foam}" stroke="#fff" stroke-width="2" fill="none" opacity="${sky.night ? 0.55 : 0.9}"/>`;
  if (has('recife-exposto')) {
    for (let i = 0; i < 7; i++) { const x = W * (0.1 + rnd() * 0.8); const y = yShore + H * (0.03 + rnd() * 0.05); const rw = 8 + rnd() * 10; L.sea += `<path d="M${r(x)} ${r(y)}q${r(rw / 2)} ${r(-3.5)} ${r(rw)} 0q${r(-rw / 2)} 2.200 ${r(-rw)} 0z" fill="${tone('#3b3a30', 0.8)}"/>`; }
  }
  if (has('piscinas-naturais')) {
    for (let i = 0; i < 5; i++) { const x = W * (0.12 + rnd() * 0.76); const y = yShore + H * (0.025 + rnd() * 0.04); const rw = 9 + rnd() * 9; L.sea += `<ellipse cx="${r(x)}" cy="${r(y)}" rx="${r(rw)}" ry="${r(2.2 + rnd() * 1.2)}" fill="${mix(shallow, '#ffffff', 0.42)}"/><path d="M${r(x - rw)} ${r(y + 1.5)}q${r(rw)} 3 ${r(rw * 2)} 0" stroke="${tone('#4a463f', 0.8)}" stroke-width="1.6" fill="none"/>`; }
  }
  // linhas de ondulação
  for (let i = 0; i < 4; i++) {
    const y = yShore + (H - yShore) * (0.16 + i * 0.1); const x = W * (0.05 + rnd() * 0.4); const len = W * (0.22 + rnd() * 0.3);
    L.sea += `<path d="M${r(x)} ${r(y)}q${r(len / 2)} ${r(-2)} ${r(len)} 0" stroke="#fff" stroke-width="1" fill="none" opacity=".22" stroke-linecap="round"/>`;
  }
  // brilho do sol ou da lua na água
  if (hour === 'por-do-sol' || hour === 'amanhecer' || sky.night) {
    for (let i = 0; i < 6; i++) { const y = yShore + (H - yShore) * (0.08 + i * 0.075); const ww = sunR * (0.9 + i * 0.26); L.sea += `<path d="M${r(sunX - ww / 2)} ${r(y)}h${r(ww)}" stroke="${sky.glow}" stroke-width="1.6" opacity="${r(0.5 - i * 0.05)}" stroke-linecap="round"/>`; }
  }

  // ── a onda em primeiro plano, descascando para o lado do pico ──
  const share = Number(beach.leftShare ?? 0.5);
  const yW = yShore + (H - yShore) * 0.62; const amp = (H - yShore) * 0.17;
  // Vista de cima: a linha da ondulação e a cunha de espuma que fica para trás do lábio.
  const foamC = sky.night ? '#d5dcec' : '#ffffff';
  const swell = (x0, x1) => `<path d="M${r(x0)} ${r(yW + 2)}Q${r((x0 + x1) / 2)} ${r(yW - amp * 0.5)} ${r(x1)} ${r(yW + 2)}" stroke="${foamC}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".9"/><path d="M${r(x0 + (x1 - x0) * 0.1)} ${r(yW + amp * 0.75)}Q${r((x0 + x1) / 2)} ${r(yW + amp * 0.3)} ${r(x1 - (x1 - x0) * 0.1)} ${r(yW + amp * 0.75)}" stroke="${foamC}" stroke-width="1.200" fill="none" stroke-linecap="round" opacity=".3"/>`;
  const wedge = (dir, xp, back) => {
    // dir = −1 descasca para a esquerda da imagem (esquerda do surfista), +1 para a direita
    const xb = xp - dir * back; const yp = yW - amp * 0.22;
    return `<path d="M${r(xp)} ${r(yp)}C${r(xp - dir * back * 0.3)} ${r(yp - amp * 0.5)} ${r(xp - dir * back * 0.7)} ${r(yW - amp * 1.5)} ${r(xb)} ${r(yW - amp * 1.75)}L${r(xb)} ${r(yW + amp * 0.3)}C${r(xp - dir * back * 0.6)} ${r(yW + amp * 0.05)} ${r(xp - dir * back * 0.25)} ${r(yp + amp * 0.2)} ${r(xp)} ${r(yp)}Z" fill="${foamC}" opacity=".96"/>`;
  };
  if (share >= 0.6) L.fore += swell(W * 0.06, W + 6) + wedge(-1, W * 0.5, W * 0.56);
  else if (share <= 0.4) L.fore += swell(-6, W * 0.94) + wedge(1, W * 0.5, W * 0.56);
  else {
    const g = W * 0.12; const xm = W * 0.5;
    L.fore += swell(W * 0.08, W * 0.92) + `<path d="M${r(xm - g)} ${r(yW - amp * 0.2)}Q${r(xm)} ${r(yW - amp * 2.1)} ${r(xm + g)} ${r(yW - amp * 0.2)}Q${r(xm)} ${r(yW + amp * 0.1)} ${r(xm - g)} ${r(yW - amp * 0.2)}Z" fill="${foamC}" opacity=".96"/>`;
  }

  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${L.sky}${L.far}${L.back}${L.point}${L.sand}${L.sea}${L.fore}</svg>`;
}

/** Horários que a ilustração sabe pintar. */
export const POSTCARD_HOURS = Object.keys(SKIES);
