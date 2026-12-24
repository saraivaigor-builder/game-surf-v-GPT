// Corpo com skinning: ossos, malhas (pele, olhos, roupas por casca, cabelo) e troca de visual.
import * as THREE from 'three';
import { getBodyAsset } from './assets.js';
import { makeSkinMaterial, makeClothMaterial, makeHairMaterial, makeEyeMaterial } from './materials.js';

const HAIR_ALIAS = { 'trança': 'tranca', tranca: 'tranca', rabo: 'rabo', coque: 'preso', preso: 'preso', cacheado: 'cacheado', medio: 'medio', 'médio': 'medio', curto: 'curto', raspado: 'raspado', careca: 'nenhum', nenhum: 'nenhum' };

/**
 * Normaliza as opções de visual. Aceita o vocabulário do pedido (lycra, shorts, hair) e o de
 * data/surfers.js (top, bottom, hairStyle).
 * @param {object} o
 */
export function normalizeLook(o = {}) {
  const body = o.body === 'f' ? 'f' : 'm';
  const hairObj = o.hair && typeof o.hair === 'object' ? o.hair : null;
  const shortsObj = o.shorts && typeof o.shorts === 'object' ? o.shorts : null;
  const styleIn = o.hairStyle || (hairObj && hairObj.style) || (body === 'f' ? 'preso' : 'curto');
  const look = {
    body,
    skin: o.skin || (body === 'f' ? '#8a5a3c' : '#a8714a'),
    hairColor: (hairObj ? hairObj.color : o.hair) || '#1c1410',
    hairStyle: HAIR_ALIAS[styleIn] || 'curto',
    eyes: o.eyes || '#3d2616',
    lycra: o.lycra || null,
    top: body === 'f' ? (o.top || '#e8502e') : (o.top === undefined ? null : o.top),   // corpo feminino sempre tem a parte de cima
    bottom: (shortsObj ? shortsObj.color : o.shorts) || o.bottom || (body === 'f' ? '#12343b' : '#f2c230'),
    bottomAccent: (shortsObj && shortsObj.accent) || o.bottomAccent || null,
    bottomStyle: (shortsObj && shortsObj.style) || o.bottomStyle || 'boardshort',
    suit: o.suit || null,
    suitColor: o.suitColor || '#14181d',
    wet: o.wet == null ? 1 : o.wet,
  };
  return look;
}

/** Lista de peças vestidas: [{garment, color, accent, kind}] */
function outfit(look) {
  const list = [];
  if (look.suit === 'shortjohn') list.push({ garment: 'shortjohn', color: look.suitColor, kind: 'neoprene' });
  else {
    list.push({ garment: look.bottomStyle === 'bikini' ? 'bikini' : 'boardshort', color: look.bottom, accent: look.bottomAccent, kind: look.bottomStyle === 'bikini' ? 'top' : 'boardshort' });
    if (look.top && !look.lycra) list.push(look.body === 'f' ? { garment: 'top', color: look.top, kind: 'top' } : { garment: 'lycra', color: look.top, kind: 'lycra' });
    // por baixo da lycra a parte de cima feminina continua existindo (aparece pela gola e pelas cavas? não: fica escondida) → não desenha
  }
  if (look.lycra) list.push({ garment: 'lycra', color: look.lycra, kind: 'lycra' });
  return list;
}

export class SurferBody {
  /** @param {object} lookOpts */
  constructor(lookOpts) {
    this.group = new THREE.Group();
    this.group.name = 'surfista';
    this._lastOpts = { ...lookOpts };
    this.look = normalizeLook(lookOpts);
    this._build();
  }

  _build() {
    const asset = getBodyAsset(this.look.body);
    this.asset = asset;
    const J = asset.json;
    this.height = J.height;
    /** @type {THREE.Bone[]} */
    this.bones = J.bones.map((b) => { const bone = new THREE.Bone(); bone.name = b.name; return bone; });
    this.rest = J.bones.map((b) => new THREE.Vector3(b.pos[0], b.pos[1], b.pos[2]));
    this.parent = J.bones.map((b) => b.parent);
    this.index = Object.fromEntries(J.bones.map((b, i) => [b.name, i]));
    J.bones.forEach((b, i) => {
      if (b.parent < 0) this.bones[i].position.copy(this.rest[i]);
      else { this.bones[i].position.copy(this.rest[i]).sub(this.rest[b.parent]); this.bones[b.parent].add(this.bones[i]); }
    });
    this.rootBone = this.bones[0];
    this.rootBone.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);
    this.group.add(this.rootBone);
    this.meshes = {};
    this.materials = {};
    this._applyLook();
  }

  _skinned(geo, mat, name) {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.name = name;
    m.frustumCulled = false;
    m.castShadow = true; m.receiveShadow = false;
    m.bind(this.skeleton, new THREE.Matrix4());
    this.group.add(m);
    return m;
  }

  _clearMeshes() {
    for (const m of Object.values(this.meshes)) { this.group.remove(m); if (m.geometry.userData.owned) m.geometry.dispose(); }
    for (const m of Object.values(this.materials)) m.dispose();
    this.meshes = {}; this.materials = {};
  }

  _applyLook() {
    const { asset, look } = this;
    this._clearMeshes();
    const J = asset.json;
    const wear = outfit(look);
    // corpo: tira os triângulos escondidos pelas peças vestidas
    let mask = 0;
    for (const w of wear) mask |= 1 << J.garments[w.garment].bit;
    const src = asset.bodyIndex, tm = asset.bodyMask;
    const idx = new Uint16Array(src.length);
    let n = 0;
    for (let t = 0; t < tm.length; t++) if (!(tm[t] & mask)) { idx[n++] = src[t * 3]; idx[n++] = src[t * 3 + 1]; idx[n++] = src[t * 3 + 2]; }
    const bodyGeo = new THREE.BufferGeometry();
    for (const k of Object.keys(asset.geo.body.attributes)) bodyGeo.setAttribute(k, asset.geo.body.attributes[k]);
    bodyGeo.setIndex(new THREE.BufferAttribute(idx.subarray(0, n), 1));
    bodyGeo.boundingSphere = asset.geo.body.boundingSphere; bodyGeo.boundingBox = asset.geo.body.boundingBox;
    bodyGeo.userData.owned = true;
    this.materials.skin = makeSkinMaterial({ skin: look.skin, brow: look.hairColor, wet: look.wet });
    this.meshes.body = this._skinned(bodyGeo, this.materials.skin, 'corpo');
    this.materials.eyes = makeEyeMaterial({ iris: look.eyes });
    this.meshes.eyes = this._skinned(asset.geo.eyes, this.materials.eyes, 'olhos');
    this.meshes.eyes.castShadow = false;
    for (const w of wear) {
      const mat = makeClothMaterial({ color: w.color, accent: w.accent, kind: w.kind, wet: look.wet });
      this.materials['g:' + w.garment] = mat;
      this.meshes['g:' + w.garment] = this._skinned(asset.geo['g:' + w.garment], mat, w.garment);
    }
    let hs = look.hairStyle;
    if (hs !== 'nenhum') {
      if (!asset.geo['h:' + hs]) hs = { rabo: 'preso', tranca: 'preso', cacheado: 'medio' }[hs] || 'curto';
      const skull = J.landmarks.skull;
      this.materials.hair = makeHairMaterial({ color: look.hairColor, skull, wet: look.wet });
      this.meshes.hair = this._skinned(asset.geo['h:' + hs], this.materials.hair, 'cabelo');
    }
    this.triangles = Object.values(this.meshes).reduce((s, m) => s + m.geometry.index.count / 3, 0);
  }

  /**
   * Troca visual. Mudar `body` reconstrói o esqueleto (o chamador deve refazer o rig). O mesmo visual de antes não
   * refaz nada (malhas e materiais ficam: nenhum shader novo); se só o molhado mudou, só o uniforme muda.
   */
  setLook(opts) {
    const prev = this.look, look = normalizeLook({ ...this._lastOpts, ...opts });
    this._lastOpts = { ...this._lastOpts, ...opts };
    let igual = true, soMolhado = true;
    for (const k in look) if (look[k] !== prev[k]) { igual = false; if (k !== 'wet') soMolhado = false; }
    this.look = look;
    if (igual) return false;
    if (look.body !== prev.body) { this._clearMeshes(); this.group.remove(this.rootBone); this.skeleton.dispose(); this._build(); return true; }
    if (soMolhado) { this.setWet(look.wet); return false; }
    this._applyLook();
    return false;
  }

  setWet(w) { for (const m of Object.values(this.materials)) if (m.userData.uniforms) m.userData.uniforms.uWet.value = w; }

  dispose() {
    this._clearMeshes();
    this.skeleton.dispose();
  }
}
