// MARÉ ALTA — cenário: o litoral de cada uma das 14 praias (contrato em docs/CENARIO-CONTRATO.md).
//
// buildScenery(beach, env, opt) devolve um THREE.Group em coordenadas GEOGRÁFICAS (userData.geographic = true):
//   +x = à direita de quem está na areia olhando o mar; z > 0 = terra, z < 0 = mar; y = altura; pico em x = 0.
// O grupo tem no máximo DOIS filhos, em todos os níveis de qualidade:
//   [0] uma malha opaca com o litoral inteiro (terreno, areia, prédios, árvores, gente) — 1 draw call;
//   [1] pontos aditivos com as luzes artificiais — 1 draw call, invisível enquanto as luzes estão apagadas.
// Nenhuma textura própria: o material usa só o ruído compartilhado do ambiente (env.uniforms.uNoise).
// O que muda por nível é a densidade: malha do terreno (∝ k²) e quantidade de adereços (∝ kp), com teto de
// triângulos garantido pela própria Malha (adereços param de entrar quando o orçamento acaba).
//
// A composição de cada praia mora em ./scenery/praias.js; as formas em ./scenery/formas.js.
import * as THREE from 'three';
import { Malha } from './scenery/malha.js';
import { criaMateriais, LUZES_HORA } from './scenery/material.js';
import { PAL } from './scenery/formas.js';
import { semente, sorteio } from './scenery/ruido.js';
import { PRAIAS, generico } from './scenery/praias.js';
import { surfCorridor } from '../data/beaches.js';

/**
 * Litoral genérico (praia sem composição própria). Mantido como descrição legível do que `generico()` monta;
 * a lista não é mais interpretada elemento a elemento.
 */
export const CENARIO_GENERICO = [
  { tipo: 'praia', x0: -1500, x1: 1800, areia: 46, restinga: 70 },
  { tipo: 'serra', x0: -1700, x1: 2000, z: 150, fundo: 520, altura: 210, seed: 3 },
  { tipo: 'morro', x: -760, z: -120, raio: 300, altura: 150, seed: 11 },
  { tipo: 'ilha', x: 1250, z: -2500, raio: 430, altura: 135, seed: 8 },
  { tipo: 'ilha', x: -900, z: -3200, raio: 520, altura: 190, seed: 2 },
];

/** Orçamento por nível (seção 5 do contrato) e densidade correspondente. */
export const ORCAMENTO = {
  baixo: { tris: 9000, k: 0.72, kp: 0.42 },
  medio: { tris: 18000, k: 1.1, kp: 0.95 },
  alto: { tris: 30000, k: 1.5, kp: 1.6 },
};

const AREIA_PADRAO = [0.62, 0.52, 0.36];
const _c = new THREE.Color();

/**
 * @param {object|null} beach entrada de src/data/beaches.js (ou null: litoral genérico)
 * @param {import('./env.js').Environment} env
 * @param {{res?: number, sand?: number[], nivel?: 'baixo'|'medio'|'alto', hour?: string}} [opt]
 */
export function buildScenery(beach, env, opt = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const nivel = ORCAMENTO[opt.nivel] ? opt.nivel : (opt.res && opt.res < 36 ? 'baixo' : opt.res && opt.res < 48 ? 'medio' : 'alto');
  const orc = ORCAMENTO[nivel];
  const id = beach && beach.id ? beach.id : 'generico';
  const sc = (beach && beach.scenery) || {};
  const seed = semente(id);
  const compoe = PRAIAS[id] || generico;
  const regiao = beach && beach.region;

  // Corredor de surfe (contrato, seção 4.2): nada acima da água em |x| ≤ hw, zF ≤ z ≤ zN. As formas se desviam dele.
  const sc0 = beach && beach.id && beach.heights ? surfCorridor(beach) : { halfWidth: 300, zNear: -15, zFar: -260 };
  // Folgas próprias: 12 m de lado e 100 m mar afora — a view começa a onda em shore0 = 85 + c·(duração + 4), que medi
  // chegar a 337 m (Itaúna, grande/maral/cheia), além dos 260 m do contrato. O cenário fica livre até z = zFar − 100.
  const cor = { hw: sc0.halfWidth, zN: sc0.zNear, zF: sc0.zFar, folgaX: 12, folgaZ: 100 };

  let M, info, empurrados, pal, k = orc.k, kp = orc.kp;
  // A composição é determinística; se estourar o teto (não deve), refaz mais leve em vez de cortar o que entrou por último.
  for (let tent = 0; tent < 3; tent++) {
    M = new Malha(orc.tris);
    const K = {
      M, R: sorteio(seed), seed, k, kp, nivel, beach, id,
      areia: opt.sand || AREIA_PADRAO, crowd: sc.crowd ?? 0.3,
      pal: regiao === 'noronha' ? PAL.noronha : regiao === 'rj' ? PAL.gnaisse : PAL.atlantica,
      marcos: [], cor, empurrados: [],
      marco(mid, name, x, y, z) { this.marcos.push({ id: mid, name, x, y, z }); },
    };
    empurrados = K.empurrados; pal = K.pal;
    info = compoe(K) || {};
    // o marco principal da praia vai na frente: a view abre o plano de abertura em userData.landmarks[0]
    const ip = info.marco ? K.marcos.findIndex((m) => m.id === info.marco) : -1;
    if (ip > 0) K.marcos.unshift(K.marcos.splice(ip, 1)[0]);
    info.marcos = K.marcos;
    if (M.recusados === 0 && M.tris <= orc.tris) break;
    k *= 0.9; kp *= 0.72;
  }

  const { solido, luzes, uniforms } = criaMateriais(env);
  const group = new THREE.Group();
  group.name = 'cenario:' + id;
  const geo = M.geometria();
  const mesh = new THREE.Mesh(geo, solido);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = true;
  group.add(mesh);
  const geoL = M.geometriaLuzes();
  let pts = null;
  if (geoL) {
    pts = new THREE.Points(geoL, luzes);
    pts.frustumCulled = false; pts.renderOrder = 3;
    group.add(pts);
  }

  uniforms.uNevoa.value = info.nevoa ?? 0.9;
  uniforms.uMata1.value.setRGB(pal.mata[0], pal.mata[1], pal.mata[2]);
  uniforms.uMata2.value.setRGB(pal.mata2[0], pal.mata2[1], pal.mata2[2]);
  if (sc.water && sc.water.shallow) { _c.set(sc.water.shallow); uniforms.uAgua.value.setRGB(_c.r, _c.g, _c.b); }
  const foco = info.foco || null;                       // { x, y, z, alcance, cor: [r,g,b], horas?: {...} }

  let horaAtual = null;
  const aplicaHora = (hora) => {
    if (hora === horaAtual) return;
    horaAtual = hora;
    const L = LUZES_HORA[hora] ?? 0;
    uniforms.uLuzes.value = L;
    uniforms.uNoite.value = hora === 'noite' ? 1 : 0;
    if (pts) pts.visible = L > 0.02;
    if (foco) {
      const f = hora === 'noite' ? 1 : hora === 'por-do-sol' ? 0.22 : 0;
      uniforms.uFoco.value.set(foco.x, foco.y, foco.z, f > 0 ? foco.alcance : 0);
      uniforms.uFocoCor.value.setRGB(foco.cor[0] * f, foco.cor[1] * f, foco.cor[2] * f);
    }
  };
  aplicaHora(opt.hour || env.hora || 'manha');

  const ud = group.userData;
  ud.geographic = true;
  ud.landmarks = info.marcos;
  if (info.lineup) ud.lineup = info.lineup;
  if (info.sol) ud.sun = info.sol;                         // { [hora]: { az, el } }, convenção de env.js (az 0 = sobre o mar)
  ud.corridor = { halfWidth: cor.hw, zNear: cor.zN, zFar: cor.zF };
  ud.update = (dt, ctx) => { if (ctx && ctx.hour) aplicaHora(ctx.hour); };
  ud.dispose = () => { geo.dispose(); if (geoL) geoL.dispose(); solido.dispose(); luzes.dispose(); };
  ud.stats = {
    praia: id, nivel, triangulos: M.tris, vertices: M.nv, luzes: M.luzes.length / 8, drawCalls: pts ? 2 : 1, texturasProprias: 0,
    recusados: M.recusados, empurrados, montagemMs: +((typeof performance !== 'undefined' ? performance.now() : 0) - t0).toFixed(1),
  };
  ud.elements = CENARIO_GENERICO;                         // compatibilidade com quem lia a lista antiga
  return group;
}
