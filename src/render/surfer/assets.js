// Carrega e decodifica os corpos gerados por tools/character/build.mjs (public/assets/character).
// Formato: 'MASF' + versão + JSON + blob. Tudo local: nenhuma requisição externa.
import * as THREE from 'three';

/** @type {Map<string, BodyAsset>} */
const cache = new Map();
let loading = null;

/**
 * @typedef {object} BodyAsset
 * @property {object} json  cabeçalho (ossos, pontos de referência, tabelas de malhas)
 * @property {Record<string, THREE.BufferGeometry>} geo  geometrias decodificadas ('body', 'eyes', 'g:lycra', 'h:curto'...)
 * @property {Uint16Array} bodyIndex  índice completo do corpo
 * @property {Uint8Array} bodyMask    máscara de peças que escondem cada triângulo do corpo
 */

function decodeMesh(buf, base, m, box) {
  const g = new THREE.BufferGeometry();
  const n = m.count;
  const q = new Int16Array(buf, base + m.pos, n * 3);
  const pos = new Float32Array(n * 3);
  const sx = (box.max[0] - box.min[0]) / 65534, sy = (box.max[1] - box.min[1]) / 65534, sz = (box.max[2] - box.min[2]) / 65534;
  for (let i = 0; i < n; i++) {
    pos[i * 3] = box.min[0] + (q[i * 3] + 32767) * sx;
    pos[i * 3 + 1] = box.min[1] + (q[i * 3 + 1] + 32767) * sy;
    pos[i * 3 + 2] = box.min[2] + (q[i * 3 + 2] + 32767) * sz;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const o = new Int16Array(buf, base + m.nrm, n * 2);
  const nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = o[i * 2] / 32767, y = o[i * 2 + 1] / 32767;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox >= 0 ? 1 : -1); y = (1 - Math.abs(ox)) * (y >= 0 ? 1 : -1); }
    const l = Math.hypot(x, y, z) || 1;
    nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  if (m.uv != null) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf.slice(base + m.uv, base + m.uv + n * 4)), 2, true));
  if (m.skinIndex != null) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(new Uint8Array(buf, base + m.skinIndex, n * 4)), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf.slice(base + m.skinWeight, base + m.skinWeight + n * 4)), 4, true));
  }
  if (m.paint != null) g.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array(buf.slice(base + m.paint, base + m.paint + n * 4)), 4, true));
  const index = new Uint16Array(buf.slice(base + m.index, base + m.index + m.indexCount * 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.5);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1.5, -0.5, -1.5), new THREE.Vector3(1.5, 2.5, 1.5));
  return g;
}

function decode(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x4653414d) throw new Error('arquivo de personagem inválido');
  const jl = dv.getUint32(8, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, jl)));
  const base = 12 + jl;
  const geo = {};
  geo.body = decodeMesh(buf, base, json.meshes.body, json.box);
  geo.eyes = decodeMesh(buf, base, json.meshes.eyes, json.box);
  for (const [k, m] of Object.entries(json.garments)) geo['g:' + k] = decodeMesh(buf, base, m, json.box);
  for (const [k, m] of Object.entries(json.hair)) geo['h:' + k] = decodeMesh(buf, base, m, json.box);
  const mb = json.meshes.body;
  const bodyIndex = geo.body.index.array;
  const bodyMask = new Uint8Array(buf.slice(base + mb.triMask, base + mb.triMask + mb.indexCount / 3));
  return { json, geo, bodyIndex, bodyMask };
}

/**
 * Carrega os corpos. Chame uma vez antes de createSurfer.
 * @param {{baseUrl?: string, bodies?: string[]}} [opts] baseUrl padrão: 'assets/character/' relativo ao documento.
 */
export function loadSurferAssets(opts = {}) {
  const bodies = opts.bodies || ['m', 'f'];
  if (bodies.every((b) => cache.has(b))) return Promise.resolve(cache);
  if (loading) return loading;
  const baseUrl = new URL(opts.baseUrl || 'assets/character/', document.baseURI).href;
  loading = Promise.all(bodies.map(async (b) => {
    if (cache.has(b)) return;
    const res = await fetch(baseUrl + `surfer-${b}.bin`);
    if (!res.ok) throw new Error(`não foi possível carregar o corpo '${b}' (${res.status})`);
    cache.set(b, decode(await res.arrayBuffer()));
  })).then(() => { loading = null; return cache; }, (e) => { loading = null; throw e; });
  return loading;
}

/** @param {'m'|'f'} key @returns {BodyAsset} */
export function getBodyAsset(key) {
  const a = cache.get(key);
  if (!a) throw new Error(`corpo '${key}' não carregado: chame await loadSurferAssets() antes de createSurfer()`);
  return a;
}
export const surferAssetsReady = () => cache.size > 0;
