// MARÉ ALTA — cenário: construtor de malha. Todo o litoral opaco de uma praia vira UMA geometria
// (um draw call); as luzes noturnas vão numa segunda lista (pontos aditivos, outro draw call).
//
// Vértice: posição(3) normal(3) cor linear(3) aM(4) = (tipo, parâmetro, u, v). Os tipos estão em TIPO;
// o significado de (parâmetro, u, v) muda por tipo e está documentado em material.js.
import * as THREE from 'three';

export const TIPO = { TERRENO: 0, AREIA: 1, FACHADA: 2, LISO: 3, COPA: 4, AGUA: 5, MACICO: 6 };

let _tmp = new Float32Array(3 * 4096), _tmpN = new Float32Array(3 * 4096);
const _P = [0, 0, 0], _C = new Float32Array(7);

export class Malha {
  /** @param {number} maxTris teto de triângulos (orçamento do nível); adereços param de entrar quando acaba */
  constructor(maxTris = 30000) {
    this.maxTris = maxTris;
    this.cap = 8192; this.nv = 0;
    this.P = new Float32Array(this.cap * 3); this.N = new Float32Array(this.cap * 3);
    this.C = new Float32Array(this.cap * 3); this.A = new Float32Array(this.cap * 4);
    this.I = [];
    /** Luzes noturnas: x, y, z, r, g, b, tamanho (m), fase. */
    this.luzes = [];
    this.recusados = 0;
  }

  get tris() { return this.I.length / 3; }
  /** Cabe mais n triângulos no orçamento? (adereços perguntam antes de entrar) */
  cabe(n) { if (this.tris + n <= this.maxTris) return true; this.recusados += n; return false; }

  _cresce(n) {
    if (this.nv + n <= this.cap) return;
    let c = this.cap; while (c < this.nv + n) c *= 2;
    const g = (a, k) => { const b = new Float32Array(c * k); b.set(a.subarray(0, this.nv * k)); return b; };
    this.P = g(this.P, 3); this.N = g(this.N, 3); this.C = g(this.C, 3); this.A = g(this.A, 4);
    this.cap = c;
  }

  /** Acrescenta um vértice e devolve o índice. */
  v(x, y, z, nx, ny, nz, r, g, b, tipo = 0, par = 0, u = 0, w = 0) {
    this._cresce(1);
    const i = this.nv++, a = i * 3, q = i * 4;
    this.P[a] = x; this.P[a + 1] = y; this.P[a + 2] = z;
    this.N[a] = nx; this.N[a + 1] = ny; this.N[a + 2] = nz;
    this.C[a] = r; this.C[a + 1] = g; this.C[a + 2] = b;
    this.A[q] = tipo; this.A[q + 1] = par; this.A[q + 2] = u; this.A[q + 3] = w;
    return i;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }

  /**
   * Grade nu × nv com normais suaves calculadas na própria grade.
   *   pos(u, v, P)            escreve P[0..2]
   *   cor(u, v, P, N, C)      escreve C[0..2] = rgb linear e C[3..6] = aM
   * o.polo  : a linha v = 0 é um ponto só (grade polar: u = ângulo, v = raio)
   * o.fecha : costura u = 1 em u = 0
   * o.corte : descarta triângulos com os três vértices abaixo desse y (parte submersa)
   */
  grade(nu, nv, pos, cor, o = {}) {
    const cols = nu + 1, rows = nv + 1, n = cols * rows;
    if (_tmp.length < n * 3) { _tmp = new Float32Array(n * 3); _tmpN = new Float32Array(n * 3); }
    const T = _tmp, Nn = _tmpN;
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k += 3) {
      pos(i / nu, j / nv, _P);
      T[k] = _P[0]; T[k + 1] = _P[1]; T[k + 2] = _P[2];
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = (j * cols + i) * 3;
      if (o.polo && j === 0) { Nn[k] = 0; Nn[k + 1] = 1; Nn[k + 2] = 0; continue; }
      let i0 = i - 1, i1 = i + 1;
      if (o.fecha) { if (i0 < 0) i0 = nu - 1; if (i1 > nu) i1 = 1; } else { if (i0 < 0) i0 = 0; if (i1 > nu) i1 = nu; }
      const j0 = j > 0 ? j - 1 : 0, j1 = j < nv ? j + 1 : nv;
      const a = (j * cols + i0) * 3, b = (j * cols + i1) * 3, c = (j0 * cols + i) * 3, d = (j1 * cols + i) * 3;
      const ux = T[b] - T[a], uy = T[b + 1] - T[a + 1], uz = T[b + 2] - T[a + 2];
      const vx = T[d] - T[c], vy = T[d + 1] - T[c + 1], vz = T[d + 2] - T[c + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      Nn[k] = nx; Nn[k + 1] = ny; Nn[k + 2] = nz;
    }
    const base = this.nv;
    this._cresce(n);
    const N3 = [0, 0, 0];
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k += 3) {
      _P[0] = T[k]; _P[1] = T[k + 1]; _P[2] = T[k + 2];
      N3[0] = Nn[k]; N3[1] = Nn[k + 1]; N3[2] = Nn[k + 2];
      _C[0] = 0.5; _C[1] = 0.5; _C[2] = 0.5; _C[3] = 0; _C[4] = 0; _C[5] = 0; _C[6] = 0;
      cor(i / nu, j / nv, _P, N3, _C);
      this.v(_P[0], _P[1], _P[2], N3[0], N3[1], N3[2], _C[0], _C[1], _C[2], _C[3], _C[4], _C[5], _C[6]);
    }
    const corte = o.corte, tem = corte !== undefined, I = this.I, Y = this.P;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      if (tem) {
        const ya = Y[a * 3 + 1] < corte, yb = Y[b * 3 + 1] < corte, yc = Y[c * 3 + 1] < corte, yd = Y[d * 3 + 1] < corte;
        if (!(o.polo && j === 0) && !(ya && yc && yb)) I.push(a, c, b);
        if (!(yb && yc && yd)) I.push(b, c, d);
      } else {
        if (!(o.polo && j === 0)) I.push(a, c, b);
        I.push(b, c, d);
      }
    }
  }

  /**
   * Caixa sem fundo (10 triângulos). Eixo local x gira `rot` rad em torno de y.
   * o.tipo/o.par: aM das paredes (FACHADA usa u, v em vãos e andares); o.teto: cor da laje; o.vao, o.andar em metros.
   */
  caixa(cx, y0, cz, sx, sy, sz, rot, cor, o = {}) {
    if (!this.cabe(10)) return false;
    const ca = Math.cos(rot), sa = Math.sin(rot), hx = sx / 2, hz = sz / 2;
    const tipo = o.tipo ?? TIPO.LISO, par = o.par ?? 0, vao = o.vao ?? 3.3, andar = o.andar ?? 3;
    const X = (lx, lz) => cx + lx * ca - lz * sa, Z = (lx, lz) => cz + lx * sa + lz * ca;
    const y1 = y0 + sy, r = cor[0], g = cor[1], b = cor[2];
    // paredes: (canto inicial, canto final, normal local)
    const W = [[-hx, -hz, hx, -hz, 0, -1], [hx, -hz, hx, hz, 1, 0], [hx, hz, -hx, hz, 0, 1], [-hx, hz, -hx, -hz, -1, 0]];
    for (let k = 0; k < 4; k++) {
      const w = W[k], nx = w[4] * ca - w[5] * sa, nz = w[4] * sa + w[5] * ca;
      const len = Math.hypot(w[2] - w[0], w[3] - w[1]), u1 = Math.max(1, Math.round(len / vao)), v1 = Math.max(1, Math.round(sy / andar));
      const a = this.v(X(w[0], w[1]), y0, Z(w[0], w[1]), nx, 0, nz, r, g, b, tipo, par, 0, 0);
      const c = this.v(X(w[2], w[3]), y0, Z(w[2], w[3]), nx, 0, nz, r, g, b, tipo, par, u1, 0);
      const d = this.v(X(w[2], w[3]), y1, Z(w[2], w[3]), nx, 0, nz, r, g, b, tipo, par, u1, v1);
      const e = this.v(X(w[0], w[1]), y1, Z(w[0], w[1]), nx, 0, nz, r, g, b, tipo, par, 0, v1);
      this.quad(a, c, d, e);
    }
    const t = o.teto || [r * 0.7, g * 0.7, b * 0.7];
    const a = this.v(X(-hx, -hz), y1, Z(-hx, -hz), 0, 1, 0, t[0], t[1], t[2], TIPO.LISO, 0, 0, 0);
    const c = this.v(X(hx, -hz), y1, Z(hx, -hz), 0, 1, 0, t[0], t[1], t[2], TIPO.LISO, 0, 0, 0);
    const d = this.v(X(hx, hz), y1, Z(hx, hz), 0, 1, 0, t[0], t[1], t[2], TIPO.LISO, 0, 0, 0);
    const e = this.v(X(-hx, hz), y1, Z(-hx, hz), 0, 1, 0, t[0], t[1], t[2], TIPO.LISO, 0, 0, 0);
    this.quad(a, c, d, e);
    return true;
  }

  /** Telhado de duas águas sobre a caixa (cumeeira ao longo do eixo local x). 6 triângulos. */
  telhado2(cx, y0, cz, sx, sz, alt, rot, cor, beiral = 0.4) {
    if (!this.cabe(6)) return false;
    const ca = Math.cos(rot), sa = Math.sin(rot), hx = sx / 2 + beiral, hz = sz / 2 + beiral;
    const X = (lx, lz) => cx + lx * ca - lz * sa, Z = (lx, lz) => cz + lx * sa + lz * ca;
    const r = cor[0], g = cor[1], b = cor[2], ny = hz / Math.hypot(hz, alt), nh = alt / Math.hypot(hz, alt);
    for (const s of [-1, 1]) {
      const nx = -s * nh * sa, nz = s * nh * ca;
      const a = this.v(X(-hx, s * hz), y0, Z(-hx, s * hz), nx, ny, nz, r, g, b, TIPO.LISO);
      const c = this.v(X(hx, s * hz), y0, Z(hx, s * hz), nx, ny, nz, r, g, b, TIPO.LISO);
      const d = this.v(X(hx, 0), y0 + alt, Z(hx, 0), nx, ny, nz, r, g, b, TIPO.LISO);
      const e = this.v(X(-hx, 0), y0 + alt, Z(-hx, 0), nx, ny, nz, r, g, b, TIPO.LISO);
      this.quad(a, c, d, e);
    }
    // oitões
    for (const s of [-1, 1]) {
      const nx = s * ca, nz = s * sa, k = 0.92;
      const a = this.v(X(s * (hx - beiral), -hz + beiral), y0, Z(s * (hx - beiral), -hz + beiral), nx, 0, nz, k, k, k * 0.96, TIPO.LISO);
      const c = this.v(X(s * (hx - beiral), hz - beiral), y0, Z(s * (hx - beiral), hz - beiral), nx, 0, nz, k, k, k * 0.96, TIPO.LISO);
      const d = this.v(X(s * (hx - beiral), 0), y0 + alt, Z(s * (hx - beiral), 0), nx, 0, nz, k, k, k * 0.96, TIPO.LISO);
      this.tri(a, c, d);
    }
    return true;
  }

  /** Pirâmide/cone de n lados com a base em y0 (telhado de quatro águas, guarda-sol, coruchéu). n triângulos. */
  cone(cx, y0, cz, raio, alt, n, cor, o = {}) {
    if (!this.cabe(n)) return false;
    const tipo = o.tipo ?? TIPO.LISO, par = o.par ?? 0, rot = o.rot ?? 0, r = cor[0], g = cor[1], b = cor[2];
    const k = raio / Math.hypot(raio, alt), ny = k, nh = alt / Math.hypot(raio, alt);
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i / n) * 6.283185, a1 = rot + ((i + 1) / n) * 6.283185, am = (a0 + a1) / 2;
      const sh = o.gomos && i % 2 ? 0.72 : 1;
      const nx = Math.cos(am) * nh, nz = Math.sin(am) * nh;
      const a = this.v(cx + Math.cos(a0) * raio, y0, cz + Math.sin(a0) * raio, nx, ny, nz, r * sh, g * sh, b * sh, tipo, par);
      const c = this.v(cx + Math.cos(a1) * raio, y0, cz + Math.sin(a1) * raio, nx, ny, nz, r * sh, g * sh, b * sh, tipo, par);
      const d = this.v(cx, y0 + alt, cz, nx, ny, nz, r * sh, g * sh, b * sh, tipo, par);
      this.tri(a, c, d);
    }
    return true;
  }

  /** Quadrilátero solto (4 vértices dados em ordem), normal única. 2 triângulos. */
  placa(p0, p1, p2, p3, n, cor, tipo = TIPO.LISO, par = 0, w = 0) {
    if (!this.cabe(2)) return false;
    const r = cor[0], g = cor[1], b = cor[2];
    const a = this.v(p0[0], p0[1], p0[2], n[0], n[1], n[2], r, g, b, tipo, par, 0, w);
    const c = this.v(p1[0], p1[1], p1[2], n[0], n[1], n[2], r, g, b, tipo, par, 1, w);
    const d = this.v(p2[0], p2[1], p2[2], n[0], n[1], n[2], r, g, b, tipo, par, 1, w);
    const e = this.v(p3[0], p3[1], p3[2], n[0], n[1], n[2], r, g, b, tipo, par, 0, w);
    this.quad(a, c, d, e);
    return true;
  }

  /** Ponto de luz (aceso do pôr do sol em diante). tam em metros; negativo = luz de longe, que só acende à noite. */
  luz(x, y, z, cor, tam = 1.5) { this.luzes.push(x, y, z, cor[0], cor[1], cor[2], tam, (x * 12.9898 + z * 78.233) % 6.283); }

  geometria() {
    const g = new THREE.BufferGeometry(), n = this.nv;
    g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.C.slice(0, n * 3), 3));
    g.setAttribute('aM', new THREE.BufferAttribute(this.A.slice(0, n * 4), 4));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(this.I) : Uint16Array.from(this.I), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);     // o litoral cerca a câmera: nunca recorta
    return g;
  }

  geometriaLuzes() {
    const L = this.luzes, n = L.length / 8;
    if (!n) return null;
    const p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      p[i * 3] = L[i * 8]; p[i * 3 + 1] = L[i * 8 + 1]; p[i * 3 + 2] = L[i * 8 + 2];
      c[i * 3] = L[i * 8 + 3]; c[i * 3 + 1] = L[i * 8 + 4]; c[i * 3 + 2] = L[i * 8 + 5];
      s[i * 2] = L[i * 8 + 6]; s[i * 2 + 1] = L[i * 8 + 7];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  }
}
