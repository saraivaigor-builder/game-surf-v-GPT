#!/usr/bin/env node
// Pipeline do personagem do MARÉ ALTA.
//   node tools/character/build.mjs
// Entrada: dados CC0 do MakeHuman em tools/character/vendor/makehuman (malha-base hm08, targets,
// esqueleto padrão e pesos). Saída: public/assets/character/surfer-{m,f}.bin (+ manifest.json).
// Etapas por corpo: targets → normais/oclusão → esqueleto de jogo (39 ossos) → pesos (máx. 4) →
// simplificação QEM com orçamento por região → olhos → roupas por casca recortada → cabelo → binário.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBaseMesh, macroTargets, applyTargets, loadRig, boneHead, boneTail } from './lib/mh.mjs';
import { buildSkeleton, mapWeights, top4 } from './lib/skeleton.mjs';
import { vertexNormals, triangulate, ambientOcclusion, smoothField, clipByField } from './lib/geom.mjs';
import { decimate } from './lib/decimate.mjs';
import { Packer, packMesh } from './lib/pack.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VENDOR = path.join(HERE, 'vendor/makehuman');
const DATA = path.join(VENDOR, 'data');
const OUT = path.resolve(HERE, '../../public/assets/character');
const log = (...a) => console.log(...a);

const BODIES = {
  m: {
    label: 'masculino atlético',
    params: {
      gender: 1, muscle: 0.8, weight: 0.42, height: 0.52, proportions: 0.85,
      details: {
        'torso/torso-vshape-incr': 0.3, 'stomach/stomach-tone-incr': 0.55, 'torso/torso-muscle-dorsi-incr': 0.3,
        'armslegs/l-upperarm-shoulder-muscle-incr': 0.3, 'armslegs/r-upperarm-shoulder-muscle-incr': 0.3,
      },
    },
    budget: { body: 6500, feet: 1000, hands: 1640, head: 4000 },
    shortHem: 0.8,
  },
  f: {
    label: 'feminino atlético',
    params: {
      gender: 0, muscle: 0.7, weight: 0.4, height: 0.56, proportions: 0.9, cup: 0.42, firmness: 0.85,
      details: { 'stomach/stomach-tone-incr': 0.45, 'torso/torso-muscle-dorsi-incr': 0.15, 'armslegs/l-upperarm-shoulder-muscle-incr': 0.15, 'armslegs/r-upperarm-shoulder-muscle-incr': 0.15 },
    },
    budget: { body: 6500, feet: 1000, hands: 1640, head: 4000 },
    shortHem: 0.5,
  },
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function distSeg(p, a, b) { const ab = sub(b, a), ap = sub(p, a); const t = clamp01(dot(ap, ab) / (dot(ab, ab) || 1)); return len(sub(ap, [ab[0] * t, ab[1] * t, ab[2] * t])); }
/** parâmetro axial e distância perpendicular de p ao segmento a→b */
function axial(p, a, b) { const ab = sub(b, a), ap = sub(p, a); const L2 = dot(ab, ab); const t = dot(ap, ab) / L2; const perp = len(sub(ap, [ab[0] * t, ab[1] * t, ab[2] * t])); return { t, perp, L: Math.sqrt(L2) }; }

function buildBody(key, cfg, base, rig) {
  log(`\n== corpo ${key} (${cfg.label})`);
  const targets = macroTargets(cfg.params);
  const { V, used } = applyTargets(base.V, path.join(DATA, 'targets'), targets, log);
  const VT = base.VT;
  const nAll = V.length / 3;
  const P = (i) => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]];

  const bodyFaces = base.faces.filter((f) => f.g === 'body');
  let nBody = 0; for (const f of bodyFaces) for (const v of f.v) if (v + 1 > nBody) nBody = v + 1;
  const full = triangulate(bodyFaces, V);
  const nrm = vertexNormals(V, full.tri);
  let groundY = 1e9, topY = -1e9;
  for (let i = 0; i < nBody; i++) { groundY = Math.min(groundY, V[i * 3 + 1]); topY = Math.max(topY, V[i * 3 + 1]); }
  const S = (topY - groundY) / 18; // escala relativa a 1,80 m
  log(`  altura ${((topY - groundY) / 10).toFixed(3)} m, ${full.tri.length / 3} triângulos na malha-base`);

  const skel = buildSkeleton(rig, V, groundY);
  const nb = skel.bones.length;
  const W = mapWeights(rig, skel, nAll);
  const B = (name) => skel.bones[skel.index.get(name)].pos;
  const wOf = (v, names) => { let s = 0; for (const n of names) s += W[v * nb + skel.index.get(n)]; return s; };
  const sided = (list) => list.flatMap((n) => [n + '.L', n + '.R']);
  const ARM = sided(['upperarm', 'upperarm2', 'forearm', 'forearm2', 'hand', 'thumb1', 'thumb2', 'fingers1', 'fingers2']);
  const FOREARM = sided(['forearm', 'forearm2', 'hand', 'thumb1', 'thumb2', 'fingers1', 'fingers2']);
  const HAND = sided(['hand', 'thumb1', 'thumb2', 'fingers1', 'fingers2']);
  const FOOT = sided(['foot', 'toes']);
  const HEAD = ['head', 'neck1'];

  // pesos crus de grupos de ossos faciais (para pintura e proteção)
  const mhGroup = (re) => { const o = new Float32Array(nAll); for (const [bn, list] of Object.entries(rig.weights)) if (re.test(bn)) for (const [vi, w] of list) o[vi] += w; return o; };
  const wLips = mhGroup(/^oris/), wFace = mhGroup(/^(oris|orbicularis|levator|oculi|risorius)/), wLids = mhGroup(/^orbicularis/);

  // olhos (auxiliares da malha-base)
  const eyeFaces = base.faces.filter((f) => f.g === 'helper-l-eye' || f.g === 'helper-r-eye');
  const eyeTri = triangulate(eyeFaces, V);

  // oclusão ambiente local (dobras, narinas, órbitas, orelhas, entre dedos)
  const occluders = new Int32Array(full.tri.length + eyeTri.tri.length); occluders.set(full.tri); occluders.set(eyeTri.tri, full.tri.length);
  const bodyVerts = Array.from({ length: nBody }, (_, i) => i);
  let ao = process.env.FAST ? new Float32Array(nAll).fill(1) : ambientOcclusion(V, nrm, occluders, bodyVerts, 0.8 * S, 32);
  const aoRaw = ao;
  ao = smoothField(ao, full.tri, 2, 0.5);

  // pintura: R lábios, G sobrancelha, B aréola, A oclusão
  const paint = new Float32Array(nAll * 4);
  const brow = { L: ['oculi02.L', 'oculi01.L'], R: ['oculi02.R', 'oculi01.R'] };
  const browPts = {};
  for (const s of ['L', 'R']) {
    const a = boneHead(rig, V, brow[s][0]), b = boneHead(rig, V, brow[s][1]), c = boneTail(rig, V, brow[s][1]);
    browPts[s] = [a, b, c];
  }
  const nipple = { L: boneTail(rig, V, 'breast.L'), R: boneTail(rig, V, 'breast.R') };
  for (let v = 0; v < nBody; v++) {
    const p = P(v);
    paint[v * 4] = sstep(0.5, 0.9, wLips[v]);
    if (wOf(v, HEAD) > 0.5) {
      const s = p[0] >= 0 ? 'L' : 'R';
      const d = Math.min(distSeg(p, browPts[s][0], browPts[s][1]), distSeg(p, browPts[s][1], browPts[s][2]));
      paint[v * 4 + 1] = d;
    } else paint[v * 4 + 1] = 9;
    const dn = Math.min(len(sub(p, nipple.L)), len(sub(p, nipple.R)));
    paint[v * 4 + 2] = 1 - sstep(0.10 * S, (key === 'f' ? 0.22 : 0.17) * S, dn);
    paint[v * 4 + 3] = ao[v];
  }

  // regiões e proteção para a simplificação
  const region = new Uint8Array(nAll), scale = new Float32Array(nAll).fill(1);
  for (let v = 0; v < nBody; v++) {
    region[v] = wOf(v, HEAD) > 0.5 ? 3 : wOf(v, HAND) > 0.5 ? 2 : wOf(v, FOOT) > 0.5 ? 1 : 0;
    let sc = 1 + 5 * Math.min(1, wFace[v]) + 4 * Math.min(1, wLids[v]);
    if (aoRaw[v] < 0.1) sc = 0.02;            // interior (boca, narina, fundo da órbita)
    else if (aoRaw[v] < 0.25) sc *= 0.3;
    scale[v] = sc;
  }
  const bud = cfg.budget;
  const dec = decimate({ pos: V, tri: full.tri, triUV: full.triUV, W, nb, region, regionTarget: [bud.body, bud.feet, bud.hands, bud.head], scale, skinLen: 0.15 });
  log(`  simplificação: ${full.tri.length / 3} → ${dec.tri.length / 3} triângulos (corpo/pés/mãos/cabeça = ${dec.regionCount.join('/')})`);

  // ---- montagem de malhas ----
  const M = (p) => [p[0] * 0.1, (p[1] - groundY) * 0.1, p[2] * 0.1]; // → metros, chão em y=0
  const denseAt = (a, b, t) => { const w = new Float32Array(nb); for (let k = 0; k < nb; k++) w[k] = W[a * nb + k] * (1 - t) + (b < 0 ? 0 : W[b * nb + k] * t); return w; };
  function emit(verts, tri, opt = {}) {
    // verts: [{a, ua, b, ub, t}] ; opt.offset(p, n, v) → deslocamento ao longo da normal ; opt.paint(p, v) → [r,g,b,a]
    const m = { pos: [], nrm: [], uv: [], skinIndex: [], skinWeight: [], paint: [], index: tri };
    const ji = [0, 0, 0, 0], jw = [0, 0, 0, 0];
    for (const v of verts) {
      const t = v.b < 0 ? 0 : v.t, a = v.a, b = v.b < 0 ? v.a : v.b;
      let p = [0, 1, 2].map((k) => V[a * 3 + k] * (1 - t) + V[b * 3 + k] * t);
      const n = norm([0, 1, 2].map((k) => nrm[a * 3 + k] * (1 - t) + nrm[b * 3 + k] * t));
      const pa = [0, 1, 2, 3].map((k) => paint[a * 4 + k] * (1 - t) + paint[b * 4 + k] * t);
      const info = { a, b, t, n, paint: pa, f: v.f };
      const off = opt.offset ? opt.offset(p, n, info) : 0;
      p = [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off];
      if (opt.move) p = opt.move(p, n, info);
      const pm = M(p);
      m.pos.push(pm[0], pm[1], pm[2]); m.nrm.push(n[0], n[1], n[2]);
      const ub = v.b < 0 ? v.ua : v.ub;
      m.uv.push(VT[v.ua * 2] * (1 - t) + VT[ub * 2] * t, VT[v.ua * 2 + 1] * (1 - t) + VT[ub * 2 + 1] * t);
      const wd = denseAt(a, v.b, t);
      top4(wd, 0, nb, ji, jw, 0);
      m.skinIndex.push(...ji); m.skinWeight.push(...jw);
      m.paint.push(...(opt.paint ? opt.paint(p, info) : pa));
    }
    return m;
  }

  // corpo
  const always = new Float32Array(nAll).fill(1);
  const bodyClip = clipByField(dec.tri, dec.triUV, always);
  const body = emit(bodyClip.verts, bodyClip.tri, {
    paint: (p, i) => [i.paint[0], 1 - sstep(0.028 * S, 0.062 * S, i.paint[1]), i.paint[2], i.paint[3]],
  });

  // olhos: metade da frente das esferas auxiliares; uv = coordenadas no plano do olhar
  const eyes = { pos: [], nrm: [], uv: [], skinIndex: [], skinWeight: [], paint: [], index: [] };
  const eyeInfo = {};
  for (const s of ['L', 'R']) {
    const faces = base.faces.filter((f) => f.g === (s === 'L' ? 'helper-l-eye' : 'helper-r-eye'));
    const ids = [...new Set(faces.flatMap((f) => f.v))];
    const c = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) c[k] += V[i * 3 + k] / ids.length;
    let R = 0; for (const i of ids) R += len(sub(P(i), c)) / ids.length;
    const gaze = norm(sub(boneTail(rig, V, 'eye.' + s), boneHead(rig, V, 'eye.' + s)));
    const right = norm(cross([0, 1, 0], gaze)), up = cross(gaze, right);
    const local = new Map();
    const t = triangulate(faces, V);
    for (let f = 0; f < t.tri.length; f += 3) {
      const tv = [t.tri[f], t.tri[f + 1], t.tri[f + 2]];
      if (tv.every((i) => dot(sub(P(i), c), gaze) < -0.15 * R)) continue;
      for (const i of tv) {
        if (!local.has(i)) {
          local.set(i, eyes.pos.length / 3);
          const d = sub(P(i), c), n = norm(d), pm = M(P(i));
          eyes.pos.push(...pm); eyes.nrm.push(...n);
          eyes.uv.push(0.5 + dot(d, right) / (2 * R), 0.5 + dot(d, up) / (2 * R));
          eyes.skinIndex.push(skel.index.get('head'), 0, 0, 0); eyes.skinWeight.push(1, 0, 0, 0);
          eyes.paint.push(s === 'L' ? 1 : 0, 0, 0, 1);
        }
        eyes.index.push(local.get(i));
      }
    }
    eyeInfo[s] = { center: M(c), radius: R * 0.1 };
  }

  // ---- roupas por casca ----
  const hipC = B('hips'), neck = B('neck');
  const hipJ = { L: B('thigh.L'), R: B('thigh.R') }, knee = { L: B('shin.L'), R: B('shin.R') };
  const sh = { L: B('upperarm.L'), R: B('upperarm.R') }, el = { L: B('forearm.L'), R: B('forearm.R') };
  const nipY = (nipple.L[1] + nipple.R[1]) / 2;
  const sideOf = (p) => (p[0] >= 0 ? 'L' : 'R');
  const legT = (p) => axial(p, hipJ[sideOf(p)], knee[sideOf(p)]);
  const armT = (p) => axial(p, sh[sideOf(p)], el[sideOf(p)]);
  const collar = (p, drop, tiltDeg) => { const th = tiltDeg * Math.PI / 180; const c0 = [0, neck[1] - drop * S, neck[2]]; return -(dot(sub(p, c0), [0, Math.cos(th), Math.sin(th)])); };
  const sleeve = (p, cutT, R) => { const a = armT(p); return Math.max((cutT - a.t) * a.L, a.perp - R * S); };
  const legCut = (p, hemT) => { const a = legT(p); return (hemT - a.t) * a.L; };
  const waistY = (p, h) => hipC[1] + h * S - 0.05 * (p[2] - hipC[2]);
  const outer = (p, n) => clamp01(0.5 + 0.5 * n[0] * (p[0] >= 0 ? 1 : -1) * 1.5); // 0 = parte interna da coxa

  // tecido esticado sobre o peito: a casca não acompanha o relevo do mamilo
  const bust = (p) => 0.07 * S * (1 - sstep(0, 0.7 * S, Math.min(len(sub(p, nipple.L)), len(sub(p, nipple.R)))));
  // ...e a posição e a normal da casca são relaxadas em volta dos mamilos (laplaciano com peso)
  function relaxBust(m) {
    const n = m.pos.length / 3, c = [M(nipple.L), M(nipple.R)], r0 = 0.032 * S, r1 = 0.075 * S;
    const w = new Float32Array(n); let any = false;
    for (let i = 0; i < n; i++) {
      const q = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
      w[i] = 1 - sstep(r0, r1, Math.min(len(sub(q, c[0])), len(sub(q, c[1])))); if (w[i] > 0) any = true;
    }
    if (!any) return 0;
    const key = new Map(), rep = new Int32Array(n);            // costuras de UV duplicam vértices: solda por posição
    for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((j) => Math.round(m.pos[i * 3 + j] * 1e5)).join(','); if (!key.has(k)) key.set(k, i); rep[i] = key.get(k); }
    const adj = Array.from({ length: n }, () => new Set());
    for (let f = 0; f < m.index.length; f += 3) for (let k = 0; k < 3; k++) { const a = rep[m.index[f + k]], b = rep[m.index[f + (k + 1) % 3]]; if (a !== b) { adj[a].add(b); adj[b].add(a); } }
    let cur = Float64Array.from(m.pos), moved = 0;
    for (let it = 0; it < 6; it++) {
      const nx = Float64Array.from(cur);
      for (let i = 0; i < n; i++) {
        if (rep[i] !== i || w[i] <= 0 || !adj[i].size) continue;
        const k = 0.6 * w[i] / adj[i].size;
        for (let j = 0; j < 3; j++) { let a = 0; for (const o of adj[i]) a += cur[o * 3 + j]; nx[i * 3 + j] += (a - adj[i].size * cur[i * 3 + j]) * k; }
      }
      cur = nx;
    }
    const gn = new Float64Array(n * 3);
    for (let f = 0; f < m.index.length; f += 3) {
      const [a, b, d] = [rep[m.index[f]], rep[m.index[f + 1]], rep[m.index[f + 2]]];
      const A = [cur[a * 3], cur[a * 3 + 1], cur[a * 3 + 2]], B2 = [cur[b * 3], cur[b * 3 + 1], cur[b * 3 + 2]], D = [cur[d * 3], cur[d * 3 + 1], cur[d * 3 + 2]];
      const x = cross(sub(B2, A), sub(D, A));
      for (const v of [a, b, d]) for (let j = 0; j < 3; j++) gn[v * 3 + j] += x[j];
    }
    for (let i = 0; i < n; i++) {
      if (w[i] <= 0) continue;
      const r = rep[i], o = [m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]];
      let g = norm([gn[r * 3], gn[r * 3 + 1], gn[r * 3 + 2]]); if (dot(g, o) < 0) g = g.map((x) => -x);
      const q = norm([0, 1, 2].map((j) => o[j] * (1 - w[i]) + g[j] * w[i]));
      for (let j = 0; j < 3; j++) { m.pos[i * 3 + j] = cur[r * 3 + j]; m.nrm[i * 3 + j] = q[j]; }
      moved++;
    }
    return moved;
  }
  const GARMENTS = [
    { // bermuda de surfe: cós no quadril, barra solta acima do joelho
      name: 'boardshort',
      field: (p, v) => (wOf(v, ARM) > 0.3 ? -1 : Math.min(waistY(p, 0.85) - p[1], legCut(p, cfg.shortHem))),
      offset: (p, n, i) => { const a = legT(p); const t = sstep(0.0, cfg.shortHem, a.t); return (0.05 + (0.06 + 0.22 * outer(p, n)) * t) * S; },
      paint: (p, i) => [sstep(0.0, 0.35 * S, i.f), i.paint[3], sstep(0.05, cfg.shortHem, legT(p).t), 1],
    },
    { // lycra de competição: manga curta, gola rente, barra sobre o cós da bermuda
      name: 'lycra',
      field: (p, v) => (wOf(v, FOREARM) > 0.5 ? -1 : Math.min(p[1] - (hipC[1] + 0.3 * S), collar(p, 0.22, 12), sleeve(p, 0.6, 1.05))),
      offset: (p, n, i) => (0.05 + 0.07 * (1 - sstep(hipC[1] + 0.3 * S, hipC[1] + 1.6 * S, p[1]))) * S + bust(p),
      paint: (p, i) => [sstep(0.0, 0.3 * S, i.f), i.paint[3], 0.5, 1],
    },
    { // short john: neoprene sem manga, perna curta
      name: 'shortjohn',
      field: (p, v) => (wOf(v, FOREARM) > 0.3 ? -1 : Math.min(collar(p, 0.27, 14), sleeve(p, 0.05, 1.0), legCut(p, 0.46))),
      offset: (p) => 0.032 * S + bust(p),
      paint: (p, i) => [sstep(0.0, 0.25 * S, i.f), i.paint[3], 0, 1],
    },
    { // top (cropped esportivo)
      name: 'top',
      field: (p, v) => Math.min(p[1] - (nipY - 1.05 * S), collar(p, 0.75, 30), sleeve(p, -0.06, 1.0)),
      offset: (p) => 0.026 * S + bust(p),
      paint: (p, i) => [sstep(0.0, 0.2 * S, i.f), i.paint[3], 0, 1],
    },
    { // biquíni/sunga: cava alta
      name: 'bikini',
      field: (p, v) => {
        if (wOf(v, ARM) > 0.3) return -1;
        const s = sideOf(p), sg = s === 'L' ? 1 : -1;
        const cut = 0.5 * S - dot(sub(p, hipJ[s]), norm([0.74 * sg, -0.67, 0]));
        return Math.min(waistY(p, 0.45) - p[1], cut);
      },
      offset: () => 0.022 * S,
      paint: (p, i) => [sstep(0.0, 0.18 * S, i.f), i.paint[3], 0, 1],
    },
  ];
  const garments = {};
  const triMask = new Uint8Array(dec.tri.length / 3);
  GARMENTS.forEach((g, gi) => {
    const field = new Float32Array(nAll).fill(-1);
    for (let v = 0; v < nBody; v++) field[v] = g.field(P(v), v);
    const clip = clipByField(dec.tri, dec.triUV, field);
    for (const cv of clip.verts) cv.f = cv.b < 0 ? field[cv.a] : 0;
    garments[g.name] = emit(clip.verts, clip.tri, { offset: g.offset, paint: g.paint });
    if (g.name === 'lycra' || g.name === 'shortjohn' || g.name === 'top') relaxBust(garments[g.name]);
    // triângulos do corpo totalmente cobertos (com margem) somem quando a peça está vestida
    const margin = 0.14 * S;
    let hidden = 0;
    const relaxed = g.name === 'lycra' || g.name === 'shortjohn' || g.name === 'top';
    const nearNip = (v) => { const q = P(v); return Math.min(len(sub(q, nipple.L)), len(sub(q, nipple.R))) < 0.95 * S; };
    let poke = 0;
    for (let f = 0; f < dec.tri.length; f += 3) {
      const [a, b, c] = [dec.tri[f], dec.tri[f + 1], dec.tri[f + 2]];
      const deep = field[a] > margin && field[b] > margin && field[c] > margin;
      // sob a casca relaxada o relevo do corpo furaria o tecido: some tudo o que estiver coberto perto do mamilo
      const under = relaxed && field[a] > 0 && field[b] > 0 && field[c] > 0 && nearNip(a) && nearNip(b) && nearNip(c);
      if (deep || under) { triMask[f / 3] |= 1 << gi; hidden++; if (!deep) poke++; }
    }
    if (poke) log(`    (${poke} triângulos extras escondidos sob o busto)`);
    log(`  ${g.name}: ${clip.tri.length / 3} triângulos (esconde ${hidden} do corpo)`);
  });
  // a máscara segue a ordem dos triângulos de dec.tri = ordem de bodyClip (campo sempre > 0)
  body.triMask = triMask;

  // ---- cabelo: casca do couro cabeludo recortada pela linha do cabelo ----
  // A linha do cabelo é dada em altura relativa aos olhos (dm) por azimute em torno do centro do crânio
  // (0° = testa, 90° = orelha, 180° = nuca).
  const eyeC = [0, (boneHead(rig, V, 'eye.L')[1] + boneHead(rig, V, 'eye.R')[1]) / 2, boneHead(rig, V, 'eye.L')[2]];
  const skullC = [0, eyeC[1] + 0.25 * S, eyeC[2] - 0.78 * S];
  const headDir = (p) => { const d = norm([(p[0] - skullC[0]) / 0.8, (p[1] - skullC[1]) / 0.95, (p[2] - skullC[2]) / 1.0]); return { d, dy: (p[1] - eyeC[1]) / S, az: Math.atan2(Math.abs(d[0]), d[2]) * 180 / Math.PI }; };
  const curve = (keys, x) => { if (x <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) { const t = (x - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]); const s = t * t * (3 - 2 * t); return keys[i - 1][1] * (1 - s) + keys[i][1] * s; } return keys[keys.length - 1][1]; };
  const HAIRLINE = [[0, 0.7], [35, 0.66], [52, 0.52], [64, 0.1], [72, -0.2], [86, -0.2], [95, 0.24], [116, 0.18], [132, -0.42], [150, -0.66], [180, -0.7]];
  const HAIR = [
    { name: 'curto', top: 0.17, side: 0.07 },
    { name: 'raspado', top: 0.03, side: 0.025 },
    { name: 'medio', top: 0.24, side: 0.2, drop: 0.32, ears: true },
    { name: 'cacheado', top: 0.5, side: 0.4, drop: 0.2, ears: true, lump: 0.14, curl: 1 },
    { name: 'preso', top: 0.075, side: 0.06, drop: 0.05, bun: true },
    { name: 'rabo', top: 0.075, side: 0.06, drop: 0.05, tail: { len: 2.7, r0: 0.3, r1: 0.1, bumps: 0 } },
    { name: 'tranca', top: 0.075, side: 0.06, drop: 0.05, tail: { len: 4.3, r0: 0.24, r1: 0.11, bumps: 1 } },
  ];
  const hair = {};
  const headIdx = skel.index.get('head'), neckIdx = skel.index.get('neck1'), chestIdx = skel.index.get('chest1');
  const vnoise = (x, y, z) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); const fx = x - xi, fy = y - yi, fz = z - zi; const s = (t) => t * t * (3 - 2 * t); const L = (a, b2, t) => a + (b2 - a) * t; const h = (i, j, k) => hash3(xi + i, yi + j, zi + k); return L(L(L(h(0, 0, 0), h(1, 0, 0), s(fx)), L(h(0, 1, 0), h(1, 1, 0), s(fx)), s(fy)), L(L(h(0, 0, 1), h(1, 0, 1), s(fx)), L(h(0, 1, 1), h(1, 1, 1), s(fx)), s(fy)), s(fz)); };
  for (const h of HAIR) {
    const field = new Float32Array(nAll).fill(-1);
    for (let v = 0; v < nBody; v++) {
      if (wOf(v, HEAD) < 0.5) continue;
      const p = P(v); const hd = headDir(p);
      let line = curve(HAIRLINE, hd.az);
      if (h.drop) line -= h.drop * sstep(60, 110, hd.az);
      if (h.ears) line = Math.min(line, curve([[60, 9], [72, -0.2], [125, -0.45], [180, -0.9]], hd.az));
      let f = (hd.dy - line) * S;
      // a orelha (saliente) não tem cabelo
      if (!h.ears && hd.az > 84 && hd.az < 134 && hd.dy < 0.34 && hd.dy > -0.8 && Math.abs(p[0]) > 0.83 * S) f = Math.min(f, (0.83 * S - Math.abs(p[0])) * 3);
      field[v] = f;
    }
    const clip = clipByField(dec.tri, dec.triUV, field);
    for (const cv of clip.verts) cv.f = cv.b < 0 ? field[cv.a] : 0;
    const curl = h.curl ? 1 : 0;
    const m = emit(clip.verts, clip.tri, {
      offset: (p, n, i) => {
        const hd = headDir(p);
        const up = clamp01(hd.d[1] * 1.2 + 0.25);
        const edge = sstep(0, (h.curl ? 0.5 : 0.35) * S, i.f);
        const tuft = 0.75 + 0.5 * hash3(Math.round(p[0] * 9), Math.round(p[1] * 9), Math.round(p[2] * 9));
        const lump = h.lump ? h.lump * (vnoise(p[0] * 4.2, p[1] * 4.2, p[2] * 4.2) - 0.35) * edge : 0;
        return (0.012 + (h.side + (h.top - h.side) * up) * edge * (h.curl ? 1 : tuft) + lump) * S;
      },
      // R: distância à borda (erosão em fios), G: oclusão, B: altura, A: cacheado
      paint: (p, i) => [sstep(0, 0.3 * S, i.f), 0.55 + 0.45 * sstep(0, 0.5 * S, i.f), clamp01(headDir(p).d[1] * 0.5 + 0.5), curl],
    });
    const root = [0, skullC[1] + 0.52 * S, skullC[2] - 0.92 * S];
    if (h.bun) {
      // coque: elipsoide atrás e no alto, preso ao osso da cabeça
      const c = [0, root[1] + 0.05 * S, root[2] - 0.2 * S], r = [0.4 * S, 0.38 * S, 0.34 * S];
      const baseI = m.pos.length / 3, NU = 12, NV = 8;
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const th = (j / NV) * Math.PI, ph = (i / NU) * Math.PI * 2;
        const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const p = M([c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]]);
        m.pos.push(...p); m.nrm.push(...n); m.uv.push(i / NU, j / NV);
        m.skinIndex.push(headIdx, 0, 0, 0); m.skinWeight.push(1, 0, 0, 0);
        m.paint.push(1, 0.75 + 0.25 * n[1], 0.5 + 0.5 * n[1], 0);
      }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = baseI + j * (NU + 1) + i, b2 = a + NU + 1; m.index.push(a, b2, a + 1, a + 1, b2, b2 + 1); }
    }
    if (h.tail) {
      // rabo de cavalo / trança: tubo afilado que sai de trás da cabeça e desce pelas costas.
      // A ponta acompanha o pescoço e o alto das costas para não atravessar o corpo quando a cabeça gira.
      const T = h.tail, L = T.len * S, NS = T.bumps ? 14 : 9, NR = 8, baseI = m.pos.length / 3;
      const P0 = root, P1 = [0, root[1] + 0.1 * S, root[2] - 0.55 * S], P2 = [0, root[1] - L * 0.86, root[2] - (T.bumps ? 0.42 : 0.7) * S];
      const bez = (t) => [0, 1, 2].map((k) => (1 - t) * (1 - t) * P0[k] + 2 * t * (1 - t) * P1[k] + t * t * P2[k]);
      for (let j = 0; j <= NS; j++) {
        const t = j / NS, c = bez(t), c2 = bez(Math.min(1, t + 0.02)), c1 = bez(Math.max(0, t - 0.02));
        const tan = norm(sub(c2, c1)), bx = [1, 0, 0], by = norm(cross(tan, bx));
        let r = (T.r0 + (T.r1 - T.r0) * Math.pow(t, 0.8)) * S * (t > 0.92 ? 1 - (t - 0.92) / 0.08 * 0.75 : 1);
        if (T.bumps) r *= 1 + 0.16 * Math.sin(t * NS * Math.PI);
        const wTip = sstep(0.15, 1, t);
        for (let i = 0; i <= NR; i++) {
          const ph = (i / NR) * Math.PI * 2, n = [0, 1, 2].map((k) => bx[k] * Math.cos(ph) + by[k] * Math.sin(ph));
          m.pos.push(...M([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r])); m.nrm.push(...n); m.uv.push(i / NR, t);
          if (T.bumps) { m.skinIndex.push(headIdx, neckIdx, chestIdx, 0); m.skinWeight.push(1 - wTip, wTip * 0.3, wTip * 0.7, 0); }
          else { m.skinIndex.push(headIdx, neckIdx, 0, 0); m.skinWeight.push(1 - wTip * 0.45, wTip * 0.45, 0, 0); }
          m.paint.push(1, 0.7 + 0.3 * (T.bumps ? Math.abs(Math.sin(t * NS * Math.PI)) : 1), 0.4 + 0.3 * n[1], 0);
        }
      }
      for (let j = 0; j < NS; j++) for (let i = 0; i < NR; i++) { const a = baseI + j * (NR + 1) + i, b2 = a + NR + 1; m.index.push(a, a + 1, b2, a + 1, b2 + 1, b2); }
    }
    hair[h.name] = m;
    log(`  cabelo ${h.name}: ${m.index.length / 3} triângulos`);
  }

  // ---- pontos de referência e esqueleto em metros ----
  const bones = skel.bones.map((b) => ({ name: b.name, parent: b.parent, pos: M(b.pos).map((x) => +x.toFixed(5)) }));
  const feet = {};
  for (const s of ['L', 'R']) {
    let heel = 1e9, toe = -1e9, sx = 0, cnt = 0;
    for (let v = 0; v < nBody; v++) if (wOf(v, ['foot.' + s, 'toes.' + s]) > 0.6) { heel = Math.min(heel, V[v * 3 + 2]); toe = Math.max(toe, V[v * 3 + 2]); sx += V[v * 3]; cnt++; }
    feet[s] = { heelZ: +(heel * 0.1).toFixed(4), toeZ: +(toe * 0.1).toFixed(4), x: +(sx / cnt * 0.1).toFixed(4) };
  }
  // mãos: direção dos dedos, eixo dos nós (indicador → mínimo) e normal da palma, para a pose e os grabs
  const hands = {};
  for (const s of ['L', 'R']) {
    const k2 = boneHead(rig, V, `finger2-1.${s}`), k5 = boneHead(rig, V, `finger5-1.${s}`), tip = boneTail(rig, V, `finger3-3.${s}`), k3 = boneHead(rig, V, `finger3-1.${s}`);
    const wr = boneHead(rig, V, `wrist.${s}`), th0 = boneHead(rig, V, `finger1-1.${s}`), th1 = boneTail(rig, V, `finger1-3.${s}`);
    const knuckle = norm(sub(k5, k2)), fingers = norm(sub(tip, k3));
    let palm = norm(cross(knuckle, fingers)); if (s === 'R') palm = palm.map((x) => -x);
    const pc = [0, 1, 2].map((k) => (wr[k] + (k2[k] + k5[k]) / 2) / 2 + palm[k] * 0.12 * S);
    const r5 = (a) => a.map((x) => +x.toFixed(5));
    hands[s] = { knuckle: r5(knuckle), fingers: r5(fingers), palm: r5(palm), palmCenter: r5(M(pc)), tip: r5(M(tip)), thumb: r5(norm(sub(th1, th0))) };
  }
  const landmarks = {
    hands,
    eyeL: eyeInfo.L.center, eyeR: eyeInfo.R.center, eyeRadius: eyeInfo.L.radius,
    nippleL: M(nipple.L), nippleR: M(nipple.R), skull: M(skullC), top: (topY - groundY) * 0.1, feet,
  };

  // ---- empacota ----
  const pk = new Packer();
  const all = [body, eyes, ...Object.values(garments), ...Object.values(hair)];
  const box = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
  for (const m of all) for (let i = 0; i < m.pos.length; i++) { const k = i % 3; box.min[k] = Math.min(box.min[k], m.pos[i]); box.max[k] = Math.max(box.max[k], m.pos[i]); }
  for (let k = 0; k < 3; k++) { box.min[k] -= 0.002; box.max[k] += 0.002; }
  const meshes = { body: packMesh(pk, body, box), eyes: packMesh(pk, eyes, box) };
  const gOut = {}, hOut = {};
  GARMENTS.forEach((g, gi) => { gOut[g.name] = { ...packMesh(pk, garments[g.name], box), bit: gi }; });
  for (const [n, m] of Object.entries(hair)) hOut[n] = packMesh(pk, m, box);
  const json = {
    format: 'mare-alta-surfer', version: 1, body: key, label: cfg.label,
    source: 'MakeHuman hm08 (CC0 1.0) — malha-base, targets, esqueleto e pesos',
    height: +((topY - groundY) * 0.1).toFixed(4), box, bones, landmarks,
    meshes, garments: gOut, hair: hOut,
  };
  const bin = pk.finish(json);
  const file = path.join(OUT, `surfer-${key}.bin`);
  fs.writeFileSync(file, bin);
  const tris = { body: body.index.length / 3, eyes: eyes.index.length / 3 };
  for (const [n, m] of Object.entries(garments)) tris[n] = m.index.length / 3;
  for (const [n, m] of Object.entries(hair)) tris['hair:' + n] = m.index.length / 3;
  log(`  → ${path.relative(process.cwd(), file)} ${(bin.length / 1024).toFixed(0)} KB, vértices do corpo ${body.pos.length / 3}`);
  return { key, file: `surfer-${key}.bin`, bytes: bin.length, height: json.height, tris, bodyVerts: body.pos.length / 3, targets: used };
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const t0 = Date.now();
  const base = loadBaseMesh(path.join(DATA, '3dobjs/base.obj'));
  const rig = loadRig(path.join(DATA, 'rigs/default.mhskel'), path.join(DATA, 'rigs/default_weights.mhw'));
  log(`malha-base: ${base.V.length / 3} vértices, ${base.faces.length} faces; esqueleto ${Object.keys(rig.bones).length} ossos (licença ${rig.license}/${rig.weightsLicense})`);
  const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
  const res = [];
  for (const [k, cfg] of Object.entries(BODIES)) if (!only || only === k) res.push(buildBody(k, cfg, base, rig));
  const manifest = {
    generatedBy: 'tools/character/build.mjs',
    license: 'Derivado de dados do MakeHuman liberados em CC0 1.0 Universal (ver tools/character/vendor/makehuman/LICENSE.md)',
    bodies: Object.fromEntries(res.map((r) => [r.key, { file: r.file, bytes: r.bytes, height: r.height, triangles: r.tris, bodyVertices: r.bodyVerts }])),
  };
  if (!only) {
    fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
    fs.writeFileSync(path.join(HERE, 'targets-usados.json'), JSON.stringify(Object.fromEntries(res.map((r) => [r.key, r.targets])), null, 2));
  }
  log(`\npronto em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
main();
