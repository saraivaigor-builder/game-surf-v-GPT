// Simplificação por colapso de arestas com métrica de erro quádrica (QEM), posicionamento em
// subconjunto (o vértice que sobra é sempre um vértice original): atributos originais (UV, pesos,
// normal da malha densa) continuam valendo sem interpolação.
// Extras: orçamento por região, penalidade por diferença de pesos de skin (preserva os anéis das
// articulações), costuras de UV e bordas só colapsam ao longo de si mesmas.

class Heap {
  constructor() { this.c = []; this.d = []; }
  get size() { return this.c.length; }
  push(cost, data) {
    const c = this.c, d = this.d; let i = c.length; c.push(cost); d.push(data);
    while (i > 0) { const p = (i - 1) >> 1; if (c[p] <= cost) break; c[i] = c[p]; d[i] = d[p]; i = p; }
    c[i] = cost; d[i] = data;
  }
  pop() {
    const c = this.c, d = this.d; const top = d[0]; const lc = c.pop(), ld = d.pop(); const n = c.length;
    if (n > 0) {
      let i = 0;
      for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && c[k + 1] < c[k]) k++; if (c[k] >= lc) break; c[i] = c[k]; d[i] = d[k]; i = k; }
      c[i] = lc; d[i] = ld;
    }
    return top;
  }
}

/**
 * @param {object} o
 * @param {Float64Array} o.pos       posições (n×3)
 * @param {Int32Array} o.tri         índices de posição (m×3)
 * @param {Int32Array} o.triUV       índices de UV por canto (m×3)
 * @param {Float32Array} o.W         pesos densos (n×nb)
 * @param {number} o.nb
 * @param {Uint8Array} o.region      região de cada vértice
 * @param {number[]} o.regionTarget  nº de triângulos desejado por região
 * @param {Float32Array} [o.scale]   multiplicador de custo por vértice (>1 protege)
 * @param {number} [o.skinLen]       comprimento característico da penalidade de skin
 * @returns {{tri:Int32Array, triUV:Int32Array}}
 */
export function decimate(o) {
  const { pos, W, nb, region, regionTarget } = o;
  const n = pos.length / 3;
  const tri = Int32Array.from(o.tri), triUV = Int32Array.from(o.triUV);
  const m = tri.length / 3;
  const scale = o.scale || new Float32Array(n).fill(1);
  const skinL2 = (o.skinLen ?? 0.15) ** 2;
  const faceAlive = new Uint8Array(m).fill(1);
  const vFaces = Array.from({ length: n }, () => []);
  for (let f = 0; f < m; f++) for (let k = 0; k < 3; k++) vFaces[tri[f * 3 + k]].push(f);

  const Q = new Float64Array(n * 10);
  const fn = new Float64Array(m * 3), fa = new Float64Array(m);
  const faceNormal = (f, out, oo) => {
    const a = tri[f * 3] * 3, b = tri[f * 3 + 1] * 3, c = tri[f * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l > 0) { nx /= l; ny /= l; nz /= l; }
    out[oo] = nx; out[oo + 1] = ny; out[oo + 2] = nz;
    return l * 0.5;
  };
  const addPlane = (v, a, b, c, d, w) => {
    const q = v * 10;
    Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d;
    Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d;
    Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d;
  };
  const vArea = new Float64Array(n);
  for (let f = 0; f < m; f++) {
    fa[f] = faceNormal(f, fn, f * 3);
    const a = tri[f * 3] * 3;
    const d = -(fn[f * 3] * pos[a] + fn[f * 3 + 1] * pos[a + 1] + fn[f * 3 + 2] * pos[a + 2]);
    for (let k = 0; k < 3; k++) { addPlane(tri[f * 3 + k], fn[f * 3], fn[f * 3 + 1], fn[f * 3 + 2], d, fa[f]); vArea[tri[f * 3 + k]] += fa[f] / 3; }
  }
  // arestas: borda (1 face) e costura de UV
  const ekey = (a, b) => (a < b ? a * n + b : b * n + a);
  const edgeFaces = new Map();
  for (let f = 0; f < m; f++) for (let k = 0; k < 3; k++) {
    const a = tri[f * 3 + k], b = tri[f * 3 + (k + 1) % 3];
    const key = ekey(a, b);
    let e = edgeFaces.get(key); if (!e) edgeFaces.set(key, e = []);
    e.push(f);
  }
  const uvOf = (f, v) => (tri[f * 3] === v ? triUV[f * 3] : tri[f * 3 + 1] === v ? triUV[f * 3 + 1] : triUV[f * 3 + 2]);
  const isBoundary = new Uint8Array(n), seamCount = new Uint8Array(n);
  const boundaryEdge = new Set(), seamEdge = new Set();
  for (const [key, fs] of edgeFaces) {
    const a = Math.floor(key / n), b = key % n;
    if (fs.length === 1) {
      boundaryEdge.add(key); isBoundary[a] = 1; isBoundary[b] = 1;
      // plano perpendicular à face passando pela aresta: segura o contorno
      const f = fs[0];
      const ex = pos[b * 3] - pos[a * 3], ey = pos[b * 3 + 1] - pos[a * 3 + 1], ez = pos[b * 3 + 2] - pos[a * 3 + 2];
      let px = ey * fn[f * 3 + 2] - ez * fn[f * 3 + 1], py = ez * fn[f * 3] - ex * fn[f * 3 + 2], pz = ex * fn[f * 3 + 1] - ey * fn[f * 3];
      const l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
      const d = -(px * pos[a * 3] + py * pos[a * 3 + 1] + pz * pos[a * 3 + 2]);
      const w = (ex * ex + ey * ey + ez * ez) * 4;
      addPlane(a, px, py, pz, d, w); addPlane(b, px, py, pz, d, w);
    } else if (fs.length === 2) {
      if (uvOf(fs[0], a) !== uvOf(fs[1], a) || uvOf(fs[0], b) !== uvOf(fs[1], b)) seamEdge.add(key);
    }
  }
  for (let v = 0; v < n; v++) { const s = new Set(); for (const f of vFaces[v]) s.add(uvOf(f, v)); seamCount[v] = s.size; }

  const regionCount = new Int32Array(regionTarget.length);
  const faceRegion = new Uint8Array(m);
  for (let f = 0; f < m; f++) {
    // região da face = maior região entre os cantos (as regiões "caras" têm índice maior)
    const r = Math.max(region[tri[f * 3]], region[tri[f * 3 + 1]], region[tri[f * 3 + 2]]);
    faceRegion[f] = r; regionCount[r]++;
  }

  const stamp = new Int32Array(n);
  const vAlive = new Uint8Array(n).fill(1);
  const heap = new Heap();
  const qEval = (q, x, y, z) => Q[q] * x * x + 2 * Q[q + 1] * x * y + 2 * Q[q + 2] * x * z + 2 * Q[q + 3] * x + Q[q + 4] * y * y + 2 * Q[q + 5] * y * z + 2 * Q[q + 6] * y + Q[q + 7] * z * z + 2 * Q[q + 8] * z + Q[q + 9];
  const neighbors = (v) => { const s = new Set(); for (const f of vFaces[v]) for (let k = 0; k < 3; k++) { const w = tri[f * 3 + k]; if (w !== v) s.add(w); } return s; };
  const pushEdge = (u, v) => {
    // u some, v fica
    if (seamCount[u] > 2) return;
    const key = ekey(u, v);
    if (isBoundary[u] && !boundaryEdge.has(key)) return;
    if (seamCount[u] > 1 && !seamEdge.has(key)) return;
    if (seamCount[u] < 2 && seamEdge.has(key)) return;
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let cost = Math.max(0, qEval(u * 10, x, y, z)) + Math.max(0, qEval(v * 10, x, y, z));
    let dw = 0;
    for (let b = 0; b < nb; b++) { const d = W[u * nb + b] - W[v * nb + b]; dw += d * d; }
    cost += dw * vArea[u] * skinL2;
    cost *= scale[u];
    heap.push(cost, [u, v, stamp[u], stamp[v]]);
  };
  for (let v = 0; v < n; v++) if (vFaces[v].length) for (const w of neighbors(v)) pushEdge(v, w);

  const tmpN = new Float64Array(3);
  let collapses = 0;
  const totalTarget = regionTarget.reduce((a, b) => a + b, 0);
  let alive = m;
  while (heap.size && alive > totalTarget) {
    const [u, v, su, sv] = heap.pop();
    if (!vAlive[u] || !vAlive[v] || stamp[u] !== su || stamp[v] !== sv) continue;
    const key = ekey(u, v);
    const shared = [];
    for (const f of vFaces[u]) if (tri[f * 3] === v || tri[f * 3 + 1] === v || tri[f * 3 + 2] === v) shared.push(f);
    if (shared.length === 0) continue;
    // orçamento por região
    const r = region[u];
    if (regionCount[r] - shared.length < regionTarget[r]) continue;
    // condição de vínculo: vizinhos comuns = nº de faces compartilhadas
    const nu = neighbors(u), nv = neighbors(v);
    let common = 0; for (const w of nu) if (nv.has(w)) common++;
    if (common !== shared.length) continue;
    if (nu.size < 3) continue;
    // mapa de UV do u para o v (por lado da costura)
    const uvMap = new Map();
    for (const f of shared) uvMap.set(uvOf(f, u), uvOf(f, v));
    let ok = true;
    // faces sobreviventes não podem virar nem degenerar
    for (const f of vFaces[u]) {
      if (shared.includes(f)) continue;
      if (!uvMap.has(uvOf(f, u))) { ok = false; break; }
      const i0 = tri[f * 3], i1 = tri[f * 3 + 1], i2 = tri[f * 3 + 2];
      const a = (i0 === u ? v : i0) * 3, b = (i1 === u ? v : i1) * 3, c = (i2 === u ? v : i2) * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) { ok = false; break; }
      if ((nx * fn[f * 3] + ny * fn[f * 3 + 1] + nz * fn[f * 3 + 2]) / l < 0.25) { ok = false; break; }
      // evita lascas: razão área/aresta²
      const e2 = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz);
      if (l / e2 < 0.04) { ok = false; break; }
    }
    if (!ok) continue;
    // colapsa
    for (const f of shared) {
      faceAlive[f] = 0; alive--; regionCount[faceRegion[f]]--;
      for (let k = 0; k < 3; k++) { const w = tri[f * 3 + k]; if (w !== u) { const a = vFaces[w]; a.splice(a.indexOf(f), 1); } }
    }
    for (const f of vFaces[u]) {
      if (!faceAlive[f]) continue;
      for (let k = 0; k < 3; k++) if (tri[f * 3 + k] === u) { tri[f * 3 + k] = v; triUV[f * 3 + k] = uvMap.get(triUV[f * 3 + k]); }
      vFaces[v].push(f);
      faceNormal(f, fn, f * 3);
    }
    vFaces[u] = []; vAlive[u] = 0;
    for (let k = 0; k < 10; k++) Q[v * 10 + k] += Q[u * 10 + k];
    vArea[v] += vArea[u];
    // arestas de borda/costura herdadas
    for (const w of nu) {
      if (w === v) continue;
      const ko = ekey(u, w), kn = ekey(v, w);
      if (boundaryEdge.has(ko)) boundaryEdge.add(kn);
      if (seamEdge.has(ko)) seamEdge.add(kn);
    }
    stamp[v]++;
    for (const w of neighbors(v)) { pushEdge(v, w); pushEdge(w, v); }
    collapses++;
  }
  // compacta
  const outTri = [], outUV = [];
  for (let f = 0; f < m; f++) if (faceAlive[f]) { outTri.push(tri[f * 3], tri[f * 3 + 1], tri[f * 3 + 2]); outUV.push(triUV[f * 3], triUV[f * 3 + 1], triUV[f * 3 + 2]); }
  return { tri: Int32Array.from(outTri), triUV: Int32Array.from(outUV), collapses, regionCount: Array.from(regionCount) };
}
