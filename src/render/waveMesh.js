// MARÉ ALTA — malha da onda + oceano, gerada na CPU a cada quadro.
// Não reimplementa a onda: só amostra wave.column / wave.front / wave.back numa grade (s × faixa).
//
// Uma única folha contínua, da praia ao horizonte (sem costura entre onda e mar):
//   mar à frente (z fixo) → flat (u −1..0) → face (u 0..1) → lado de dentro do lábio (u 1..2)
//   → [ponta do lábio] → dorso (w 0..1) → mar atrás (z fixo, até o horizonte)
// Colunas em s ficam numa treliça fixa no referencial da onda (múltiplos de d0·2^nível), densa
// perto do surfista e do curl e rala longe: os vértices não "nadam" quando a janela acompanha o surfista.
//
// Vértice (14 floats): posição(3) normal(3) aA(qf, u, espuma, espessura) aB(oclusão, aeração, lençol, sig)
import * as THREE from 'three';
import { DEG, clamp, lerp, smooth } from '../core/math.js';

export const STRIDE = 14;
const K_EXT_BEACH = 0, K_FRONT = 1, K_BACK = 2, K_EXT_SEA = 3;

// Lábio visual (rodada 4): um GANCHO modesto na crista, e só. Na simulação a lâmina jovem sobe quase na vertical
// e só vira teto vários metros atrás do ponto de quebra; aqui a ponta fica pelo menos REACH·H à frente da parede e
// HANG·H abaixo da crista, com a metade de baixo da lâmina ainda sobre a curva da simulação. "Pelo menos": quando a
// própria simulação já avançou ou caiu mais que isso, vale a dela. Assim a ponta só avança e só desce ao longo da
// onda — não há trecho em que a borda "sobe de novo" nem emenda entre lábio desenhado e lábio simulado — e a forma
// depende só da onda, nunca do surfista nem da câmera: é a mesma de qualquer ângulo.
// EDGE e BASE são a espessura extra da pele de fora na borda de ataque e na base (frações da altura local).
const LIP_REACH = 0.34, LIP_HANG = 0.16, LIP_EDGE = 0.07, LIP_BASE = 0.12;
/** max(x, 0) com joelho suave de largura e (derivada contínua, nunca negativo). */
const softPos = (x, e) => (x <= 0 ? 0 : x < e ? x * x / (2 * e) : x - 0.5 * e);

/** Densidade por nível de qualidade. */
export const MESH_LEVELS = {
  baixo: { d0: 0.8, margins: [3, 6, 12, 26, 52, 104, 210], focus: 30, rows: { extB: 3, flat: 6, face: 20, lip: 14, skin: 5, back: 12, extS: 5 } },
  medio: { d0: 0.5, margins: [3, 7, 13, 26, 54, 108, 216], focus: 34, rows: { extB: 4, flat: 8, face: 30, lip: 20, skin: 7, back: 17, extS: 6 } },
  alto:  { d0: 0.35, margins: [3, 8, 14, 28, 56, 110, 220], focus: 36, rows: { extB: 5, flat: 12, face: 44, lip: 30, skin: 10, back: 25, extS: 7 } },
};
const EXT_BEACH = [900, 280, 90, 30, 9];           // metros além do flat mais comprido (do mais longe para o mais perto)
const EXT_SEA = [5, 16, 45, 120, 330, 1000, 3200, 9000];
const FAR_S = [600, 1800, 6000];                   // colunas extras além da treliça, até o horizonte lateral

export class WaveMesh {
  /** @param {keyof MESH_LEVELS} level */
  constructor(level = 'alto') {
    this.geometry = new THREE.BufferGeometry();
    this.wave = null; this.side = 1;
    this.cols = 0; this.rows = 0;
    this._f = {}; this._col = {};
    this._range = { start: 0, count: 0 };
    /** Resumo por coluna da malha fina, para emissores de partículas e câmera (reutilizado). */
    this.colS = new Float32Array(0);
    this.setLevel(level);
  }

  setLevel(level) {
    const L = MESH_LEVELS[level] || MESH_LEVELS.alto;
    this.level = level; this.cfg = L;
    const r = L.rows;
    // ── faixas (da praia para o mar) ──
    const kinds = [], params = [], stretch = [];
    const extB = EXT_BEACH.slice(EXT_BEACH.length - r.extB);
    for (const z of extB) { kinds.push(K_EXT_BEACH); params.push(z); stretch.push(1); }
    for (let j = 0; j <= r.flat; j++) { kinds.push(K_FRONT); params.push(-Math.pow((r.flat - j) / r.flat, 1.7)); stretch.push(1); }
    for (let j = 1; j <= r.face; j++) { kinds.push(K_FRONT); params.push(j / r.face); stretch.push(0); }
    for (let j = 1; j <= r.lip; j++) { kinds.push(K_FRONT); params.push(1 + j / r.lip); stretch.push(0); }
    for (let j = 0; j < r.skin; j++) { kinds.push(K_BACK); params.push(0.3 * j / r.skin); stretch.push(0); }
    for (let j = 0; j <= r.back; j++) { kinds.push(K_BACK); params.push(0.3 + 0.7 * Math.pow(j / r.back, 1.6)); stretch.push(1); }
    for (let j = 0; j < r.extS; j++) { kinds.push(K_EXT_SEA); params.push(EXT_SEA[j]); stretch.push(1); }
    this.rows = kinds.length;
    this.rowKind = Uint8Array.from(kinds);
    this.rowParam = Float32Array.from(params);
    this.rowStretch = Float32Array.from(stretch);
    this.firstBack = r.extB + r.flat + 1 + r.face + r.lip;
    this.nLip = r.lip;
    this._lDz = new Float32Array(r.lip + 1); this._lDy = new Float32Array(r.lip + 1);
    this._lTz = new Float32Array(r.lip + 1); this._lTy = new Float32Array(r.lip + 1);
    // ── colunas: limite superior da treliça ──
    const nl = L.margins.length;
    let maxCols = Math.ceil(L.focus / L.d0) + 3;
    for (let l = 0; l < nl; l++) maxCols += Math.ceil((2 * L.margins[l]) / (L.d0 * (1 << l))) + 4;
    maxCols += FAR_S.length * 2;
    this.maxCols = maxCols;
    this.colS = new Float32Array(maxCols);
    this._lo = new Float64Array(nl); this._hi = new Float64Array(nl);
    const nv = maxCols * this.rows;
    this.maxVertices = nv;
    this.data = new Float32Array(nv * STRIDE);
    const ib = new THREE.InterleavedBuffer(this.data, STRIDE);
    ib.setUsage(THREE.DynamicDrawUsage);
    this.buffer = ib;
    const g = this.geometry;
    g.dispose();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 6));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 4, 10));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);   // a folha vai até o horizonte: nunca recorta
    this._buildIndex();
  }

  _buildIndex() {
    const nr = this.rows, nc = this.maxCols, flip = this.side < 0;
    const quads = (nc - 1) * (nr - 1);
    const idx = this.maxVertices > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6);
    let k = 0;
    for (let i = 0; i < nc - 1; i++) {
      for (let j = 0; j < nr - 1; j++) {
        const a = i * nr + j, b = a + nr, c = a + 1, d = b + 1;
        if (flip) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
        else { idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = d; idx[k++] = c; }
      }
    }
    this.geometry.setIndex(new THREE.BufferAttribute(idx, 1));
  }

  /** @param {import('../sim/wave.js').Wave} wave  @param {number} side −1 direita, +1 esquerda */
  setWave(wave, side) {
    const flipChanged = (side < 0) !== (this.side < 0);
    this.wave = wave; this.side = side < 0 ? -1 : 1;
    if (flipChanged) this._buildIndex();
    const a = wave.shoulderAngle * DEG;
    // maior alcance possível do flat em direção à praia (ombro: elipse larga)
    this.zFront = (wave.arShoulder * 0.84 * Math.sin(a) / (1 - Math.cos(a))) * wave.H0 * 1.3 + wave.flatLen + 2;
    this.zBack = wave.backLen + 0.2;
  }

  // Treliça de colunas em torno de [fLo, fHi]. Sem alocação.
  _buildColumns(fLo, fHi) {
    const L = this.cfg, d0 = L.d0, nl = L.margins.length, S = this.colS, lo_ = this._lo, hi_ = this._hi;
    let lo = fLo, hi = fHi;
    for (let l = 0; l < nl; l++) {
      const dn = d0 * (1 << (l + 1));
      lo = Math.floor((lo - L.margins[l]) / dn) * dn; hi = Math.ceil((hi + L.margins[l]) / dn) * dn;
      lo_[l] = lo; hi_[l] = hi;
    }
    let n = 0;
    for (let k = FAR_S.length - 1; k >= 0; k--) S[n++] = lo_[nl - 1] - FAR_S[k];
    for (let l = nl - 1; l >= 1; l--) {
      const d = d0 * (1 << l), k1 = Math.round((lo_[l - 1] - lo_[l]) / d);
      for (let k = 0; k < k1; k++) S[n++] = lo_[l] + k * d;
    }
    const k0 = Math.round((hi_[0] - lo_[0]) / d0);
    for (let k = 0; k <= k0; k++) S[n++] = lo_[0] + k * d0;
    for (let l = 1; l < nl; l++) {
      const d = d0 * (1 << l), k1 = Math.round((hi_[l] - hi_[l - 1]) / d);
      for (let k = 1; k <= k1; k++) S[n++] = hi_[l - 1] + k * d;
    }
    for (let k = 0; k < FAR_S.length; k++) S[n++] = hi_[nl - 1] + FAR_S[k];
    if (n > this.maxCols) n = this.maxCols;      // nunca acontece com o limite calculado; cinto de segurança
    this.cols = n;
    this.fineLo = lo_[0]; this.fineHi = hi_[0];
  }

  /**
   * Regenera a malha para o instante t.
   * @param {number} t tempo da onda (s)
   * @param {number} sA @param {number} sB pontos de interesse em s (surfista e curl); a malha fina cobre os dois
   */
  update(t, sA, sB) {
    const wave = this.wave;
    if (!wave) return;
    const L = this.cfg;
    let fLo = Math.min(sA, sB) - 7, fHi = Math.max(sA, sB) + 9;
    if (fHi - fLo > L.focus) {                     // surfista longe do curl: prioriza o surfista (sA)
      fLo = Math.max(fLo, sA - L.focus * 0.55); fHi = Math.min(fHi, fLo + L.focus); fLo = Math.max(fLo, fHi - L.focus);
    }
    this._buildColumns(fLo, fHi);
    const nc = this.cols, nr = this.rows, D = this.data, S = this.colS, side = this.side;
    const kind = this.rowKind, par = this.rowParam, str = this.rowStretch, f = this._f, o = this._col;
    const zFront = this.zFront, zBack = this.zBack, c = wave.c, flow = c * t, H0 = wave.H0;
    const firstBack = this.firstBack;

    for (let i = 0; i < nc; i++) {
      const s = S[i];
      wave.column(s, t, o);
      const x = side * s;
      const d = o.d, lam = o.lam, kap = o.kap, kc = o.kc, sig = o.sig, Hc = o.Hc, A = o.A;
      const live = clamp(o.H / (0.3 * H0), 0, 1);
      const tl = smooth(0, 25 * DEG, o.lipArc);
      const cover = smooth(35 * DEG, 130 * DEG, o.lipArc);
      const yTop = -o.dip + o.B * (1 - Math.cos(o.thF));
      const fl = o.foamLine, broken = d > 0;
      const foamTop = broken ? 1.25 * smooth(fl, fl + 0.14, 1) : o.feather;
      const foamBase = broken ? 1.25 * smooth(fl, fl + 0.14, 0) : 0;
      const tipFoam = Math.max(foamTop, tl * lam * Math.sqrt(lam) * 0.9);
      const reach = ((0.15 + 0.55 * kc) * o.H + 0.2) / wave.flatLen;
      const faceStretch = 1 - 0.52 * sig * (1 - kc);
      const hasSkin = o.lipArc > 0.02 && o.thTop > Math.max(o.thF, 125 * DEG);
      const scarAge = d - 0.35 * o.tau;                        // há quanto tempo a espuma deixa rastro atrás
      const zTip = o.zTip;
      // Lábio com volume (só visual): gancho na crista + pele de fora engrossada. Ver LIP_REACH acima.
      // Nasce a ~2 m do ponto de quebra (lam 0 → 0,14). hz, hy: deslocamento da ponta (para a frente, para baixo) =
      // o que falta para a ponta da simulação chegar ao avanço e à queda mínimos, medido a partir da raiz da lâmina.
      const early = o.hl * smooth(0, 0.08, lam) * (1 - kc);
      const size = Hc * smooth(0, 0.14, lam) * (0.55 + 0.45 * smooth(0.3, 0.8, o.ho));
      const wantF = early * LIP_REACH * size, wantD = early * LIP_HANG * size;
      let hz = 0, hy = 0, hook = 0, yTipD = 0;
      if (wantF > 1e-4) {
        const e = 0.06 * size + 1e-4;
        hz = softPos(wantF - Math.max(0, zTip - wave.front(o, 1, f).z), e);
        hy = -softPos(wantD - Math.max(0, -o.dip + Hc - o.yTip), e);
        hook = clamp((hz - hy) / (wantF + wantD), 0, 1) * early;      // 0..1: quanto do lábio deste trecho é desenhado
        yTipD = o.yTip + hy;
      }
      const lipV = Math.max(tl, early);
      const exTip = LIP_EDGE * Hc * lipV, exBase = LIP_BASE * Hc * lipV;
      const lDz = this._lDz, lDy = this._lDy, lTz = this._lTz, lTy = this._lTy, nLip = this.nLip;
      let lipLen = 0, aBack = 0, pzo = 0, pyo = 0, lipRow = 0;
      let q = 0, pz = 0, py = 0, b = i * nr * STRIDE;

      for (let j = 0; j < nr; j++, b += STRIDE) {
        const k = kind[j], p = par[j];
        let z, y, ty = 0, tz = -1, u, foam = 0, thick = 9, occ = 0, aer = 0, sheet = 0, st = str[j];
        if (k === K_FRONT) {
          wave.front(o, p, f);
          z = f.z; y = f.y; ty = f.ty; tz = f.tz; u = p;
          aer = o.aer;
          if (p <= 0) {
            foam = foamBase * (1 - smooth(0, reach, -p));
            occ = cover * smooth(zTip + 0.3 * A, zTip - 0.3 * A, z);
          } else if (p <= 1) {
            foam = broken ? 1.25 * smooth(fl, fl + 0.14, p) : o.feather * smooth(0.972, 1, p);
            thick = 0.06 + (yTop - y) * 1.7 + 0.2 * Hc * tl * smooth(0.55, 1, p);
            occ = cover * smooth(zTip + 0.3 * A, zTip - 0.3 * A, z);
            st = 1 - (1 - faceStretch) * smooth(0.1, 0.8, p);
            // à sombra do gancho a parede é água mais funda e mais escura: é o que faz a borda ler como volume de frente
            if (hook > 1e-3) thick += 0.5 * hook * size * smooth(yTipD - 0.34 * size, yTipD - 0.03 * size, y);
          } else {
            const g = p - 1;
            foam = Math.max(foamTop, tipFoam * smooth(0.3, 1, g));
            thick = 0.05 + (0.03 + 0.45 * (1 - smooth(0, 1, g))) * Hc * lipV;    // borda fina e translúcida, base grossa
            // por baixo da lâmina a luz do céu não chega: é a sombra que faz o lábio ler como volume
            occ = Math.max(cover * (0.55 + 0.45 * smooth(0.0, 0.5, g)), 0.5 * lipV * smooth(0.05, 0.6, g));
            sheet = lipV; st = faceStretch;
            let Tz = f.J * tz, Ty = f.J * ty;
            if (hz > 1e-4 || hy < -1e-4) {
              // a metade de baixo fica na curva da simulação; a de cima avança (g²) e a ponta cai (g³)
              const g2 = g * g, dz = hz * g2, dy = hy * g2 * g;
              Tz += 2 * g * hz; Ty += 3 * g2 * hy;
              z += dz; y += dy;
              lDz[++lipRow] = dz; lDy[lipRow] = dy;
            } else { lDz[++lipRow] = 0; lDy[lipRow] = 0; }
            const m = Math.hypot(Tz, Ty) || 1;
            tz = Tz / m; ty = Ty / m;
            lTz[lipRow] = tz; lTy[lipRow] = ty;
            lipLen += Math.hypot(z - pz, y - py);              // comprimento da lâmina como desenhada
          }
          if (p <= 1) {
            pzo = z; pyo = y;
            if (p === 1) { lDz[0] = 0; lDy[0] = 0; lTz[0] = tz; lTy[0] = ty; }
          }
        } else if (k === K_BACK) {
          wave.back(o, p, f);
          z = f.z; y = f.y; u = 2 + p;
          const dist = o.zWall - z;
          let gEq = 0;
          if (exBase > 1e-4 && lipLen > 1e-3) {
            // pele de fora: acompanha o ponto da lâmina logo abaixo e se afasta dela pela normal (espessura extra)
            let nz = -lTy[nLip], ny = lTz[nLip];
            if (j > firstBack) {
              const dz = z - pzo, dy = y - pyo, m = Math.hypot(dz, dy);
              aBack += m;
              if (m > 1e-5) { nz = dy / m; ny = -dz / m; }
            }
            pzo = z; pyo = y;
            gEq = clamp(1 - aBack / lipLen, 0, 1);
            const ex = (exTip + (exBase - exTip) * smooth(0, lipLen, aBack)) * (1 - smooth(lipLen, 2 * lipLen + 0.6, aBack));
            if (hook > 1e-4 && gEq > 0) {
              const fi = gEq * nLip, i0 = Math.min(nLip - 1, fi | 0), fr = fi - i0, i1 = i0 + 1;
              z += lDz[i0] + (lDz[i1] - lDz[i0]) * fr; y += lDy[i0] + (lDy[i1] - lDy[i0]) * fr;
              // normal da lâmina em gancho (a da simulação apontaria para trás)
              const tzL = lTz[i0] + (lTz[i1] - lTz[i0]) * fr, tyL = lTy[i0] + (lTy[i1] - lTy[i0]) * fr, w = hook * Math.sqrt(gEq);
              nz += (-tyL - nz) * w; ny += (tzL - ny) * w;
              const m = Math.hypot(nz, ny) || 1; nz /= m; ny /= m;
            }
            z += nz * ex; y += ny * ex;
          }
          if (hasSkin && p < 0.3) {
            const g = p / 0.3;
            // dorso do lábio: verde liso; branco só na ponta esfiapada e onde a espuma já estourou por trás
            foam = Math.max(foamTop * kc * (1 - g * 0.5), tipFoam * (1 - smooth(0, 0.55, g)));
            thick = 0.05 + (0.03 + 0.2 * g) * Hc * tl;
            sheet = tl; st = faceStretch;
          } else {
            const g = hasSkin ? (p - 0.3) / 0.7 : p;
            if (gEq > 0) { sheet = lipV * gEq; }                   // lâmina jovem: o dorso perto da ponta ainda é lábio
            const scar = broken ? o.aer * Math.exp(-Math.max(0, dist) / (c * 7)) * smooth(scarAge, scarAge - 0.6, dist / c) : 0;
            foam = broken ? Math.max(1.2 * kc * (1 - smooth(0.12, 0.8, g)), scar * 0.85) + foamTop * (1 - smooth(0, 0.1, g)) * (1 - kc)
              : o.feather * (1 - smooth(0, 0.05, g));
            thick = 0.06 + Math.max(0, yTop - y) * 2.2 + g * 3;
            if (gEq > 0) thick = lerp(thick, 0.06 + 0.5 * Hc * lipV * (1 - gEq), smooth(0, 0.3, gEq));
            if (gEq > 0) foam *= 1 - 0.8 * smooth(0, 0.5, gEq);       // dorso do lábio: água, não espuma
            st = 1 - (1 - faceStretch) * (1 - smooth(0, 0.25, g));
          }
          aer = kc;
        } else if (k === K_EXT_BEACH) {
          z = zFront + p; y = 0; u = -1;
        } else {
          z = -(zBack + p); y = 0; u = 3;
          const dist = o.zWall - z;
          foam = broken ? 0.85 * o.aer * Math.exp(-dist / (c * 7)) * smooth(scarAge, scarAge - 0.6, dist / c) : 0;
        }
        q = j === 0 ? -z : q + Math.hypot(z - pz, y - py) * st;
        pz = z; py = y;
        D[b] = x; D[b + 1] = y; D[b + 2] = z;
        D[b + 3] = 0; D[b + 4] = ty; D[b + 5] = tz;          // tangente provisória; vira normal no segundo passe
        D[b + 6] = q - flow; D[b + 7] = u; D[b + 8] = foam * live; D[b + 9] = thick;
        D[b + 10] = occ; D[b + 11] = aer * live; D[b + 12] = sheet; D[b + 13] = sig * (1 - kc);
      }
    }

    // ── segundo passe: normais = ts × tu (tangente em s por diferença entre colunas vizinhas) ──
    const colStride = nr * STRIDE, lastBack = nr - 1;
    for (let i = 0; i < nc; i++) {
      const i0 = i > 0 ? i - 1 : 0, i1 = i < nc - 1 ? i + 1 : nc - 1;
      const ds = S[i1] - S[i0];
      let b = i * colStride, b0 = i0 * colStride, b1 = i1 * colStride;
      for (let j = 0; j < nr; j++, b += STRIDE, b0 += STRIDE, b1 += STRIDE) {
        const dy = D[b1 + 1] - D[b0 + 1], dz = D[b1 + 2] - D[b0 + 2];
        let ty, tz;
        if (j >= firstBack) {
          const ja = j > firstBack ? b - STRIDE : b, jb = j < lastBack ? b + STRIDE : b;
          ty = D[jb + 1] - D[ja + 1]; tz = D[jb + 2] - D[ja + 2];
          if (ty * ty + tz * tz < 1e-10) { ty = 0; tz = -1; }
        } else { ty = D[b + 4]; tz = D[b + 5]; }
        let nx = dy * tz - dz * ty, ny = -ds * tz, nz = ds * ty;
        const m = Math.hypot(nx, ny, nz);
        if (m > 1e-9) { nx /= m; ny /= m; nz /= m; } else { nx = 0; ny = 1; nz = 0; }
        D[b + 3] = side * nx; D[b + 4] = ny; D[b + 5] = nz;
      }
    }

    const used = nc * nr * STRIDE;
    const r = this._range; r.start = 0; r.count = used;
    const ur = this.buffer.updateRanges; ur.length = 0; ur.push(r);
    this.buffer.needsUpdate = true;
    this.geometry.setDrawRange(0, (nc - 1) * (nr - 1) * 6);
    this.vertexCount = nc * nr;
  }
}
