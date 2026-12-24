// Leitura dos dados CC0 do MakeHuman (malha-base hm08, targets, esqueleto e pesos).
// Tudo aqui é parser próprio: os arquivos de terceiros são só dados, nada é executado.
import fs from 'node:fs';
import path from 'node:path';

/** Lê base.obj. Devolve posições (decímetros, como no original), UVs e faces por grupo. */
export function loadBaseMesh(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const V = [], VT = [], faces = [];
  let g = '';
  for (const l of lines) {
    const c = l.charCodeAt(0);
    if (c === 118 /* v */) {
      const p = l.split(/\s+/);
      if (p[0] === 'v') V.push(+p[1], +p[2], +p[3]);
      else if (p[0] === 'vt') VT.push(+p[1], +p[2]);
    } else if (c === 103 /* g */) g = l.slice(2).trim();
    else if (c === 102 /* f */) {
      const p = l.trim().split(/\s+/);
      const v = [], t = [];
      for (let i = 1; i < p.length; i++) { const s = p[i].split('/'); v.push(+s[0] - 1); t.push(s[1] ? +s[1] - 1 : -1); }
      faces.push({ g, v, t });
    }
  }
  return { V: Float64Array.from(V), VT: Float64Array.from(VT), faces };
}

/** Lê um .target (deslocamentos esparsos por vértice). */
export function loadTarget(file) {
  const out = [];
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l || l[0] === '#') continue;
    const p = l.trim().split(/\s+/);
    if (p.length < 4) continue;
    out.push(+p[0], +p[1], +p[2], +p[3]);
  }
  return Float64Array.from(out);
}

const tri = (v) => ({ min: Math.max(0, 1 - v * 2), max: Math.max(0, v * 2 - 1), get average() { return 1 - this.min - this.max; } });

/**
 * Reproduz os "macro modifiers" do MakeHuman: devolve a lista de targets e pesos para um
 * conjunto de parâmetros 0..1 (gender, muscle, weight, height, proportions, cup, firmness) e mistura étnica.
 * Só a faixa etária "young" (25 anos) é usada aqui.
 */
export function macroTargets(p) {
  const gender = { male: p.gender, female: 1 - p.gender };
  const mu = tri(p.muscle), we = tri(p.weight), he = tri(p.height), cup = tri(p.cup ?? 0.5), firm = tri(p.firmness ?? 0.5);
  const prop = { ideal: Math.max(0, p.proportions * 2 - 1), uncommon: Math.max(0, 1 - p.proportions * 2) };
  const eth = p.ethnic || { african: 1 / 3, asian: 1 / 3, caucasian: 1 / 3 };
  const lv = (o, suffix) => [['min' + suffix, o.min], ['average' + suffix, o.average], ['max' + suffix, o.max]].filter((x) => x[1] > 1e-6);
  const list = [];
  for (const [gn, gv] of Object.entries(gender)) {
    if (gv < 1e-6) continue;
    for (const [en, ev] of Object.entries(eth)) if (ev > 1e-6) list.push([`macrodetails/${en}-${gn}-young.target`, gv * ev]);
    for (const [mn, mv] of lv(mu, 'muscle')) for (const [wn, wv] of lv(we, 'weight')) {
      list.push([`macrodetails/universal-${gn}-young-${mn}-${wn}.target`, gv * mv * wv]);
      if (he.min > 1e-6) list.push([`macrodetails/height/${gn}-young-${mn}-${wn}-minheight.target`, gv * mv * wv * he.min]);
      if (he.max > 1e-6) list.push([`macrodetails/height/${gn}-young-${mn}-${wn}-maxheight.target`, gv * mv * wv * he.max]);
      if (prop.ideal > 1e-6) list.push([`macrodetails/proportions/${gn}-young-${mn}-${wn}-idealproportions.target`, gv * mv * wv * prop.ideal]);
      if (prop.uncommon > 1e-6) list.push([`macrodetails/proportions/${gn}-young-${mn}-${wn}-uncommonproportions.target`, gv * mv * wv * prop.uncommon]);
      if (gn === 'female') {
        for (const [cn, cv] of lv(cup, 'cup')) for (const [fn, fv] of lv(firm, 'firmness')) {
          if (cn === 'averagecup' && fn === 'averagefirmness') continue;
          list.push([`breast/female-young-${mn}-${wn}-${cn}-${fn}.target`, gv * mv * wv * cv * fv]);
        }
      }
    }
  }
  for (const [name, w] of Object.entries(p.details || {})) if (Math.abs(w) > 1e-6) list.push([name + '.target', w]);
  return list;
}

/** Aplica a lista de targets sobre uma cópia das posições da malha-base. */
export function applyTargets(V, targetsDir, list, log) {
  const out = Float64Array.from(V);
  const used = [];
  for (const [rel, w] of list) {
    const file = path.join(targetsDir, rel);
    if (!fs.existsSync(file)) { if (log) log(`  (target ausente, ignorado) ${rel}`); continue; }
    const t = loadTarget(file);
    for (let i = 0; i < t.length; i += 4) { const k = t[i] * 3; out[k] += t[i + 1] * w; out[k + 1] += t[i + 2] * w; out[k + 2] += t[i + 3] * w; }
    used.push(rel);
  }
  return { V: out, used };
}

/** Lê esqueleto (.mhskel) e pesos (.mhw). */
export function loadRig(skelFile, weightsFile) {
  const sk = JSON.parse(fs.readFileSync(skelFile, 'utf8'));
  const w = JSON.parse(fs.readFileSync(weightsFile, 'utf8'));
  return { bones: sk.bones, joints: sk.joints, weights: w.weights, license: sk.license, weightsLicense: w.license };
}

/** Posição de uma junta nomeada = média dos vértices do cubinho auxiliar correspondente. */
export function jointPos(rig, V, name) {
  const ids = rig.joints[name];
  if (!ids) throw new Error('junta desconhecida: ' + name);
  let x = 0, y = 0, z = 0;
  for (const i of ids) { x += V[i * 3]; y += V[i * 3 + 1]; z += V[i * 3 + 2]; }
  const n = ids.length;
  return [x / n, y / n, z / n];
}
export const boneHead = (rig, V, bone) => jointPos(rig, V, rig.bones[bone].head);
export const boneTail = (rig, V, bone) => jointPos(rig, V, rig.bones[bone].tail);
