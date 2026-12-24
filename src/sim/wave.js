// MARÉ ALTA — modelo da onda.
// Fonte única de verdade da geometria: a física, o render, a câmera e o áudio leem daqui.
// Puro e determinístico (sem DOM, sem three.js). Unidades: metros, segundos, radianos.
//
// REFERENCIAL DA ONDA (o mundo anda, a onda fica):
//   s  = posição ao longo da crista (m). A onda quebra no pico (s = 0) e "descasca" para +s.
//   y  = altura (m), 0 = nível médio do mar.
//   z  = perpendicular à crista (m), +z aponta para a praia. A parede fica perto de z = 0.
// A água, neste referencial, sobe a face (ver flow()).
//
// PERFIL TRANSVERSAL: um arco de elipse parametrizado por um ângulo θ.
//   θ = 0        base da onda (cavado), tangente horizontal
//   θ = 90°      parede vertical
//   θ = 180°     teto do tubo
//   θ > ~200°    cortina (o lábio caindo)
// O "ângulo de enrolamento" cresce com o tempo em cada ponto da crista: ombro suave →
// parede em pé → lábio lançado → impacto → espuma. Tudo é função de d = t − Tb(s),
// o tempo desde que aquele ponto começou a quebrar (negativo = ainda não quebrou).
//
// COORDENADA DA FACE u:
//   u ∈ [−1, 0]  flat à frente da onda (em direção à praia)
//   u ∈ [ 0, 1]  face surfável, do cavado (0) à linha do lábio (1)
//   u ∈ ( 1, 2]  lado de dentro do lábio/teto do tubo (não surfável; é o que cobre o surfista)
// COORDENADA DO DORSO w ∈ [0, 1]: da ponta do lábio (0) até o mar atrás da onda (1).

import { RNG } from '../core/rng.js';
import { DEG, clamp, lerp, smooth } from '../core/math.js';

export const G = 9.81;
const HALF_PI = Math.PI / 2;
const TH_CURTAIN = 200 * DEG;        // a partir daqui o lábio vira cortina e cai
const LIP_MAX = 172 * DEG;           // arco máximo do lábio além da parede
const TH_PILE = 60 * DEG;            // inclinação da frente da espuma

/** Tipos de seção. Fatores multiplicam os valores-base do pico (praia). */
export const SECTION_KINDS = {
  parede:  { peel: 1.00, hollow:  0.00, hm: 1.00, len: [30, 52] },  // parede aberta: manobras
  corrida: { peel: 1.36, hollow:  0.08, hm: 1.04, len: [24, 40] },  // seção rápida: linha alta, pump
  tubo:    { peel: 1.06, hollow:  0.42, hm: 1.10, len: [26, 46] },  // seção cavada: tubo
  cheia:   { peel: 0.56, hollow: -0.40, hm: 0.88, len: [20, 34] },  // onda gorda: cutback
  fechada: { peel: 4.50, hollow:  0.12, hm: 1.03, len: [9, 15] },   // fechadeira: floater, batida, aéreo
};

/**
 * Gera a especificação de uma onda a partir dos parâmetros do pico e de uma semente.
 * @param {object} p parâmetros do pico:
 *   height (m, face), hollow (0..1), peel (m/s), length (m), steepTime (s), shoulderAngle (graus),
 *   power (0.7..1.3), mix ({parede, corrida, tubo, cheia, fechada} pesos), ending ('ombro'|'fecha'),
 *   otherSide ('pico'|'quebrada'), heightVar (0..0.3)
 * @param {number} seed
 */
export function makeWaveSpec(p, seed = 1) {
  const rng = new RNG(seed);
  const height = p.height * (1 + (p.heightVar ?? 0.12) * (rng.next() * 2 - 1));
  const mix = p.mix ?? { parede: 4, corrida: 2, tubo: 2, cheia: 1.5, fechada: 1 };
  const sections = [];
  // A decolagem é sempre numa parede franca: os primeiros segundos precisam ser fáceis.
  sections.push({ kind: 'parede', len: rng.range(26, 34), peel: p.peel * 0.92, hollow: clamp(p.hollow * 0.8, 0, 1), hm: 1 });
  let total = sections[0].len, prev = 'parede';
  let time = sections[0].len / sections[0].peel;
  const maxTime = p.maxDuration ?? Infinity;      // teto opcional de duração (s): corta ondas lentas demais
  const target = p.length * rng.range(0.85, 1.15);
  // Roteiro opcional (assinatura do pico): as primeiras seções seguem a ordem dada; depois, sorteio.
  const script = p.script ? p.script.slice(1) : null;
  while (total < target && time < maxTime) {
    let kind = rng.weighted(mix);
    if (kind === prev && rng.chance(0.6)) kind = rng.weighted(mix);
    if (kind === 'fechada' && prev === 'fechada') kind = 'parede';
    // Fechadeira nunca entre as três primeiras seções: onda que acaba aos 6 s não dá tempo de surfar.
    if (kind === 'fechada' && sections.length < 4) kind = 'parede';
    if (script && script.length) kind = script.shift();
    const K = SECTION_KINDS[kind];
    const len = rng.range(K.len[0], K.len[1]);
    sections.push({
      kind, len,
      peel: p.peel * K.peel * rng.range(0.92, 1.08),
      hollow: clamp(p.hollow + K.hollow + rng.range(-0.06, 0.06), 0, 1),
      hm: K.hm * rng.range(0.95, 1.06),
    });
    total += len; prev = kind;
    time += len / sections[sections.length - 1].peel;
  }
  return {
    seed, height, hollow: p.hollow, peel: p.peel, power: p.power ?? 1,
    steepTime: p.steepTime ?? 2.2, shoulderAngle: p.shoulderAngle ?? 34,
    ending: p.ending ?? (rng.chance(0.5) ? 'fecha' : 'ombro'),
    otherSide: p.otherSide ?? 'quebrada',
    sections, length: total,
  };
}

export class Wave {
  /** @param {ReturnType<typeof makeWaveSpec>} spec */
  constructor(spec) {
    this.spec = spec;
    this.H0 = spec.height;
    this.c = 3.55 * Math.sqrt(this.H0);            // celeridade ≈ √(g·H/0,78)
    this.power = spec.power;
    this.length = spec.length;
    this.steepTime = spec.steepTime;
    this.shoulderAngle = spec.shoulderAngle;
    this.arShoulder = 1.9;
    this.tau = 0.95 + 0.22 * Math.sqrt(this.H0);   // duração-base do lançamento do lábio (s)
    this.flatLen = 5 + 4.5 * this.H0;              // comprimento do flat à frente (m)
    this.backLen = 6 + 4.0 * this.H0;              // comprimento do dorso (m)
    // Nós do cronograma de quebra (linear por trechos).
    const n = spec.sections.length;
    this.ks = new Float64Array(n + 1);             // início de cada seção (m)
    this.kt = new Float64Array(n + 1);             // Tb no início de cada seção (s)
    this.kc = new Float64Array(n);                 // centro de cada seção (m)
    this.kh = new Float64Array(n);                 // cavidade
    this.km = new Float64Array(n);                 // multiplicador de altura
    let s = 0, t = 0;
    for (let i = 0; i < n; i++) {
      const sec = spec.sections[i];
      this.ks[i] = s; this.kt[i] = t; this.kc[i] = s + sec.len / 2;
      this.kh[i] = sec.hollow; this.km[i] = sec.hm;
      s += sec.len; t += sec.len / sec.peel;
    }
    this.ks[n] = s; this.kt[n] = t;
    this.duration = t;                             // instante em que a última seção termina de começar a quebrar
    this._n = n;
    this._a = {}; this._b = {}; this._c = {};      // colunas temporárias
  }

  // ───────────────────────────── cronograma ─────────────────────────────

  /** Índice da seção que contém s (limitado às pontas). */
  sectionIndex(s) {
    const n = this._n;
    if (s <= 0) return 0;
    if (s >= this.length) return n - 1;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.ks[m] <= s) lo = m; else hi = m - 1; }
    return lo;
  }
  sectionAt(s) { return this.spec.sections[this.sectionIndex(s)]; }

  /** Tb(s): instante em que o ponto s da crista começa a quebrar. */
  breakTime(s) {
    if (s < 0) {
      // Outro lado do pico: descasca para o outro lado, ou já quebrou faz tempo.
      return this.spec.otherSide === 'pico' ? -s / (this.spec.peel * 0.95) : -1.5 + s / 14;
    }
    if (s >= this.length) {
      const over = s - this.length;
      // 'fecha': o resto da onda fecha de uma vez. 'ombro': a onda morre no canal e não quebra.
      return this.duration + (this.spec.ending === 'fecha' ? over / (this.spec.peel * 5) : over / 0.35);
    }
    const i = this.sectionIndex(s);
    return this.kt[i] + (s - this.ks[i]) / this.spec.sections[i].peel;
  }

  /** Posição do curl (onde a onda está começando a quebrar) no instante t, no lado surfado. */
  curlS(t) {
    if (t <= 0) return 0;
    if (t >= this.duration) {
      return this.length + (this.spec.ending === 'fecha' ? (t - this.duration) * this.spec.peel * 5 : (t - this.duration) * 0.35);
    }
    let lo = 0, hi = this._n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.kt[m] <= t) lo = m; else hi = m - 1; }
    return this.ks[lo] + (t - this.kt[lo]) * this.spec.sections[lo].peel;
  }

  /** Velocidade com que o curl avança em s (m/s). */
  peelSpeed(s) {
    if (s < 0) return this.spec.peel;
    if (s >= this.length) return this.spec.ending === 'fecha' ? this.spec.peel * 5 : 0.35;
    return this.spec.sections[this.sectionIndex(s)].peel;
  }

  _blend(arr, s) {
    // Interpola entre centros de seção para a geometria não ter degraus.
    const n = this._n, kc = this.kc;
    if (s <= kc[0]) return arr[0];
    if (s >= kc[n - 1]) return arr[n - 1];
    let i = this.sectionIndex(s);
    if (s < kc[i]) i--;
    const f = smooth(kc[i], kc[i + 1], s);
    return lerp(arr[i], arr[i + 1], f);
  }
  hollowAt(s) { return this._blend(this.kh, s); }
  heightMulAt(s) {
    const wob = 0.035 * Math.sin(s * 0.071 + this.spec.seed) + 0.025 * Math.sin(s * 0.173 + 1.7 * this.spec.seed);
    return this._blend(this.km, s) + wob;
  }
  /** Envelope de altura: a onda nasce e morre suavemente nas pontas. */
  envelope(s) {
    const tail = this.spec.ending === 'ombro' ? smooth(this.length + 55, this.length + 4, s) : smooth(this.length + 140, this.length + 60, s);
    return smooth(-150, -70, s) * tail;
  }

  // ───────────────────────────── perfil (coluna) ─────────────────────────────

  /**
   * Calcula o perfil transversal da onda na posição s e no instante t.
   * Reutilize o objeto `o` para não alocar. Campos principais:
   *   d (s desde a quebra), phi (d/tau), H (altura local), Hc (altura atual da crista ao cavado),
   *   ho (cavidade 0..1), hl (força do lábio 0..1), sig (0 ombro → 1 parede crítica),
   *   lam (0..1 progresso do lábio), kap (0..1 colapso em espuma),
   *   thF (ângulo no topo da face surfável), lipArc, thTop (ângulo na ponta do lábio),
   *   A, B (semi-eixos), zc (z do cavado), zWall (z da parede/crista), dip (afundamento do cavado),
   *   foamLine (u acima do qual a face é espuma), aer (aeração geral 0..1), feather (crista penteando 0..1),
   *   covered (true se há teto de tubo), zTip, yTip (ponta do lábio).
   */
  column(s, t, o = {}) {
    const d = t - this.breakTime(s);
    const ho = this.hollowAt(s);
    const H = this.H0 * this.heightMulAt(s) * this.envelope(s);
    const tau = this.tau * (0.8 + 0.4 * ho);
    const phi = d / tau;
    const hl = smooth(0.28, 0.72, ho);
    const sg = smooth(-this.steepTime, 0, d);
    const sig = sg * (0.3 + 0.7 * sg);
    const thCrit = lerp(56, 90, smooth(0.1, 0.7, ho)) * DEG;
    let thF = lerp(this.shoulderAngle * DEG, thCrit, sig);
    let ar = lerp(this.arShoulder, lerp(1.32, 1.12, ho), sig);
    let Hc = H * (0.84 + 0.16 * sig);
    let lipArc = 0, lam = 0, kap = 0, kc = 0;
    if (d > 0) {
      lam = clamp(phi, 0, 1);
      const le = lam * lam * (3 - 2 * lam);
      kap = smooth(0.92, 1.42, phi);
      kc = lerp(smooth(0, 1.15, phi), kap, hl);          // onda cheia vira espuma aos poucos; cavada, só depois do impacto
      const age = Math.max(0, d - tau);
      const burst = Math.exp(-((phi - 1.18) * (phi - 1.18)) / 0.05);
      const Hw = H * (0.64 * Math.exp(-age / 11) + 0.09) * (1 + 0.3 * hl * burst);
      lipArc = hl * LIP_MAX * (0.2 * lam + 0.8 * le) * (1 - kap);
      thF = lerp(thF, TH_PILE, kc);
      ar = lerp(lerp(ar, 1.5, le * hl), 1.25, kc);
      Hc = lerp(Hc, Hw, kc);
    }
    const thTop = thF + lipArc;
    const B = Math.max(1e-4, thTop <= Math.PI ? Hc / (1 - Math.cos(thTop)) : Hc / 2);
    const A = ar * B;
    const zWall = 0.4 * H * kc;                            // a espuma avança um pouco em direção à praia
    const zc = zWall + A * Math.sin(Math.min(thF, HALF_PI));
    // Espuma na face: cheia = desce do lábio aos poucos; cavada = estoura depois do impacto.
    const feather = smooth(-1.1, -0.1, d) * (1 - smooth(0, 0.4, d));
    const mushy = 1 - clamp(phi, 0, 1.4) * 1.05;
    const hollowLine = 1 - 1.4 * smooth(0.88, 1.2, phi);
    o.s = s; o.t = t; o.d = d; o.phi = phi; o.tau = tau; o.H = H; o.Hc = Hc; o.ho = ho; o.hl = hl;
    o.sig = sig; o.lam = lam; o.kap = kap; o.kc = kc;
    o.thF = thF; o.lipArc = lipArc; o.thTop = thTop; o.A = A; o.B = B;
    o.zWall = zWall; o.zc = zc; o.dip = 0.1 * Hc * sig * (1 - kc);
    o.foamLine = d <= 0 ? 1 - 0.02 * feather : lerp(mushy, hollowLine, hl);
    o.aer = d <= 0 ? 0 : clamp(lerp(clamp(phi, 0, 1), smooth(0.85, 1.15, phi), hl), 0, 1);
    o.feather = feather;
    o.covered = lipArc > 55 * DEG;
    this._tip(o);
    return o;
  }

  _tip(o) {
    const p = this._pt(o, o.thTop, _v);
    o.zTip = p.z; o.yTip = p.y;
  }

  /** Ponto do perfil para um ângulo θ (inclui a cortina). Escreve z, y e a tangente não normalizada (tz, ty). */
  _pt(o, th, out) {
    if (th <= TH_CURTAIN) {
      const sn = Math.sin(th), cs = Math.cos(th);
      out.z = o.zc - o.A * sn; out.y = -o.dip + o.B * (1 - cs);
      out.tz = -o.A * cs; out.ty = o.B * sn;
    } else {
      const sn = Math.sin(TH_CURTAIN), cs = Math.cos(TH_CURTAIN), e = th - TH_CURTAIN;
      const tz = -o.A * cs, ty = o.B * sn;
      out.z = o.zc - o.A * sn + tz * e * 0.55; out.y = -o.dip + o.B * (1 - cs) + ty * e * 0.55 - 1.1 * o.B * e * e;
      out.tz = tz * 0.55; out.ty = ty * 0.55 - 2.2 * o.B * e;
    }
    return out;
  }

  /**
   * Superfície da frente (flat + face + lado de dentro do lábio).
   * Escreve em out: z, y, tz, ty (tangente unitária no plano z–y, no sentido de u crescente),
   * J (metros por unidade de u), th (ângulo).
   */
  front(o, u, out) {
    if (u <= 0) {
      const L = this.flatLen, k = clamp(-u, 0, 1);
      out.z = o.zc + k * L;
      out.y = -o.dip * (0.5 + 0.5 * Math.cos(Math.PI * k));
      const dy = -o.dip * 0.5 * Math.PI * Math.sin(Math.PI * k);     // dy/dk
      const m = Math.sqrt(L * L + dy * dy) || 1;
      out.tz = -L / m; out.ty = -dy / m; out.J = m; out.th = 0;
      return out;
    }
    const scale = u <= 1 ? o.thF : o.lipArc;
    const th = u <= 1 ? u * o.thF : o.thF + Math.min(u - 1, 1) * o.lipArc;
    this._pt(o, th, out);
    const m = Math.sqrt(out.tz * out.tz + out.ty * out.ty) || 1e-6;
    out.tz /= m; out.ty /= m; out.J = m * scale; out.th = th;
    return out;
  }

  /** Dorso da onda: w = 0 na ponta do lábio (ou crista), w = 1 no mar atrás. Escreve z, y. */
  back(o, w, out) {
    const hasLip = o.lipArc > 0.02;
    const tl = smooth(0, 25 * DEG, o.lipArc);
    const thB = hasLip ? Math.min(o.thTop, Math.max(o.thF, 125 * DEG)) : o.thF;
    const wl = hasLip && o.thTop > thB ? 0.3 : 0;
    const thickK = o.Hc * tl;
    if (w < wl) {
      const th = lerp(o.thTop, thB, w / wl);
      this._pt(o, th, _v);
      const m = Math.sqrt(_v.tz * _v.tz + _v.ty * _v.ty) || 1, d = (0.03 + 0.2 * smooth(o.thTop, o.thF, th)) * thickK;
      out.z = _v.z - (_v.ty / m) * d; out.y = _v.y + (_v.tz / m) * d;   // desloca para fora do tubo
      return out;
    }
    this._pt(o, thB, _v);
    const m = Math.sqrt(_v.tz * _v.tz + _v.ty * _v.ty) || 1, d = (0.03 + 0.2 * smooth(o.thTop, o.thF, thB)) * thickK;
    const z0 = _v.z - (_v.ty / m) * d, y0 = _v.y + (_v.tz / m) * d;
    // Tangente inicial: crista arredondada no ombro, aresta viva na parede, costas do lábio quando lançado.
    const k = smooth(40 * DEG, 80 * DEG, o.thF);
    let tz = lerp(_v.tz / m, -0.97, k), ty = lerp(_v.ty / m, -0.24, k);
    tz = lerp(tz, -_v.tz / m, tl * (o.thTop > thB ? 1 : 0.5)); ty = lerp(ty, -_v.ty / m, tl * (o.thTop > thB ? 1 : 0.5));
    const mt = Math.sqrt(tz * tz + ty * ty) || 1, L = this.backLen;
    const z1 = o.zWall - Math.max(L, z0 - o.zWall + 2), y1 = 0;
    const x = (w - wl) / (1 - wl), x2 = x * x, x3 = x2 * x;
    const h00 = 2 * x3 - 3 * x2 + 1, h10 = x3 - 2 * x2 + x, h01 = -2 * x3 + 3 * x2, h11 = x3 - x2;
    const mag = 0.6 * L;
    out.z = h00 * z0 + h10 * (tz / mt) * mag + h01 * z1 + h11 * -L * 0.8;
    out.y = h00 * y0 + h10 * (ty / mt) * mag + h01 * y1;
    return out;
  }

  // ───────────────────────────── consultas para a física ─────────────────────────────

  /**
   * Referencial local da superfície em (s, u) no instante t, com u ∈ [−1, 1].
   * out: x, y, z (posição); tu{x,y,z} tangente unitária subindo a face; ts{x,y,z} tangente unitária ao longo da onda;
   * n{x,y,z} normal unitária apontando para fora da água; J (m por unidade de u); slope (= tu.y, seno da inclinação);
   * col (a coluna usada, para ler phi, foamLine etc.).
   */
  frame(s, u, t, out = {}) {
    const o = this.column(s, t, this._a);
    const p = this.front(o, u, _f);
    out.x = s; out.y = p.y; out.z = p.z; out.J = p.J; out.th = p.th;
    const tu = out.tu || (out.tu = {}), ts = out.ts || (out.ts = {}), n = out.n || (out.n = {});
    tu.x = 0; tu.y = p.ty; tu.z = p.tz;
    // Tangente ao longo de s por diferença central.
    const e = 0.6;
    const p1 = this.front(this.column(s + e, t, this._b), u, _g), y1 = p1.y, z1 = p1.z;
    const p0 = this.front(this.column(s - e, t, this._c), u, _g);
    let dx = 2 * e, dy = y1 - p0.y, dz = z1 - p0.z;
    const m = Math.sqrt(dx * dx + dy * dy + dz * dz);
    ts.x = dx / m; ts.y = dy / m; ts.z = dz / m;
    // Normal = ts × tu, orientada para fora da água (para cima no flat).
    let nx = ts.y * tu.z - ts.z * tu.y, ny = ts.z * tu.x - ts.x * tu.z, nz = ts.x * tu.y - ts.y * tu.x;
    const mn = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    n.x = nx / mn; n.y = ny / mn; n.z = nz / mn;
    out.slope = tu.y;
    out.col = this.column(s, t, this._a);
    return out;
  }

  /**
   * Velocidade com que a água sobe a face, no referencial da onda (m/s), na altura y da coluna o.
   * É o que "empurra" o surfista: forte na base, fraca no lábio; fraca e turbulenta na espuma.
   */
  flow(o, y) {
    const k = clamp(1 - (y + o.dip) / (1.08 * Math.max(o.Hc, 0.05)), 0.04, 1);
    const live = clamp(o.H / (0.6 * this.H0), 0, 1);     // sem onda, sem empurrão
    return this.c * this.power * Math.sqrt(k) * live * (1 - 0.72 * o.aer);
  }

  /**
   * Altura da superfície sob um ponto (z) da coluna o. Para pouso de aéreo e detecção de "passou por trás".
   * Retorna out: y, u, region ('flat' | 'face' | 'back').
   */
  heightAt(o, z, out = {}) {
    if (z >= o.zc) {
      const k = clamp((z - o.zc) / this.flatLen, 0, 1);
      out.u = -k; out.y = -o.dip * (0.5 + 0.5 * Math.cos(Math.PI * k)); out.region = 'flat';
      return out;
    }
    const thMax = Math.min(o.thF, HALF_PI);
    const sn = (o.zc - z) / o.A;
    if (sn <= Math.sin(thMax)) {
      const th = Math.asin(clamp(sn, 0, 1));
      out.u = th / o.thF; out.y = -o.dip + o.B * (1 - Math.cos(th)); out.region = 'face';
      return out;
    }
    // Atrás da crista: dorso aproximado (decai até o nível do mar).
    const top = -o.dip + o.B * (1 - Math.cos(o.thF));
    const k = clamp((o.zWall - z) / this.backLen, 0, 1);
    out.u = 1; out.y = top * (0.5 + 0.5 * Math.cos(Math.PI * k)); out.region = 'back';
    return out;
  }

  /**
   * Altura do teto do tubo sobre o ponto z da coluna o, ou Infinity se não há teto ali.
   * O surfista está entubado quando há teto sobre ele e o lábio já passou da vertical por cima.
   */
  roofAt(o, z) {
    if (!o.covered) return Infinity;
    const zmin = o.zc - o.A, zmax = Math.max(o.zTip, o.zc);
    if (z < zmin || z > zmax) return Infinity;
    if (z <= o.zc) {
      const sn = (o.zc - z) / o.A;
      // Só há teto onde o lábio já chegou: o arco superior neste z corresponde ao ângulo π − asin(sn).
      if (Math.PI - Math.asin(Math.min(1, sn)) > o.thTop) return Infinity;
      return -o.dip + o.B * (1 + Math.sqrt(Math.max(0, 1 - sn * sn)));
    }
    // Do topo até a ponta do lábio: interpolação linear é suficiente.
    const top = -o.dip + 2 * o.B, k = (z - o.zc) / Math.max(1e-3, o.zTip - o.zc);
    return o.thTop >= Math.PI ? lerp(top, o.yTip, k) : Infinity;
  }
}

const _v = {}, _f = {}, _g = {};
