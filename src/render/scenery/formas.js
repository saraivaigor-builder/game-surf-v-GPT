// MARÉ ALTA — cenário: as formas de que um litoral brasileiro é feito.
// Terreno (faixa de areia, serra, morro/ilha/costão, pedras) e adereços (prédios, casas, igreja, quiosques,
// coqueiros, árvores, guarda-sóis, gente, postes). Tudo escreve na mesma Malha; nada aqui conhece praia alguma.
//
// Coordenadas do contrato: +x à direita de quem olha da areia para o mar; z > 0 terra, z < 0 mar; y = altura.
// `costa(x)` devolve o z da linha d'água em cada x; "d" é a distância terra adentro a partir dela.
import { DEG, clamp, lerp, smooth } from '../../core/math.js';
import { TIPO } from './malha.js';
import { fbm, crista, ruido } from './ruido.js';

const TAU = Math.PI * 2;

// ───────────────────────────── paleta (RGB linear) ─────────────────────────────
export const PAL = {
  // Mata Atlântica: verde fechado, com manchas mais claras de copa nova
  atlantica: { mata: [0.016, 0.062, 0.028], mata2: [0.046, 0.118, 0.030], rocha: [0.150, 0.132, 0.112], rocha2: [0.085, 0.076, 0.068] },
  // Noronha na temporada de ondas: mata seca, verde-oliva puxando para o palha; rocha vulcânica escura
  noronha: { mata: [0.070, 0.105, 0.030], mata2: [0.125, 0.150, 0.045], rocha: [0.150, 0.126, 0.104], rocha2: [0.082, 0.072, 0.064] },
  // fonólito do Morro do Pico: cinza-acastanhado com manchas ocre
  fonolito: { mata: [0.070, 0.105, 0.030], mata2: [0.120, 0.140, 0.045], rocha: [0.300, 0.255, 0.190], rocha2: [0.170, 0.140, 0.105] },
  // gnaisse carioca: domo claro com escorrimentos escuros
  gnaisse: { mata: [0.018, 0.068, 0.030], mata2: [0.050, 0.124, 0.034], rocha: [0.300, 0.265, 0.220], rocha2: [0.120, 0.106, 0.092] },
  // costão paulista: granito escuro, molhado
  costao: { mata: [0.016, 0.062, 0.028], mata2: [0.046, 0.118, 0.030], rocha: [0.125, 0.110, 0.095], rocha2: [0.060, 0.054, 0.050] },
  restinga: [0.085, 0.150, 0.055], jundu: [0.200, 0.235, 0.085], capim: [0.240, 0.250, 0.110],
  tronco: [0.150, 0.115, 0.080], palma: [0.060, 0.150, 0.040], palma2: [0.110, 0.200, 0.050], amendoeira: [0.040, 0.120, 0.034],
  calcada: [0.400, 0.400, 0.390], asfalto: [0.035, 0.036, 0.040], urbano: [0.110, 0.105, 0.100], muro: [0.520, 0.500, 0.460],
  telha: [0.300, 0.105, 0.060], palha: [0.300, 0.230, 0.110], branco: [0.780, 0.780, 0.760], azulejo: [0.060, 0.130, 0.330],
  concreto: [0.420, 0.410, 0.390],
  fachadas: [[0.560, 0.540, 0.500], [0.470, 0.400, 0.320], [0.330, 0.340, 0.360], [0.600, 0.580, 0.560], [0.380, 0.310, 0.250], [0.250, 0.300, 0.340], [0.520, 0.450, 0.400]],
  casas: [[0.700, 0.680, 0.620], [0.640, 0.540, 0.380], [0.560, 0.620, 0.640], [0.720, 0.700, 0.680], [0.620, 0.420, 0.300]],
  sombreiros: [[0.750, 0.060, 0.040], [0.850, 0.550, 0.030], [0.040, 0.200, 0.600], [0.800, 0.800, 0.780], [0.050, 0.420, 0.220], [0.850, 0.250, 0.050], [0.100, 0.500, 0.650]],
  peles: [[0.300, 0.170, 0.100], [0.160, 0.085, 0.050], [0.450, 0.290, 0.190], [0.080, 0.045, 0.030]],
  roupas: [[0.700, 0.050, 0.040], [0.030, 0.100, 0.450], [0.020, 0.020, 0.025], [0.800, 0.780, 0.700], [0.850, 0.450, 0.020], [0.050, 0.350, 0.300], [0.650, 0.080, 0.300]],
  luzQuente: [1.0, 0.62, 0.26], luzFria: [0.80, 0.90, 1.0], luzBranca: [1.0, 0.92, 0.78],
};

const mix3 = (a, b, t, C) => { C[0] = lerp(a[0], b[0], t); C[1] = lerp(a[1], b[1], t); C[2] = lerp(a[2], b[2], t); };
const mul3 = (C, k) => { C[0] *= k; C[1] *= k; C[2] *= k; };

// ───────────────────────────── linha de costa ─────────────────────────────

/**
 * Linha d'água em arco: tangente à praia no pico (x = 0) e curvando até o ângulo dado, depois reta.
 * ad/ae > 0 curvam para o MAR (enseada: a costa avança ao longe); < 0 curvam para a terra (cabo).
 * rd/re = raio do arco de cada lado (m).
 */
export function costaArco({ rd = 1e9, ad = 0, re = 1e9, ae = 0, z0 = 0 } = {}) {
  const lado = (a, r, ang) => {
    const t = Math.tan(Math.abs(ang) * DEG), s = Math.sign(ang), xa = r * t;
    return a < xa ? -s * a * a / (2 * r) : -s * (xa * xa / (2 * r) + (a - xa) * t);
  };
  return (x) => z0 + (x >= 0 ? lado(x, rd, ad) : lado(-x, re, ae));
}

/**
 * Linha d'água de uma baía com CORREDOR DE SURFE no meio (contrato, seção 4.2): quase reta até |x| = c (a flecha
 * `f` afunda poucos metros nas bordas, para a areia não parecer régua) e só então fecha em arco de círculo de
 * raio rd/re até o ângulo ad/ae (graus, para o mar), seguindo reta dali em diante.
 */
export function costaBaia({ c = 300, f = 5, rd = 400, ad = 45, re = 400, ae = 45, z0 = 0 } = {}) {
  const t0 = Math.atan(2 * f / c), s0 = Math.sin(t0), c0 = Math.cos(t0);
  const lado = (a, r, angG) => {
    if (a <= c) return -f * (a / c) * (a / c);
    const ang = Math.max(angG * DEG, t0), b = a - c, xa = r * (Math.sin(ang) - s0);
    if (b < xa) { const sn = b / r + s0; return -f - r * (c0 - Math.sqrt(Math.max(0, 1 - sn * sn))); }
    return -f - r * (c0 - Math.cos(ang)) - (b - xa) * Math.tan(ang);
  };
  return (x) => z0 + (x >= 0 ? lado(x, rd, ad) : lado(-x, re, ae));
}

/** Colunas de x0 a x1, mais juntas perto do pico (x = 0) e espaçando com a distância. */
export function amostras(x0, x1, passo, cresc = 420) {
  const xs = [x0];
  let x = x0;
  while (x < x1 - 1e-3) {
    const p = passo * (1 + Math.abs(x) / cresc);
    x = Math.min(x1, x + p);
    if (x1 - x < p * 0.4) x = x1;
    xs.push(x);
  }
  return xs;
}

/** Ponto a `dist` metros do pico no rumo `rumo` (graus a partir do mar aberto, + para a direita). `linha` = distância do pico à areia. */
export function rumo(graus, dist, linha = 200) {
  const a = graus * DEG;
  return { x: dist * Math.sin(a), z: -linha - dist * Math.cos(a) };
}

// ───────────────────────────── faixa paralela à costa ─────────────────────────────

/** Grade com colunas em xs[] e linhas em ds[] (número ou função de x), apoiada na linha de costa. */
export function faixa(K, xs, ds, costa, alt, cor, o) {
  const nu = xs.length - 1, nv = ds.length - 1;
  const D = (j, x) => (typeof ds[j] === 'function' ? ds[j](x) : ds[j]);
  K.M.grade(nu, nv, (u, v, P) => {
    const i = Math.round(u * nu), j = Math.round(v * nv), x = xs[i], d = D(j, x);
    P[0] = x; P[2] = costa(x) + d; P[1] = alt(x, d, i, j);
  }, (u, v, P, N, C) => { const i = Math.round(u * nu), j = Math.round(v * nv); cor(C, P, N, i, j, xs[i]); }, o);
}

const FUNDOS = {
  // [a, b, y, classe, rugosidade]  →  d = a + b·W(x)
  restinga: (p) => [[5, 1, 3.1, 'jundu', 0.5], [14, 1, 3.9, 'rest', 1.6], [32, 1, 4.8, 'rest', 3.0], [80, 1, 6.0, 'mataB', 4.0], [p, 1, 7.0, 'mataB', 3.0]],
  jundu: (p) => [[6, 1, 3.0, 'jundu', 0.4], [16, 1, 3.6, 'jundu', 1.0], [30, 1, 6.5, 'mata', 4.5], [70, 1, 12.0, 'mata', 5.0], [p, 1, 15.0, 'mata', 4.0]],
  mata: (p) => [[3, 1, 2.9, 'jundu', 0.3], [8, 1, 9.0, 'mata', 4.5], [22, 1, 14.0, 'mata', 5.0], [70, 1, 17.0, 'mata', 5.0], [p, 1, 20.0, 'mata', 4.0]],
  urbana: (p) => [[0.8, 1, 3.1, 'muro'], [2, 1, 3.25, 'calc'], [10, 1, 3.25, 'calc'], [11, 1, 3.2, 'asf'], [29, 1, 3.2, 'asf'], [30, 1, 3.32, 'calc'], [36, 1, 3.32, 'urb'], [p, 1, 3.8, 'urb']],
  vila: (p) => [[5, 1, 3.1, 'jundu', 0.5], [12, 1, 3.5, 'rest', 1.2], [20, 1, 3.6, 'urb'], [p, 1, 4.2, 'urb']],
  falesia: (p, H) => [[2, 1, 2.9, 'fal', 0.6], [9, 1, 0.55 * H, 'fal', 4], [16, 1, H, 'falTopo', 3], [45, 1, H + 3, 'mataB', 3], [p, 1, H + 7, 'mataB', 3]],
};

/**
 * Faixa de areia seguindo a linha de costa, com o que vem logo atrás (restinga, mata, orla urbana, falésia).
 * o = { x0, x1, costa, larg (m ou função de x), fundo, prof (m de planície atrás), altura (falésia), passo, rios: [{x, larg, desvio}] }
 * Devolve a "praia": { costa, W(x), ySolo(x, d), x0, x1 } para apoiar adereços.
 */
export function praia(K, o) {
  const costa = o.costa, W0 = typeof o.larg === 'function' ? o.larg : () => (o.larg ?? 45);
  // a faixa é construída ao longo de z; onde a costa gira, tudo se alonga por S(x) para manter a largura medida na normal
  const S = (x) => { const m = (costa(x + 2) - costa(x - 2)) / 4; return Math.min(2.4, Math.sqrt(1 + m * m)); };
  const W = (x) => W0(x) * S(x);
  const xs = amostras(o.x0, o.x1, (o.passo ?? 9) / K.k, o.cresc ?? 420);
  const fundo = o.fundo || 'restinga', prof = o.prof ?? 260, H = o.altura ?? 36, areia = o.areia || K.areia, rios = o.rios || [];
  const L = [[-26, 0, -1.6, 'mol'], [-3, 0, -0.14, 'mol'], [1.6, 0, 0.12, 'mol'], [7, 0, 0.5, 'umi'], [13, 0, 0.95, 'sem'], [3, 0.55, 1.7, 'seca'], [0, 1, 2.5, 'seca'], ...FUNDOS[fundo](prof, H)];
  const D = (j, x) => (L[j][0] > 0 || L[j][1] > 0 ? L[j][0] * S(x) : L[j][0]) + L[j][1] * W(x);
  const ds = L.map((l, j) => (x) => D(j, x));
  const s = K.seed & 1023;
  const leito = (x, d) => {
    let k = 0;
    for (const r of rios) { const xc = r.x + (r.desvio || 0) * Math.max(0, d); k = Math.max(k, smooth(r.larg * 0.62, r.larg * 0.30, Math.abs(x - xc))); }
    return k;
  };
  const yBase = (x, d) => {
    for (let j = 1; j < L.length; j++) {
      const d1 = D(j, x);
      if (d <= d1 || j === L.length - 1) { const d0 = D(j - 1, x); return lerp(L[j - 1][2], L[j][2], clamp((d - d0) / (d1 - d0 || 1), 0, 1)); }
    }
    return L[L.length - 1][2];
  };
  faixa(K, xs, ds, costa, (x, d, i, j) => {
    const l = L[j];
    let y = l[2];
    if (l[4]) y += l[4] * (fbm(x / 7 + s, d / 9, 3, s + j) - 0.32) * 2;
    if (j >= 3 && j <= 6) y += (fbm(x / 60, d / 25 + 3, 2, s + 50) - 0.5) * 0.5;            // ondulação da areia seca
    if (rios.length && d > -4) { const k = leito(x, d); if (k > 0) y = lerp(y, -0.5, k); }
    return y;
  }, (C, P, N, i, j, x) => {
    const cl = L[j][3], d = D(j, x), n = fbm(x / 23 + s, d / 11, 2, s + 9);
    C[3] = TIPO.TERRENO; C[4] = 0; C[5] = 0; C[6] = 0;
    if (cl === 'mol' || cl === 'umi' || cl === 'sem' || cl === 'seca') {
      C[0] = areia[0]; C[1] = areia[1]; C[2] = areia[2];
      mul3(C, cl === 'seca' ? 0.93 + 0.12 * n : 1);
      C[3] = TIPO.AREIA; C[4] = cl === 'mol' ? 1 : cl === 'umi' ? 0.72 : cl === 'sem' ? 0.22 : 0;
      C[6] = fundo === 'urbana' ? smooth(0.2, 1, d / W(x)) : 0;
      if (rios.length && leito(x, d) > 0.5) C[4] = Math.max(C[4], 0.8);
    } else if (cl === 'jundu') { mix3(areia, n > 0.5 ? PAL.jundu : PAL.capim, 0.45 + 0.4 * n, C); C[4] = 0.55; }
    else if (cl === 'rest') { mix3(PAL.restinga, PAL.jundu, 0.25 * n, C); C[4] = 0.95; }
    else if (cl === 'mataB') { mix3(K.pal.mata, K.pal.mata2, n, C); mul3(C, 1.15); C[4] = 1; }
    else if (cl === 'mata') { mix3(K.pal.mata, K.pal.mata2, n, C); C[4] = 1; }
    else if (cl === 'fal') { mix3(K.pal.rocha, K.pal.rocha2, n, C); C[4] = 0.12 + 0.3 * smooth(0.55, 0.8, n); }
    else if (cl === 'falTopo') { mix3(K.pal.mata2, K.pal.rocha, 0.3 * n, C); C[4] = 0.8; }
    else {
      const c = cl === 'calc' ? PAL.calcada : cl === 'asf' ? PAL.asfalto : cl === 'muro' ? PAL.muro : PAL.urbano;
      C[0] = c[0]; C[1] = c[1]; C[2] = c[2]; C[3] = TIPO.LISO;
      if (cl === 'urb') mul3(C, 0.8 + 0.5 * n);
    }
  });
  // água do rio: lâmina parada por cima do leito (não depende de a folha do mar chegar até ali)
  for (const r of rios) {
    const segs = 4, d0 = -6, d1 = Math.min(prof, r.comp ?? 240), hw = r.larg * 0.36;
    for (let k = 0; k < segs; k++) {
      const da = lerp(d0, d1, k / segs), db = lerp(d0, d1, (k + 1) / segs);
      const xa = r.x + (r.desvio || 0) * Math.max(0, da), xb = r.x + (r.desvio || 0) * Math.max(0, db);
      K.M.placa([xa - hw, 0.07, costa(xa) + da], [xa + hw, 0.07, costa(xa) + da], [xb + hw, 0.07, costa(xb) + db], [xb - hw, 0.07, costa(xb) + db], [0, 1, 0], [0.1, 0.2, 0.2], TIPO.AGUA);
    }
  }
  // r(x, k): recuo de quem fica k metros atrás da areia (medidos na normal da costa)
  return { costa, W, S, r: (x, k) => W(x) + k * S(x), x0: o.x0, x1: o.x1, fundo, prof, ySolo: (x, d) => yBase(x, d), pt: (x, d) => ({ x, z: costa(x) + d, y: yBase(x, d) }) };
}

// ───────────────────────────── serra ─────────────────────────────

/**
 * Cordão de serra paralelo à costa: crista ondulada, espigões que descem em direção ao mar e vales entre eles.
 * o = { x0, x1, costa, d0, d1, alt (m ou função de x), seed, nx, nz, pal, esp (largura de um espigão, m), base, nu (0..1 rocha exposta) }
 */
export function serra(K, o) {
  const s = o.seed ?? 3, pal = o.pal || K.pal, lam = o.esp ?? 420, base = o.base ?? 4, nuR = o.nu ?? 0.12;
  const nx = Math.max(8, Math.round((o.nx ?? 60) * K.k)), nz = Math.max(3, Math.round((o.nz ?? 7) * K.k));
  const altF = typeof o.alt === 'function' ? o.alt : () => o.alt;
  const xs = [], ds = [];
  for (let i = 0; i <= nx; i++) xs.push(lerp(o.x0, o.x1, i / nx));
  for (let j = 0; j <= nz; j++) ds.push(lerp(o.d0, o.d1, Math.pow(j / nz, o.curva ?? 1)));
  const esp = (x) => crista(x / lam + s * 0.37, 0.37, 2, s);
  const altura = (x, d) => {
    const v = (d - o.d0) / (o.d1 - o.d0), e = esp(x);
    const H = altF(x) * (0.76 + 0.48 * fbm(x / (lam * 2.2) + s, 1.7, 3, s + 3));
    const rec = 0.24 * (1 - e), vv = clamp((v - rec) / (1 - rec), 0, 1);
    const sobe = Math.pow(Math.sin(Math.min(vv * 1.14, 1) * Math.PI / 2), 0.85);
    const desce = 1 - 0.4 * smooth(0.86, 1, vv);
    return base + H * sobe * desce * (0.80 + 0.20 * e) + (fbm(x / 60 + s, d / 60, 3, s + 7) - 0.5) * H * 0.12 * sobe;
  };
  const ar = o.ar ?? 0;
  faixa(K, xs, ds, o.costa, altura, (C, P, N, i, j, x) => {
    const e = esp(x), n = fbm(P[0] / 45 + s, P[2] / 45, 3, s + 21);
    const rocha = clamp(smooth(0.60, 0.42, N[1]) * (0.3 + nuR * 4) + smooth(1 - nuR, 1, n) * 0.8, 0, 1) * (nuR > 0 ? 1 : 0);
    mix3(pal.rocha, pal.rocha2, n, C);
    // maciço: cor do vértice = rocha; a mata sai da paleta da praia no material. ao: grota escura, espigão pegando luz
    C[3] = TIPO.MACICO + 0.9 * clamp(0.10 + 0.90 * e, 0, 1); C[4] = 1 - rocha; C[5] = ar; C[6] = 0;
  });
  if (o.mata) {
    // árvores emergentes na crista (a fileira mais alta de cada coluna da grade)
    const R = K.R, salto = Math.max(1, Math.round(1 / Math.max(0.3, K.kp)));
    for (let i = 0; i <= nx; i += salto) {
      for (const fx of [0, 0.5]) {
        const x = lerp(o.x0, o.x1, Math.min(1, (i + fx * salto) / nx));
        const xa = lerp(o.x0, o.x1, i / nx), xb = lerp(o.x0, o.x1, Math.min(nx, i + salto) / nx);
        let jm = 0, ym = -1e9;
        for (let j = 0; j <= nz; j++) { const y = altura(xa, ds[j]); if (y > ym) { ym = y; jm = j; } }
        if (fx > 0) ym = Math.min(ym, (ym + altura(xb, ds[jm])) / 2);          // entre colunas: a altura da malha, não a do campo
        const h = R.entre(13, 22) * (o.mataEsc ?? 1);
        if (!tufo(K, x, ym - 3, o.costa(x) + ds[jm], h, h * R.entre(0.8, 1.15), R() < 0.5 ? pal.mata : pal.mata2, ar)) return;
      }
    }
  }
}

// ───────────────────────────── morro, ilha, costão ─────────────────────────────

const PQ = { cone: [1.15, 1], pao: [2.6, 0.75], agulha: [0.5, 0.4], mesa: [0.62, 1], laje: [0.45, 1], domo: [0.8, 1] };

function perfil(tipo, v, p, q, o) {
  switch (tipo) {
    case 'cone': return Math.pow(1 - v, p);
    case 'pao': return Math.pow(Math.max(0, 1 - Math.pow(v, p)), q);                       // pão de açúcar: topo redondo, flancos quase a prumo
    case 'agulha': {                                                                       // talude côncavo + torre de topo rombudo
      const t = o.torre ?? 0.55;
      return (1 - t) * Math.pow(1 - v, o.talude ?? 1.2) + t * (1 - smooth(p * q, p, v));
    }
    case 'mesa': return smooth(1, p, v) * (0.88 + 0.12 * (1 - v));                         // topo chato, paredão
    case 'laje': return Math.pow(Math.max(0, 1 - v * v), p);
    default: return Math.pow(Math.max(0, 1 - v * v), p);                                   // domo
  }
}

/** Peso de um setor de azimute: 1 no rumo `ang` (graus, referencial local da elipse), 0 além de `larg` graus. */
function pesoSetor(s, ca, sa) {
  const d = Math.acos(clamp(ca * s.c + sa * s.s, -1, 1)) / DEG;
  return smooth(s.larg, s.larg * 0.35, d);
}

/**
 * Campo de alturas polar de um morro. Além do perfil radial, `setores` deforma o morro POR AZIMUTE — é o que tira a
 * forma do sólido de revolução: cada setor { ang (graus, no MUNDO: 0 = +x, 90 = terra, −90 = mar), larg, k (alonga ou
 * encurta o flanco), p, q (perfil daquele lado), h (fator de altura), nu (rocha nua, 0..1), v0, v1 (faixa radial da
 * rocha nua), casas (0..1, casario na encosta) }.
 */
function campo(o) {
  const s = o.seed ?? 1, lob = o.lobos ?? 0.16, rug = o.rug ?? 0.2, sul = o.sulcos ?? 0.22, nsul = (o.nsulcos ?? 5) * 0.32;
  const pq = PQ[o.perfil] || PQ.domo, p0 = o.p || pq[0], q0 = o.q || pq[1], rot = (o.rot ?? 0) * DEG;
  const ond = o.ond ?? 0, ondF = (o.rx ?? 300) / (o.ondLam ?? 170);
  const set = (o.setores || []).map((t) => ({ ...t, c: Math.cos(t.ang * DEG - rot), s: Math.sin(t.ang * DEG - rot) }));
  const F = {
    cg: 1, p: p0, q: q0, ks: 1, hs: 1, nu: 0, casas: 0, _ca: 2, _sa: 2,
    dir(ca, sa) {
      if (ca === F._ca && sa === F._sa) return;
      F._ca = ca; F._sa = sa;
      let p = p0, q = q0, ks = 1, hs = 1;
      for (const t of set) {
        const w = pesoSetor(t, ca, sa);
        if (w <= 0) continue;
        if (t.p != null) p = lerp(p, t.p, w);
        if (t.q != null) q = lerp(q, t.q, w);
        if (t.k != null) ks *= lerp(1, t.k, w);
        if (t.h != null) hs *= lerp(1, t.h, w);
      }
      F.p = p; F.q = q; F.ks = ks; F.hs = hs;
    },
    /** rocha nua e casario pedidos pelos setores naquele ponto (v = raio 0..1) */
    capa(ca, sa, v) {
      let nu = 0, casas = 0;
      for (const t of set) {
        if (!t.nu && !t.casas) continue;
        const w = pesoSetor(t, ca, sa) * smooth((t.v0 ?? 0) - 0.08, (t.v0 ?? 0) + 0.04, v) * smooth((t.v1 ?? 1) + 0.08, (t.v1 ?? 1) - 0.04, v);
        nu += w * (t.nu ?? 0); casas = Math.max(casas, w * (t.casas ?? 0));
      }
      F.nu = nu; F.casas = casas;
    },
    k: (ca, sa) => { F.dir(ca, sa); return (1 + lob * 2 * (fbm(ca * 1.2 + 3.1 * s, sa * 1.2 + 1.7 * s, 3, s) - 0.5)) * F.ks; },
    y: (ca, sa, v) => {
      F.dir(ca, sa);
      const f = perfil(o.perfil, v, F.p, F.q, o);
      const cg = F.cg = crista(ca * nsul + s, sa * nsul - s, 2, s + 5);
      const n = fbm(ca * v * 2.4 + s, sa * v * 2.4 + s * 2.3, 3, s + 11);
      let y = o.h * F.hs * f * (1 - sul * (1 - cg) * 4 * v * (1 - v)) * (1 + rug * (n - 0.5) * 2 * Math.min(1, v * 3));
      // crista ondulada ao longo do eixo maior (cordão, costão comprido): sem isso o topo é uma régua
      if (ond) y *= 1 + ond * 2 * (fbm(ca * v * ondF + s * 1.3, 0.37, 2, s + 77) - 0.5);
      if (o.cumes) for (const c of o.cumes) {           // cume secundário: { ang (graus, local), r (0..1), larg (0..1), h (m) }
        const a = c.ang * DEG, dx = ca * v - Math.cos(a) * c.r, dz = sa * v - Math.sin(a) * c.r, q = (dx * dx + dz * dz) / (c.larg * c.larg);
        if (q < 1) y = Math.max(y, y * 0.4 + c.h * Math.pow(1 - q, c.p ?? 0.9));
      }
      return (o.y0 ?? 0) + y - (o.base ?? 3) * smooth(0.72, 1, v);
    },
  };
  return F;
}

/**
 * Morro, ilha, costão ou pedra sobre uma elipse. Grade polar: as gargantas descem em raios, como em domo de
 * gnaisse e cone vulcânico, e a silhueta fica redonda com poucos triângulos.
 * o = { x, z, rx, rz, rot (graus), h, perfil ('domo'|'pao'|'cone'|'agulha'|'mesa'|'laje'), p, q, torre, talude, seed, lobos, rug,
 *       sulcos, nsulcos, cumes, ond (0..1: ondulação da crista ao longo do eixo maior), ondLam (m), setores (ver campo), aneis (expoente: > 1 junta os anéis da grade no cume), y0 (altura do
 *       terreno em volta), base (quanto a borda afunda), ns, nr, pal, veg (0..1), incl (limiar de inclinação para rocha
 *       nua), cumeNu (0..1: fração de cima do morro em rocha nua), faixa (m de rocha lavada acima da água), mar (0..1
 *       exposição: espuma na base), ar (distância atmosférica extra: plano de fundo), mata (passo das copas no contorno) }
 * Devolve função alt(x, z) → y do morro naquele ponto (ou null fora dele), para apoiar adereços.
 */
export function morro(K, o) {
  const s = o.seed ?? 1, rot = (o.rot ?? 0) * DEG, cr = Math.cos(rot), sr = Math.sin(rot), pal = o.pal || K.pal;
  const ns = Math.max(6, Math.round((o.ns ?? 26) * K.k)), nr = Math.max(3, Math.round((o.nr ?? 8) * K.k));
  const F = campo(o), veg = o.veg ?? 1, incl = o.incl ?? 0.66, fx = o.faixa ?? 6, mar = o.mar ?? 0, ar = o.ar ?? 0;
  const an = o.aneis ?? 1, cumeNu = o.cumeNu ?? 0, areia = o.chao === 'areia';
  o = livraCorredor(K, o, F, ns, nr, cr, sr);
  K.M.grade(ns, nr, (u, v, P) => {
    const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), kk = F.k(ca, sa), w = an === 1 ? v : Math.pow(v, an);
    const lx = ca * w * kk * o.rx, lz = sa * w * kk * o.rz;
    P[0] = o.x + lx * cr - lz * sr; P[2] = o.z + lx * sr + lz * cr; P[1] = F.y(ca, sa, w);
  }, (u, v, P, N, C) => {
    const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), w = an === 1 ? v : Math.pow(v, an);
    const cg = crista(ca * (o.nsulcos ?? 5) * 0.32 + s, sa * (o.nsulcos ?? 5) * 0.32 - s, 2, s + 5);
    const n = fbm(P[0] / 34 + s, P[2] / 34, 3, s + 21), n2 = fbm(P[0] / 90 + s, P[1] / 40 + P[2] / 90, 2, s + 33);
    if (areia) { C[0] = pal.rocha[0]; C[1] = pal.rocha[1]; C[2] = pal.rocha[2]; C[3] = TIPO.AREIA; C[4] = smooth(1.2, 0.2, P[1]); C[5] = 0; C[6] = 0; return; }
    F.capa(ca, sa, w);
    let rocha = smooth(incl, incl - 0.2, N[1]);
    if (mar > 0) rocha = Math.max(rocha, smooth(fx, fx * 0.45, P[1]));
    if (cumeNu > 0) rocha = Math.max(rocha, smooth(cumeNu + 0.10, cumeNu - 0.06, w));
    rocha = clamp(rocha + (n - 0.5) * 0.55 + (1 - veg) + F.nu, 0, 1);
    mix3(pal.rocha, pal.rocha2, n2, C);
    C[3] = TIPO.MACICO + 0.9 * clamp(0.12 + 0.88 * cg, 0, 1);
    C[4] = (1 - rocha) + (rocha < 0.5 ? F.casas : 0); C[5] = ar; C[6] = mar * smooth(9, 2.5, P[1]);
  }, { polo: true, fecha: true, corte: o.corte ?? -0.5 });
  const alt = (x, z) => {
    const dx = x - o.x, dz = z - o.z, ex = (dx * cr + dz * sr) / o.rx, ez = (-dx * sr + dz * cr) / o.rz, r = Math.hypot(ex, ez);
    if (r < 1e-6) return F.y(1, 0, 0);
    const ca = ex / r, sa = ez / r, v = r / F.k(ca, sa);
    return v > 1 ? null : F.y(ca, sa, v);
  };
  alt.x = o.x; alt.z = o.z;                                     // posição final (o corredor pode ter empurrado)
  // altura NA MALHA (interpolada entre os vértices da grade): o campo analítico tem calombos que a grade não amostra,
  // e o que se apoia nele (copas) ficaria flutuando acima da superfície desenhada
  alt.malha = (x, z) => {
    const dx = x - o.x, dz = z - o.z, ex = (dx * cr + dz * sr) / o.rx, ez = (-dx * sr + dz * cr) / o.rz, r = Math.hypot(ex, ez);
    let a = Math.atan2(ez, ex); if (a < 0) a += TAU;
    const fu = a / TAU * ns, iu = Math.floor(fu), tu = fu - iu, a0 = (iu % ns) / ns * TAU, a1 = ((iu + 1) % ns) / ns * TAU;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), w = r / lerp(F.k(c0, s0), F.k(c1, s1), tu);
    if (w > 1) return null;
    const fj = Math.pow(w, 1 / an) * nr, j0 = Math.min(nr - 1, Math.floor(fj)), tv = fj - j0, w0 = Math.pow(j0 / nr, an), w1 = Math.pow((j0 + 1) / nr, an);
    return lerp(lerp(F.y(c0, s0, w0), F.y(c1, s1, w0), tu), lerp(F.y(c0, s0, w1), F.y(c1, s1, w1), tu), tv);
  };
  if (o.mata) mataNoContorno(K, o, alt);
  return alt;
}

/**
 * Corredor de surfe (contrato, seção 4.2): nada acima da água em |x| ≤ hw e zF ≤ z ≤ zN. Se a pegada do morro
 * invade o corredor, ele é empurrado para fora: de lado ('x'), mar afora ('z'), para a areia ('praia') ou pelo
 * menor dos dois primeiros ('auto', o padrão). Confere os mesmos vértices que a grade vai gerar.
 */
function livraCorredor(K, o, F, ns, nr, cr, sr) {
  const C = K.cor, modo = o.livre ?? 'auto';
  if (!C || modo === false) return o;
  const hw = C.hw + (C.folgaX ?? 12), zF = C.zF - (C.folgaZ ?? 25), zN = C.zN + 2;
  const lado = o.lado ?? (o.x >= 0 ? 1 : -1);
  let viola = false, ex = 0, ez = 0, ep = 0;                    // empurrão necessário: de lado, mar afora, para a areia
  const olha = (x, z) => {
    const inX = Math.abs(x) < hw, inZ = z > zF && z < zN;
    if (inX && inZ) viola = true;
    if (inZ) ex = Math.max(ex, hw - lado * x);
    if (inX) { ez = Math.max(ez, z - zF); ep = Math.max(ep, zN - z); }
  };
  // a pegada é conferida nos vértices da malha E ao longo das arestas entre eles (anel, raio e diagonais): um
  // triângulo grande pode cortar o canto do corredor com os três vértices do lado de fora
  const P = [];
  for (let i = 0; i < ns; i++) {
    const a = (i / ns) * TAU, ca = Math.cos(a), sa = Math.sin(a), kk = F.k(ca, sa), l = [[o.x, o.z]];
    for (let j = 1; j <= nr; j++) {
      const v = Math.pow(j / nr, o.aneis ?? 1), lx = ca * v * kk * o.rx, lz = sa * v * kk * o.rz;
      l.push([o.x + lx * cr - lz * sr, o.z + lx * sr + lz * cr]);
    }
    P.push(l);
  }
  const aresta = (p, q) => { for (let t = 0.2; t < 0.99; t += 0.2) olha(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t); };
  for (let i = 0; i < ns; i++) {
    const A = P[i], B = P[(i + 1) % ns];
    for (let j = 0; j <= nr; j++) {
      olha(A[j][0], A[j][1]);
      if (j > 0) aresta(A[j], B[j]);
      if (j < nr) { aresta(A[j], A[j + 1]); aresta(A[j], B[j + 1]); aresta(B[j], A[j + 1]); }
    }
  }
  if (!viola) return o;
  if (modo === 'praia') return desloca(K, o, 0, ep);
  if (modo === 'x') return desloca(K, o, lado * ex, 0);
  if (modo === 'z') return desloca(K, o, 0, -ez);
  if (o.z > zN) return ep <= ex ? desloca(K, o, 0, ep) : desloca(K, o, lado * ex, 0);       // morro de terra não vai para o mar
  return ex <= ez ? desloca(K, o, lado * ex, 0) : desloca(K, o, 0, -ez);
}
function desloca(K, o, dx, dz) {
  if (K.empurrados && Math.hypot(dx, dz) > 0.5) K.empurrados.push({ nome: o.nome || o.perfil || 'morro', x: Math.round(o.x), z: Math.round(o.z), dx: Math.round(dx), dz: Math.round(dz) });
  return { ...o, x: o.x + dx, z: o.z + dz };
}

/** Tufo de copa: o que faz a crista de um morro de mata ler como árvore contra o céu. `ar` = plano atmosférico do morro. */
export function tufo(K, x, y, z, h, r, cor, ar = 0) {
  // copa de topo rombudo (3 lados, 7 triângulos): de longe a silhueta é um calombo, não um dente
  const M = K.M, R = K.R;
  if (!M.cabe(7)) return false;
  const a0 = R() * TAU, k = R.entre(0.75, 1.1), b = [], t = [];
  for (let i = 0; i < 3; i++) {
    const a = a0 + (i / 3) * TAU, rr = r * R.entre(0.85, 1.2), ca = Math.cos(a), sa = Math.sin(a);
    b.push(M.v(x + ca * rr, y + h * R.entre(0.05, 0.25), z + sa * rr, ca * 0.8, 0.5, sa * 0.8, cor[0] * k, cor[1] * k, cor[2] * k, TIPO.COPA, 0, ar, 0.3));
    const a2 = a + TAU / 6, r2 = r * R.entre(0.40, 0.58), c2 = Math.cos(a2), s2 = Math.sin(a2);
    t.push(M.v(x + c2 * r2, y + h * R.entre(0.86, 1), z + s2 * r2, c2 * 0.4, 0.9, s2 * 0.4, cor[0] * k * 1.25, cor[1] * k * 1.25, cor[2] * k * 1.25, TIPO.COPA, 0, ar, 0.5));
  }
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; M.tri(b[i], b[j], t[i]); M.tri(t[i], b[j], t[j]); }
  M.tri(t[0], t[1], t[2]);
  return true;
}

/**
 * Copas no CONTORNO do morro, como ele é visto de quem surfa: de dois pontos de vista dentro do corredor, lança raios
 * em leque sobre o morro e planta uma copa onde cada raio encontra a linha do céu. A copa tem o tamanho de uma árvore
 * (cresce pouco com a distância, só para não sumir no pixel): é ela que dá a escala e faz o morro parecer grande e
 * longe. Não planta em paredão de rocha nem na faixa lavada.
 */
function mataNoContorno(K, o, alt) {
  const R = K.R, pal = o.pal || K.pal, hw = K.cor ? K.cor.hw : 300, raio = Math.max(o.rx, o.rz) * 1.25;
  const passo0 = (o.mata === true ? 16 : o.mata) / Math.max(0.4, K.kp), ymin = o.mataMin ?? Math.max(8, (o.faixa ?? 6) + 3), incl = (o.incl ?? 0.66) - 0.14;
  const olhos = o.olhos || [{ x: -hw * 0.55, z: -150 }, { x: hw * 0.55, z: -150 }];
  for (let e = 0; e < olhos.length; e++) {
    const ex = olhos[e].x, ez = olhos[e].z, dx = alt.x - ex, dz = alt.z - ez, D = Math.hypot(dx, dz);
    if (D < raio * 1.05) continue;
    if (e > 0 && D > 1400) break;                                // de longe os dois pontos de vista dão o mesmo contorno
    const th0 = Math.atan2(dz, dx), meio = Math.asin(Math.min(0.98, raio / D)), passo = Math.max(passo0, D * 0.008);
    const n = Math.min(Math.round(40 * Math.max(0.5, K.kp)), Math.max(5, Math.round(2 * meio * D / passo))), dt = 2 * raio / 18;
    for (let i = 0; i < n; i++) {
      const th = th0 + meio * (2 * (i + R.entre(0.2, 0.8)) / n - 1), c = Math.cos(th), sn = Math.sin(th);
      let melhor = -1e9, bx = 0, bz = 0, by = 0;
      for (let t = D - raio; t <= D + raio; t += dt) {
        const x = ex + c * t, z = ez + sn * t, y = alt(x, z);
        if (y == null) continue;
        const el = (y - 2) / t;
        if (el > melhor) { melhor = el; bx = x; bz = z; by = y; }
      }
      const ym = alt.malha(bx, bz);
      if (ym == null) continue;
      by = Math.min(by, ym);
      if (by < ymin) continue;
      const ya = alt(bx + 5, bz), yb = alt(bx - 5, bz), yc = alt(bx, bz + 5), yd = alt(bx, bz - 5);
      if (ya == null || yb == null || yc == null || yd == null) continue;
      const gx = (ya - yb) / 10, gz = (yc - yd) / 10;
      if (1 / Math.sqrt(1 + gx * gx + gz * gz) < incl) continue;  // paredão: rocha, sem árvore
      const h = clamp(D * 0.0062, 5, 12) * (o.mataEsc ?? 1) * R.entre(0.75, 1.3);
      if (!tufo(K, bx, by - h * 0.42, bz, h, h * R.entre(1.0, 1.5), R() < 0.5 ? pal.mata : pal.mata2, o.ar ?? 0)) return;
    }
  }
}

/** Ilha: morro com a base lavada pelo mar. */
export const ilha = (K, o) => morro(K, { mar: 1, base: 3, faixa: 5, ...o });

/** Punhado de pedras soltas (costão desmoronado, laje aflorando, recife exposto). */
export function pedras(K, o) {
  const R = K.R, n = Math.max(2, Math.round((o.n ?? 8) * (0.5 + 0.5 * K.kp)));
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * (o.raio ?? 40), t = R.entre(o.tam ? o.tam[0] : 3, o.tam ? o.tam[1] : 9);
    if (!K.M.cabe(18)) return;
    morro(K, {
      x: o.x + Math.cos(a) * d * (o.alonga ?? 1), z: o.z + Math.sin(a) * d, rx: t * R.entre(0.8, 1.5), rz: t * R.entre(0.8, 1.4), rot: R() * 180,
      h: t * (o.achata ?? 0.55) * R.entre(0.6, 1.2), perfil: o.perfil || 'laje', p: 0.5, seed: (o.seed ?? 7) + i * 13, lobos: 0.25, rug: 0.3, sulcos: 0,
      ns: 6 / K.k, nr: 3 / K.k, pal: o.pal, veg: 0, mar: o.mar ?? 1, faixa: 2, base: o.base ?? 1.5, y0: o.y0 ?? 0, livre: o.livre, lado: o.lado,
    });
  }
}

// ───────────────────────────── construções ─────────────────────────────

/**
 * Fileira de prédios acompanhando a costa atrás da areia. Longe do pico, quarteirões inteiros viram um volume só.
 * o = { x0, x1, d (recuo da linha d'água; padrão W + 40), alt: [min, max], larg: [min, max], prof, vago: [min, max], cores, y, longe (fator de escala ao longe) }
 */
export function predios(K, B, o) {
  const R = K.R, M = K.M, alt = o.alt || [30, 45], larg = o.larg || [16, 30], vago = o.vago || [3, 9], prof = o.prof ?? 18, cores = o.cores || PAL.fachadas;
  let x = o.x0;
  while (x < o.x1) {
    const dist = Math.abs(x), esc = dist > 1100 ? 2.6 : dist > 500 ? 1.6 : 1;
    const w = R.entre(larg[0], larg[1]) * esc, g = R.entre(vago[0], vago[1]) * (esc > 1 ? 0.5 : 1);
    const ck = 1 / B.S(x), xc = x + w * ck / 2;                  // o passo é medido ao longo da costa, não de x
    if (xc > o.x1) break;
    const rot = Math.atan((B.costa(xc + 6) - B.costa(xc - 6)) / 12), d = B.r(xc, (o.d ?? 40) + prof / 2) - (o.d != null ? B.W(xc) : 0);
    const y0 = o.y ?? B.ySolo(xc, d), h = Math.max(6, Math.round(R.entre(alt[0], alt[1]) * (R() < 0.22 ? R.entre(0.55, 0.8) : 1) / 3) * 3), cor = R.escolhe(cores);
    if (!M.caixa(xc, y0 - 0.5, B.costa(xc) + d, w, h + 0.5, prof, rot, cor, { tipo: TIPO.FACHADA, par: R(), vao: o.vao ?? 3.4, andar: 3, teto: [0.16, 0.16, 0.17] })) return;
    if (esc === 1 && h > 14 && R() < 0.55 && M.cabe(10)) M.caixa(xc + R.entre(-0.2, 0.2) * w, y0 + h, B.costa(xc) + d + prof * 0.15, w * 0.3, 2.6, prof * 0.35, rot, [0.30, 0.30, 0.30]);
    x += (w + g) * ck;
  }
}

/** Casas baixas com telhado de barro, espalhadas atrás da restinga (vila de praia). */
export function casas(K, B, o) {
  const R = K.R, n = Math.max(2, Math.round((o.n ?? 20) * K.kp));
  for (let i = 0; i < n; i++) {
    if (!K.M.cabe(16)) return;
    const x = R.entre(o.x0, o.x1), d = R.entre(o.d0, o.d1) * B.S(x), w = R.entre(7, 13), p = R.entre(6, 9), h = R() < (o.sobrado ?? 0.3) ? 6 : 3.2;
    const rot = Math.atan((B.costa(x + 6) - B.costa(x - 6)) / 12) + (R() < 0.3 ? Math.PI / 2 : 0), y = o.y ?? B.ySolo(x, d), z = B.costa(x) + d;
    K.M.caixa(x, y - 0.4, z, w, h + 0.4, p, rot, R.escolhe(PAL.casas), { tipo: TIPO.FACHADA, par: R(), vao: 3.2, andar: 3.1, teto: PAL.telha });
    K.M.telhado2(x, y + h, z, w, p, 1.6, rot, PAL.telha);
    if (R() < 0.5) K.M.luz(x, y + 3, z - p / 2 - 1, PAL.luzQuente, 1.1);
  }
}

/** Quiosque de praia: caixa aberta com cobertura de quatro águas (palha ou telha). */
export function quiosque(K, x, y, z, rot = 0, o = {}) {
  const w = o.larg ?? 6, p = o.prof ?? 4.5, cor = o.palha ? PAL.palha : (o.cor || PAL.telha);
  if (!K.M.cabe(14)) return false;
  K.M.caixa(x, y, z, w * 0.8, 2.5, p * 0.8, rot, o.parede || [0.55, 0.5, 0.42]);
  K.M.cone(x, y + 2.5, z, Math.max(w, p) * 0.78, o.palha ? 2.2 : 1.5, 4, cor, { rot: rot + Math.PI / 4 });
  K.M.luz(x, y + 2.3, z - p * 0.5, PAL.luzQuente, 1.6);
  return true;
}

/** Posto de salva-vidas carioca: volume de concreto sobre pilotis, com a caixa do mirante em cima. */
export function posto(K, x, y, z, rot = 0) {
  if (!K.M.cabe(30)) return;
  K.M.caixa(x, y, z, 3.2, 3.2, 3.2, rot, [0.5, 0.5, 0.5]);
  K.M.caixa(x, y + 3.2, z, 7.5, 3.0, 6, rot, [0.72, 0.72, 0.70], { tipo: TIPO.FACHADA, par: 0.3, vao: 2.5, andar: 3 });
  K.M.caixa(x, y + 6.2, z, 3.4, 2.4, 3.4, rot, [0.70, 0.36, 0.05]);
  K.M.luz(x, y + 6.5, z - 3, PAL.luzFria, 2.2);
}

/**
 * Igreja colonial branca: nave de duas águas, torre sineira com coruchéu e adro murado.
 * rot = 0 põe a fachada virada para −z (para o mar). `torre` = lado da torre (−1 esquerda de quem olha a fachada, +1 direita).
 */
export function igreja(K, x, y, z, rot = 0, o = {}) {
  const M = K.M, e = o.escala ?? 1, ca = Math.cos(rot), sa = Math.sin(rot), lado = o.torre ?? 1;
  const at = (lx, lz) => [x + lx * ca - lz * sa, z + lx * sa + lz * ca];
  if (!M.cabe(60)) return;
  const adro = at(0, 2 * e);
  M.caixa(adro[0], y - 3, adro[1], 26 * e, 3.6, 34 * e, rot, [0.62, 0.60, 0.55]);                               // adro/muro de arrimo
  const nave = at(0, 5 * e);
  M.caixa(nave[0], y, nave[1], 9.5 * e, 8.5 * e, 20 * e, rot, PAL.branco, { teto: PAL.telha });          // cal lisa: sem malha de janelas
  M.telhado2(nave[0], y + 8.5 * e, nave[1], 20 * e, 9.5 * e, 3.4 * e, rot + Math.PI / 2, PAL.telha, 0.3);
  const tor = at(lado * 6.6 * e, -3.2 * e);
  M.caixa(tor[0], y, tor[1], 4.4 * e, 14.5 * e, 4.4 * e, rot, PAL.branco, { teto: PAL.branco });
  M.caixa(tor[0], y + 10.2 * e, tor[1], 4.6 * e, 2.4 * e, 4.6 * e, rot, [0.10, 0.16, 0.30]);                    // vão do sino, em sombra azulada
  M.cone(tor[0], y + 14.5 * e, tor[1], 3.2 * e, 4.2 * e, 4, PAL.branco, { rot: rot + Math.PI / 4 });
  const fr = at(0, -5.2 * e);                                                                                    // frontão
  M.caixa(fr[0], y + 8.5 * e, fr[1], 9.5 * e, 2.6 * e, 0.7 * e, rot, PAL.branco);
  M.luz(fr[0], y + 5 * e, fr[1] - 4 * ca * e, PAL.luzBranca, 4.5);
  M.luz(tor[0], y + 11 * e, tor[1] - 3 * ca * e, PAL.luzBranca, 3.5);
}

/** Poste monumental de surfe noturno: mastro com bateria de projetores. `alvo` (opcional) = { x, z } para onde aponta. */
export function refletor(K, x, y, z, h = 28, n = 4) {
  if (!K.M.cabe(20)) return;
  K.M.caixa(x, y, z, 0.7, h, 0.7, 0, [0.30, 0.31, 0.33]);
  K.M.caixa(x, y + h, z, 4.2, 1.6, 0.8, 0, [1.0, 0.98, 0.92], { tipo: TIPO.LISO, par: 1 });
  for (let i = 0; i < n; i++) K.M.luz(x + (i - (n - 1) / 2) * 1.2, y + h + 0.8, z - 0.5, [1.0, 0.98, 0.92], 7);
}

/** Luzes de rua ao longo da orla (só os pontos de luz; o poste some na escala). */
export function postes(K, B, o) {
  const passo = (o.passo ?? 34) / Math.max(0.5, K.kp);
  for (let x = o.x0; x < o.x1;) {
    const d = o.d != null ? o.d * B.S(x) : B.r(x, 12);
    K.M.luz(x, (o.y ?? B.ySolo(x, d)) + (o.alt ?? 8), B.costa(x) + d, o.cor || PAL.luzQuente, o.tam ?? 1.7);
    x += passo * (1 + Math.abs(x) / 600) / B.S(x);
  }
}

/** Luzes espalhadas numa encosta (comunidade no morro, vila ao longe). alt(x, z) dá o chão. */
export function luzesEncosta(K, o) {
  const R = K.R, n = Math.max(4, Math.round((o.n ?? 60) * (0.4 + 0.6 * K.kp)));
  for (let i = 0; i < n; i++) {
    const x = o.x + R.entre(-1, 1) * o.rx, z = o.z + R.entre(-1, 1) * o.rz, y = o.alt ? o.alt(x, z) : o.y;
    if (y == null || y < (o.ymin ?? 2) || y > (o.ymax ?? 1e9)) continue;
    K.M.luz(x, y + 1.5, z, R() < 0.8 ? PAL.luzQuente : PAL.luzFria, (o.longe ? -1 : 1) * (o.tam ?? 2));
  }
}

// ───────────────────────────── vegetação e gente ─────────────────────────────

/** Coqueiro: tronco fino levemente tombado e nove folhas em arco. 31 triângulos. */
export function coqueiro(K, x, y, z, h = 9) {
  const M = K.M, R = K.R;
  if (!M.cabe(31)) return false;
  const a0 = R() * TAU, tomba = R.entre(0.04, 0.16) * h, tx = x + Math.cos(a0) * tomba, tz = z + Math.sin(a0) * tomba, ty = y + h;
  const T = PAL.tronco;
  for (const [ox, oz] of [[0.17, 0], [0, 0.17]]) {
    const a = M.v(x - ox, y, z - oz, 0, 0.3, -1, T[0], T[1], T[2], TIPO.COPA, 0, 0, 0), b = M.v(x + ox, y, z + oz, 0, 0.3, -1, T[0], T[1], T[2], TIPO.COPA, 0, 0, 0);
    const c = M.v(tx + ox * 0.7, ty, tz + oz * 0.7, 0, 0.3, -1, T[0], T[1], T[2], TIPO.COPA, 0.5, 0, 0), d = M.v(tx - ox * 0.7, ty, tz - oz * 0.7, 0, 0.3, -1, T[0], T[1], T[2], TIPO.COPA, 0.5, 0, 0);
    M.quad(a, b, c, d);
  }
  const nf = 9, L = h * R.entre(0.36, 0.46), w = L * 0.20;
  for (let i = 0; i < nf; i++) {
    const a = a0 + (i / nf) * TAU + R.entre(-0.2, 0.2), dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    const sobe = R.entre(0.10, 0.34), cai = R.entre(0.18, 0.5), c = R() < 0.5 ? PAL.palma : PAL.palma2, k = R.entre(0.8, 1.15);
    const mx = tx + dx * L * 0.5, my = ty + L * sobe, mz = tz + dz * L * 0.5, ex = tx + dx * L, ey = ty + L * (sobe - cai), ez = tz + dz * L;
    const nx = -dx * 0.35, nz = -dz * 0.35;
    const r0 = M.v(tx - px * w * 0.25, ty, tz - pz * w * 0.25, nx, 0.9, nz, c[0] * k, c[1] * k, c[2] * k, TIPO.COPA, 0.5, 0, 0.6);
    const r1 = M.v(tx + px * w * 0.25, ty, tz + pz * w * 0.25, nx, 0.9, nz, c[0] * k, c[1] * k, c[2] * k, TIPO.COPA, 0.5, 0, 0.6);
    const m0 = M.v(mx - px * w * 0.5, my, mz - pz * w * 0.5, dx * 0.2, 0.95, dz * 0.2, c[0] * k, c[1] * k, c[2] * k, TIPO.COPA, 0.8, 0, 0.8);
    const m1 = M.v(mx + px * w * 0.5, my, mz + pz * w * 0.5, dx * 0.2, 0.95, dz * 0.2, c[0] * k, c[1] * k, c[2] * k, TIPO.COPA, 0.8, 0, 0.8);
    const t = M.v(ex, ey, ez, dx * 0.6, 0.7, dz * 0.6, c[0] * k, c[1] * k, c[2] * k, TIPO.COPA, 1, 0, 1);
    M.tri(r0, r1, m1); M.tri(r0, m1, m0); M.tri(m0, m1, t);
  }
  return true;
}

/** Árvore de copa larga (amendoeira, figueira, borda de mata): elipsoide de poucos lados com o tronco embaixo. */
export function arvore(K, x, y, z, h = 9, raio = 5, cor = PAL.amendoeira, seg = 6) {
  const M = K.M, R = K.R, nt = seg * 4 + seg + 2;
  if (!M.cabe(nt)) return false;
  const T = PAL.tronco, yc = y + h * 0.62, ry = h * 0.40, a0 = R() * TAU;
  const p0 = M.v(x - 0.3, y, z, 0, 0.2, -1, T[0], T[1], T[2], TIPO.LISO), p1 = M.v(x + 0.3, y, z, 0, 0.2, -1, T[0], T[1], T[2], TIPO.LISO);
  const p2 = M.v(x + 0.22, yc, z, 0, 0.2, -1, T[0], T[1], T[2], TIPO.LISO), p3 = M.v(x - 0.22, yc, z, 0, 0.2, -1, T[0], T[1], T[2], TIPO.LISO);
  M.quad(p0, p1, p2, p3);
  const lat = [-0.55, 0.12, 0.72], ring = [];
  for (let j = 0; j < 3; j++) {
    const cl = Math.cos(lat[j]), sl = Math.sin(lat[j]);
    ring.push([]);
    for (let i = 0; i < seg; i++) {
      const a = a0 + (i / seg) * TAU, jit = R.entre(0.82, 1.15), nx = Math.cos(a) * cl, nz = Math.sin(a) * cl, k = R.entre(0.8, 1.2) * (0.75 + 0.3 * (sl + 0.55));
      ring[j].push(M.v(x + nx * raio * jit, yc + sl * ry * jit, z + nz * raio * jit, nx, sl, nz, cor[0] * k, cor[1] * k, cor[2] * k, TIPO.COPA, 0.18 + 0.2 * j, 0, 0.4));
    }
  }
  const topo = M.v(x, yc + ry, z, 0, 1, 0, cor[0] * 1.2, cor[1] * 1.2, cor[2] * 1.2, TIPO.COPA, 0.6, 0, 0.5);
  for (let j = 0; j < 2; j++) for (let i = 0; i < seg; i++) { const i1 = (i + 1) % seg; M.quad(ring[j][i], ring[j][i1], ring[j + 1][i1], ring[j + 1][i]); }
  for (let i = 0; i < seg; i++) M.tri(ring[2][i], ring[2][(i + 1) % seg], topo);
  return true;
}

/** Fileira de coqueiros ao longo da orla. o = { x0, x1, d, n, h: [min, max], jit } */
export function coqueiros(K, B, o) {
  const R = K.R, n = Math.max(2, Math.round((o.n ?? 20) * K.kp)), h = o.h || [7.5, 11];
  for (let i = 0; i < n; i++) {
    const x = lerp(o.x0, o.x1, (i + R.entre(0.1, 0.9)) / n), d = (typeof o.d === 'function' ? o.d(x) : B.r(x, o.d ?? 3)) + R.entre(-1, 1) * (o.jit ?? 3);
    if (!coqueiro(K, x, B.ySolo(x, d), B.costa(x) + d, R.entre(h[0], h[1]))) return;
  }
}

/** Árvores de copa larga na borda da areia. o = { x0, x1, d0, d1, n, h: [min, max], cor } */
export function arvores(K, B, o) {
  const R = K.R, n = Math.max(2, Math.round((o.n ?? 20) * K.kp)), h = o.h || [7, 12];
  for (let i = 0; i < n; i++) {
    const x = lerp(o.x0, o.x1, (i + R.entre(0.1, 0.9)) / n), d = R.entre(o.d0, o.d1) * B.S(x), hh = R.entre(h[0], h[1]);
    if (!arvore(K, x, B.ySolo(x, d) - 0.3, B.costa(x) + d, hh, hh * R.entre(0.45, 0.7), o.cor || PAL.amendoeira, K.k < 0.7 ? 5 : 6)) return;
  }
}

/** Uma pessoa: placa de 0,5 m com a pele em cima e a roupa embaixo. 2 triângulos. */
export function pessoa(K, x, y, z, alt = 1.7) {
  const M = K.M, R = K.R;
  if (!M.cabe(2)) return false;
  const a = R() * Math.PI, dx = Math.cos(a) * 0.27, dz = Math.sin(a) * 0.27, p = R.escolhe(PAL.peles), r = R.escolhe(PAL.roupas), nz = -0.8;
  const v0 = M.v(x - dx, y, z - dz, 0, 0.6, nz, r[0], r[1], r[2], TIPO.LISO), v1 = M.v(x + dx, y, z + dz, 0, 0.6, nz, r[0], r[1], r[2], TIPO.LISO);
  const v2 = M.v(x + dx * 0.8, y + alt, z + dz * 0.8, 0, 0.6, nz, p[0], p[1], p[2], TIPO.LISO), v3 = M.v(x - dx * 0.8, y + alt, z - dz * 0.8, 0, 0.6, nz, p[0], p[1], p[2], TIPO.LISO);
  M.quad(v0, v1, v2, v3);
  return true;
}

/**
 * Gente e guarda-sóis na areia. A quantidade vem de `crowd` da praia (0..1).
 * o = { x0, x1, crowd, n (lotação máxima), sois (fração com guarda-sol), d0, d1 (faixa da areia, em fração de W), foco: [{x, raio, peso}] }
 */
export function banhistas(K, B, o) {
  const R = K.R, n = Math.round((o.n ?? 160) * (o.crowd ?? 0.3) * K.kp), sois = o.sois ?? 0.3, f0 = o.d0 ?? 0.12, f1 = o.d1 ?? 0.95;
  for (let i = 0; i < n; i++) {
    let x = R.entre(o.x0, o.x1);
    if (o.foco && R() < 0.6) { const f = R.escolhe(o.foco); x = f.x + (R() + R() - 1) * f.raio; }
    x = clamp(x, o.x0, o.x1);
    const w = B.W(x), naAgua = R() < 0.16, d = naAgua ? R.entre(-3, 4) : w * R.entre(f0, f1), y = Math.max(0.05, B.ySolo(x, d)), z = B.costa(x) + d;
    if (!naAgua && R() < sois) {
      if (!K.M.cone(x, y + 1.75, z, R.entre(1.1, 1.5), 0.5, 6, R.escolhe(PAL.sombreiros), { gomos: R() < 0.5, rot: R() })) return;
      if (R() < 0.7) pessoa(K, x + R.entre(-1.2, 1.2), y, z + R.entre(-0.5, 1), 0.9);
    } else if (!pessoa(K, x, y, z, R() < 0.25 ? 0.9 : R.entre(1.5, 1.8))) return;
  }
}

/** Gente em cima de um morro/pedra (a plateia do pôr do sol). alt(x, z) é a função devolvida por morro(). */
export function plateia(K, alt, o) {
  const R = K.R, n = Math.round((o.n ?? 60) * K.kp);
  for (let i = 0; i < n; i++) {
    const x = o.x + R.entre(-1, 1) * o.rx, z = o.z + R.entre(-1, 1) * o.rz, y = alt(x, z);
    if (y == null || y < (o.ymin ?? 4)) continue;
    if (!pessoa(K, x, y - 0.1, z, R() < 0.5 ? 0.9 : 1.65)) return;
  }
}

/** Bandeira num mastro (feira de campeonato). */
export function bandeira(K, x, y, z, cor, h = 6) {
  if (!K.M.cabe(4)) return;
  K.M.placa([x - 0.05, y, z], [x + 0.05, y, z], [x + 0.05, y + h, z], [x - 0.05, y + h, z], [0, 0, -1], [0.6, 0.6, 0.6]);
  K.M.placa([x, y + h * 0.45, z], [x + 0.9, y + h * 0.45, z + 0.2], [x + 0.9, y + h, z + 0.2], [x, y + h, z], [0, 0.2, -1], cor, TIPO.COPA, 0.5, 0.5);
}

export { ruido, fbm, crista, clamp, lerp, smooth, DEG };
