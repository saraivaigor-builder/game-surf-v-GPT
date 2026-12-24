// Utilidades de geometria do pipeline: normais, oclusão ambiente local, recorte de cascas.

/** Normais por vértice (ponderadas por área) a partir de triângulos indexados por posição. */
export function vertexNormals(pos, tri) {
  const n = new Float64Array(pos.length);
  for (let f = 0; f < tri.length; f += 3) {
    const a = tri[f] * 3, b = tri[f + 1] * 3, c = tri[f + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

/** Divide quads pela diagonal mais curta. Devolve índices de posição e de UV por canto. */
export function triangulate(faces, pos) {
  const tri = [], uv = [];
  const d2 = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  for (const f of faces) {
    const v = f.v, t = f.t;
    if (v.length === 3) { tri.push(v[0], v[1], v[2]); uv.push(t[0], t[1], t[2]); continue; }
    if (d2(v[0], v[2]) <= d2(v[1], v[3])) { tri.push(v[0], v[1], v[2], v[0], v[2], v[3]); uv.push(t[0], t[1], t[2], t[0], t[2], t[3]); }
    else { tri.push(v[0], v[1], v[3], v[1], v[2], v[3]); uv.push(t[0], t[1], t[3], t[1], t[2], t[3]); }
  }
  return { tri: Int32Array.from(tri), triUV: Int32Array.from(uv) };
}

/** Oclusão ambiente local por vértice (0 = fechado, 1 = aberto), raios curtos de alcance `reach`. */
export function ambientOcclusion(pos, nrm, tri, verts, reach, rays = 32) {
  const cell = reach;
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < tri.length; i++) for (let k = 0; k < 3; k++) { const p = pos[tri[i] * 3 + k]; if (p < mn[k]) mn[k] = p; if (p > mx[k]) mx[k] = p; }
  const dim = [0, 1, 2].map((k) => Math.max(1, Math.ceil((mx[k] - mn[k]) / cell) + 1));
  const grid = new Map();
  const key = (x, y, z) => (x * dim[1] + y) * dim[2] + z;
  for (let f = 0; f < tri.length; f += 3) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) { const p = pos[tri[f + c] * 3 + k]; if (p < lo[k]) lo[k] = p; if (p > hi[k]) hi[k] = p; }
    const a = lo.map((v, k) => Math.floor((v - mn[k]) / cell)), b = hi.map((v, k) => Math.floor((v - mn[k]) / cell));
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = key(x, y, z); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(f); }
  }
  // direções fixas (Fibonacci no hemisfério, ponderação por cosseno)
  const dirs = [];
  for (let i = 0; i < rays; i++) { const u = (i + 0.5) / rays, ph = i * 2.399963229728653; const ct = Math.sqrt(1 - u), st = Math.sqrt(u); dirs.push([st * Math.cos(ph), st * Math.sin(ph), ct]); }
  const out = new Float32Array(pos.length / 3).fill(1);
  const seen = new Set();
  for (const v of verts) {
    const px = pos[v * 3], py = pos[v * 3 + 1], pz = pos[v * 3 + 2];
    const nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2];
    // base ortonormal
    let tx, ty, tz;
    if (Math.abs(nx) < 0.9) { tx = 0; ty = -nz; tz = ny; } else { tx = nz; ty = 0; tz = -nx; }
    let l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    const ox = px + nx * reach * 0.01, oy = py + ny * reach * 0.01, oz = pz + nz * reach * 0.01;
    seen.clear();
    const c0 = [Math.floor((ox - reach - mn[0]) / cell), Math.floor((oy - reach - mn[1]) / cell), Math.floor((oz - reach - mn[2]) / cell)];
    const c1 = [Math.floor((ox + reach - mn[0]) / cell), Math.floor((oy + reach - mn[1]) / cell), Math.floor((oz + reach - mn[2]) / cell)];
    for (let x = c0[0]; x <= c1[0]; x++) for (let y = c0[1]; y <= c1[1]; y++) for (let z = c0[2]; z <= c1[2]; z++) { const lst = grid.get(key(x, y, z)); if (lst) for (const f of lst) seen.add(f); }
    const cand = [];
    for (const f of seen) if (tri[f] !== v && tri[f + 1] !== v && tri[f + 2] !== v) cand.push(f);
    let occ = 0;
    for (const d of dirs) {
      const dx = tx * d[0] + bx * d[1] + nx * d[2], dy = ty * d[0] + by * d[1] + ny * d[2], dz = tz * d[0] + bz * d[1] + nz * d[2];
      let best = reach;
      for (const f of cand) {
        const a = tri[f] * 3, b = tri[f + 1] * 3, c = tri[f + 2] * 3;
        const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
        const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x;
        const det = e1x * hx + e1y * hy + e1z * hz;
        if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det;
        const sx = ox - pos[a], sy = oy - pos[a + 1], sz = oz - pos[a + 2];
        const u = (sx * hx + sy * hy + sz * hz) * inv; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const w = (dx * qx + dy * qy + dz * qz) * inv; if (w < 0 || u + w > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t > 1e-6 && t < best) best = t;
      }
      if (best < reach) occ += 1 - best / reach;
    }
    out[v] = 1 - occ / rays;
  }
  return out;
}

/** Suaviza um campo escalar por vértice usando a conectividade dos triângulos. */
export function smoothField(field, tri, iters = 1, keep = 0.5) {
  const n = field.length;
  let cur = Float32Array.from(field);
  for (let it = 0; it < iters; it++) {
    const sum = new Float32Array(n), cnt = new Float32Array(n);
    for (let f = 0; f < tri.length; f += 3) for (let k = 0; k < 3; k++) { const a = tri[f + k], b = tri[f + (k + 1) % 3]; sum[a] += cur[b]; cnt[a]++; sum[b] += cur[a]; cnt[b]++; }
    const nxt = new Float32Array(n);
    for (let i = 0; i < n; i++) nxt[i] = cnt[i] ? cur[i] * keep + (sum[i] / cnt[i]) * (1 - keep) : cur[i];
    cur = nxt;
  }
  return cur;
}

/**
 * Recorta a malha pelo isovalor 0 de um campo por vértice e devolve a parte com campo > 0.
 * Vértices novos nascem nas arestas cortadas (atributos interpolados por `lerpVertex`).
 * @returns {{tri:number[], verts:Array}} verts: [{a, b, t}] onde b = -1 para vértice original a.
 */
export function clipByField(tri, triUV, field) {
  const verts = [], map = new Map(), out = [];
  const orig = (p, uv) => { const k = p + '/' + uv; let i = map.get(k); if (i == null) { i = verts.length; verts.push({ a: p, ua: uv, b: -1, ub: -1, t: 0 }); map.set(k, i); } return i; };
  const cut = (p, uvp, q, uvq) => {
    // ordem canônica para a aresta compartilhada gerar o mesmo vértice
    if (p > q) { const t1 = p; p = q; q = t1; const t2 = uvp; uvp = uvq; uvq = t2; }
    const k = p + '/' + uvp + '>' + q + '/' + uvq; let i = map.get(k);
    if (i == null) { const t = field[p] / (field[p] - field[q]); i = verts.length; verts.push({ a: p, ua: uvp, b: q, ub: uvq, t }); map.set(k, i); }
    return i;
  };
  for (let f = 0; f < tri.length; f += 3) {
    const p = [tri[f], tri[f + 1], tri[f + 2]], u = [triUV[f], triUV[f + 1], triUV[f + 2]];
    const inside = p.map((v) => field[v] > 0);
    const cnt = inside[0] + inside[1] + inside[2];
    if (cnt === 0) continue;
    if (cnt === 3) { out.push(orig(p[0], u[0]), orig(p[1], u[1]), orig(p[2], u[2])); continue; }
    const poly = [];
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3;
      if (inside[k]) poly.push(orig(p[k], u[k]));
      if (inside[k] !== inside[j]) poly.push(cut(p[k], u[k], p[j], u[j]));
    }
    for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0], poly[k], poly[k + 1]);
  }
  return { tri: out, verts };
}
