// Esqueleto de jogo (39 ossos) derivado do esqueleto padrão do MakeHuman (163 ossos).
// Cada osso de jogo nasce na cabeça de um osso MH e absorve os pesos de um conjunto de ossos MH.
import { boneHead, boneTail } from './mh.mjs';

const side = (list) => {
  const out = [];
  for (const S of ['L', 'R']) for (const b of list) out.push({ ...b, name: b.name + '.' + S, parent: /^(chest1|hips)$/.test(b.parent) ? b.parent : b.parent + '.' + S, at: b.at.map((a) => a.replace('#', S)), absorb: b.absorb.map((a) => a.replace('#', S)) });
  return out;
};
const fingers = (n) => [2, 3, 4, 5].map((f) => `finger${f}-${n}.#`);

/** Definição: nome, pai, junta de origem ("osso" = cabeça; "osso:tail"; vários = média), ossos MH absorvidos (regex ok). */
export const GAME_BONES = [
  { name: 'root', parent: null, at: ['@ground'], absorb: [] },
  { name: 'hips', parent: 'root', at: ['spine05'], absorb: ['root', 'pelvis\\.[LR]', 'spine05'] },
  { name: 'spine', parent: 'hips', at: ['spine04'], absorb: ['spine04'] },
  { name: 'spine1', parent: 'spine', at: ['spine03'], absorb: ['spine03'] },
  { name: 'chest', parent: 'spine1', at: ['spine02'], absorb: ['spine02', 'breast\\.[LR]'] },
  { name: 'chest1', parent: 'chest', at: ['spine01'], absorb: ['spine01'] },
  { name: 'neck', parent: 'chest1', at: ['neck01'], absorb: ['neck01'] },
  { name: 'neck1', parent: 'neck', at: ['neck02'], absorb: ['neck02', 'neck03'] },
  { name: 'head', parent: 'neck1', at: ['head'], absorb: ['head', 'jaw', 'eye\\.[LR]', 'levator.*', 'oculi.*', 'orbicularis.*', 'oris.*', 'risorius.*', 'special.*', 'temporalis.*', 'tongue.*'] },
  ...side([
    { name: 'clavicle', parent: 'chest1', at: ['clavicle.#'], absorb: ['clavicle.#', 'shoulder01.#'] },
    { name: 'upperarm', parent: 'clavicle', at: ['upperarm01.#'], absorb: ['upperarm01.#'] },
    { name: 'upperarm2', parent: 'upperarm', at: ['upperarm02.#'], absorb: ['upperarm02.#'] },
    { name: 'forearm', parent: 'upperarm2', at: ['lowerarm01.#'], absorb: ['lowerarm01.#'] },
    { name: 'forearm2', parent: 'forearm', at: ['lowerarm02.#'], absorb: ['lowerarm02.#'] },
    { name: 'hand', parent: 'forearm2', at: ['wrist.#'], absorb: ['wrist.#', 'metacarpal[1-4].#'] },
    { name: 'thumb1', parent: 'hand', at: ['finger1-1.#'], absorb: ['finger1-1.#'] },
    { name: 'thumb2', parent: 'thumb1', at: ['finger1-2.#'], absorb: ['finger1-2.#', 'finger1-3.#'] },
    { name: 'fingers1', parent: 'hand', at: fingers(1), absorb: fingers(1) },
    { name: 'fingers2', parent: 'fingers1', at: fingers(2), absorb: [...fingers(2), ...fingers(3)] },
    { name: 'thigh', parent: 'hips', at: ['upperleg01.#'], absorb: ['upperleg01.#'] },
    { name: 'thigh2', parent: 'thigh', at: ['upperleg02.#'], absorb: ['upperleg02.#'] },
    { name: 'shin', parent: 'thigh2', at: ['lowerleg01.#'], absorb: ['lowerleg01.#', 'lowerleg02.#'] },
    { name: 'foot', parent: 'shin', at: ['foot.#'], absorb: ['foot.#'] },
    { name: 'toes', parent: 'foot', at: [1, 2, 3, 4, 5].map((t) => `toe${t}-1.#`), absorb: ['toe[1-5]-[1-3].#'] },
  ]),
];

/** Monta o esqueleto de jogo: posições das juntas (unidades da malha) e mapa osso MH → índice de jogo. */
export function buildSkeleton(rig, V, groundY) {
  const index = new Map(GAME_BONES.map((b, i) => [b.name, i]));
  const bones = GAME_BONES.map((b) => {
    let p = [0, 0, 0];
    if (b.at[0] === '@ground') {
      const h = boneHead(rig, V, 'spine05');
      p = [0, groundY, h[2]];
    } else {
      for (const a of b.at) {
        const [bn, which] = a.split(':');
        const q = which === 'tail' ? boneTail(rig, V, bn) : boneHead(rig, V, bn);
        p[0] += q[0] / b.at.length; p[1] += q[1] / b.at.length; p[2] += q[2] / b.at.length;
      }
    }
    return { name: b.name, parent: b.parent == null ? -1 : index.get(b.parent), pos: p };
  });
  // coluna e cabeça exatamente no plano sagital
  for (const b of bones) if (!/\.[LR]$/.test(b.name)) b.pos[0] = 0;
  const map = new Map();
  const mh = Object.keys(rig.bones);
  for (const [gi, b] of GAME_BONES.entries()) {
    for (const pat of b.absorb) {
      const re = new RegExp('^' + pat.replace(/\.(?=[LR#]$)/, '\\.') + '$');
      for (const n of mh) if (re.test(n)) { if (!map.has(n)) map.set(n, gi); }
    }
  }
  const missing = mh.filter((n) => !map.has(n));
  if (missing.length) throw new Error('ossos MH sem destino: ' + missing.join(' '));
  return { bones, map, index };
}

/** Pesos densos por vértice no esqueleto de jogo: Float32Array(nVerts × nBones), normalizados. */
export function mapWeights(rig, skel, nVerts) {
  const nb = skel.bones.length;
  const W = new Float32Array(nVerts * nb);
  for (const [bn, list] of Object.entries(rig.weights)) {
    const gi = skel.map.get(bn);
    if (gi == null) throw new Error('peso para osso desconhecido: ' + bn);
    for (const [vi, w] of list) W[vi * nb + gi] += w;
  }
  for (let v = 0; v < nVerts; v++) {
    let s = 0;
    for (let b = 0; b < nb; b++) s += W[v * nb + b];
    if (s > 0) for (let b = 0; b < nb; b++) W[v * nb + b] /= s;
    else W[v * nb + skel.index.get('hips')] = 1;
  }
  return W;
}

/** Reduz um vetor denso de pesos às 4 maiores influências (índices + pesos normalizados). */
export function top4(W, v, nb, outIdx, outW, o) {
  const best = [-1, -1, -1, -1], bw = [0, 0, 0, 0];
  for (let b = 0; b < nb; b++) {
    const w = W[v * nb + b];
    if (w <= bw[3]) continue;
    let k = 3;
    while (k > 0 && w > bw[k - 1]) { bw[k] = bw[k - 1]; best[k] = best[k - 1]; k--; }
    bw[k] = w; best[k] = b;
  }
  let s = bw[0] + bw[1] + bw[2] + bw[3];
  if (s <= 0) { best[0] = 0; bw[0] = 1; s = 1; }
  for (let k = 0; k < 4; k++) { outIdx[o + k] = best[k] < 0 ? 0 : best[k]; outW[o + k] = bw[k] / s; }
}
