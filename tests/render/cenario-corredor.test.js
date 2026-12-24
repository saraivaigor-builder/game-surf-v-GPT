// MARÉ ALTA — teste do corredor de surfe (docs/CENARIO-CONTRATO.md, seção 4.2).
// Rodar: node --test tests/render/cenario-corredor.test.js
//
// A view mantém a onda em z = 0 e traz a praia (position.z = shoreZ, de 200 m a 48 m); o surfista percorre x = ±s.
// Em coordenadas do cenário (origem na linha d'água, z negativo = mar), NADA pode ficar acima da água em
// |x| ≤ surfCorridor(beach).halfWidth e zFar ≤ z ≤ zNear. Aqui cada uma das 14 praias é montada nos três níveis
// (sem DOM nem WebGL: só a geometria) e a malha inteira é conferida:
//   1. todo vértice com y > 0,3 m tem de estar fora do corredor;
//   2. todo triângulo é recortado pelo retângulo do corredor e a parte de dentro não pode passar de 0,3 m
//      (pega o triângulo grande que atravessa o corredor com os três vértices do lado de fora);
//   3. nenhum ponto de luz (poste, janela, refletor) dentro do corredor;
//   4. o mesmo vale para mais 90 m mar afora (zFar − 90): a onda pode começar além de zFar (ver FOLGA_MAR).

import test from 'node:test';
import assert from 'node:assert/strict';
import { BEACHES, surfCorridor } from '../../src/data/beaches.js';
import { buildScenery } from '../../src/render/scenery.js';

const NIVEIS = ['baixo', 'medio', 'alto'];
const Y_MAX = 0.3;
const FOLGA_MAR = 90;                                   // metros além de zFar que o cenário também deixa livres
const ENV = { uniforms: {}, hora: 'manha' };            // o cenário só espalha os uniforms do ambiente no material

/** Recorta o polígono (lista de [x, y, z]) pelo semiplano a·x + b·z ≤ c. */
function recorta(pol, a, b, c) {
  const fora = (p) => a * p[0] + b * p[2] - c;
  const out = [];
  for (let i = 0; i < pol.length; i++) {
    const p = pol[i], q = pol[(i + 1) % pol.length], fp = fora(p), fq = fora(q);
    if (fp <= 0) out.push(p);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
    }
  }
  return out;
}

/** Confere uma malha contra o corredor; devolve { vertices, triangulos, luzes, pior }. */
function confere(group, cor) {
  const hw = cor.halfWidth, zN = cor.zNear, zF = cor.zFar;
  const dentro = (x, z) => Math.abs(x) <= hw && z >= zF && z <= zN;
  const r = { vertices: 0, triangulos: 0, luzes: 0, nv: 0, nt: 0, pior: null };
  const anota = (tipo, x, y, z) => { if (!r.pior || y > r.pior.y) r.pior = { tipo, x: +x.toFixed(1), y: +y.toFixed(2), z: +z.toFixed(1) }; };
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.geometry) return;
    const P = o.geometry.attributes.position, m = o.matrixWorld.elements;
    const v = (i) => {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    };
    if (o.isPoints) {
      for (let i = 0; i < P.count; i++) { const p = v(i); if (dentro(p[0], p[2]) && p[1] > Y_MAX) { r.luzes++; anota('luz', ...p); } }
      return;
    }
    if (!o.isMesh) return;
    r.nv += P.count;
    for (let i = 0; i < P.count; i++) { const p = v(i); if (p[1] > Y_MAX && dentro(p[0], p[2])) { r.vertices++; anota('vertice', ...p); } }
    const I = o.geometry.index, n = I ? I.count : P.count;
    r.nt += n / 3;
    for (let i = 0; i < n; i += 3) {
      const a = v(I ? I.getX(i) : i), b = v(I ? I.getX(i + 1) : i + 1), c = v(I ? I.getX(i + 2) : i + 2);
      if (Math.max(a[1], b[1], c[1]) <= Y_MAX) continue;
      if (Math.min(a[0], b[0], c[0]) > hw || Math.max(a[0], b[0], c[0]) < -hw || Math.min(a[2], b[2], c[2]) > zN || Math.max(a[2], b[2], c[2]) < zF) continue;
      let pol = [a, b, c];
      pol = recorta(pol, 1, 0, hw); pol = recorta(pol, -1, 0, hw); pol = recorta(pol, 0, 1, zN); pol = recorta(pol, 0, -1, -zF);
      let pior = null;
      for (const p of pol) if (p[1] > Y_MAX && (!pior || p[1] > pior[1])) pior = p;
      if (pior) { r.triangulos++; anota('triangulo', ...pior); }
    }
  });
  return r;
}

test('surfCorridor: as 14 praias têm corredor', () => {
  assert.equal(BEACHES.length, 14);
  for (const b of BEACHES) {
    const c = surfCorridor(b);
    assert.ok(c.halfWidth > 100 && c.zFar < c.zNear && c.zNear < 0, `corredor estranho em ${b.id}: ${JSON.stringify(c)}`);
  }
});

for (const beach of BEACHES) {
  test(`corredor de surfe livre — ${beach.id}`, () => {
    const cor = surfCorridor(beach);
    const linhas = [];
    for (const nivel of NIVEIS) {
      const g = buildScenery(beach, ENV, { nivel, sand: [0.62, 0.52, 0.36], hour: 'manha' });
      const r = confere(g, cor);
      const st = g.userData.stats;
      linhas.push(`${nivel}: ${r.nt} tris`);
      assert.ok(r.nt > 500, `${beach.id}/${nivel}: malha vazia (${r.nt} triângulos)`);
      assert.equal(st.recusados, 0, `${beach.id}/${nivel}: ${st.recusados} triângulos recusados pelo teto`);
      assert.equal(r.vertices + r.triangulos + r.luzes, 0,
        `${beach.id}/${nivel}: ${r.vertices} vértices, ${r.triangulos} triângulos e ${r.luzes} luzes acima de ${Y_MAX} m dentro de ` +
        `|x| ≤ ${cor.halfWidth}, ${cor.zFar} ≤ z ≤ ${cor.zNear}; pior: ${JSON.stringify(r.pior)}`);
      assert.deepEqual(g.userData.corridor, cor, `${beach.id}: userData.corridor diferente de surfCorridor()`);
      // folga do próprio cenário: a view pode começar a onda além de zFar (shore0 = 85 + c·(duração + 4) chega a ~340 m)
      const f = confere(g, { ...cor, zFar: cor.zFar - FOLGA_MAR });
      assert.equal(f.vertices + f.triangulos + f.luzes, 0, `${beach.id}/${nivel}: terreno entre z = ${cor.zFar} e ${cor.zFar - FOLGA_MAR} (folga para o início da onda); pior: ${JSON.stringify(f.pior)}`);
      g.userData.dispose();
    }
    console.log(`  ${beach.id.padEnd(13)} |x| ≤ ${String(cor.halfWidth).padStart(3)}  ${linhas.join(' · ')}`);
  });
}

const HORAS = ['amanhecer', 'manha', 'meio-dia', 'tarde', 'por-do-sol', 'noite'];

test('contrato: marco principal no mar, sol por hora e câmera do line-up em água livre', () => {
  for (const beach of BEACHES) {
    const cor = surfCorridor(beach);
    const g = buildScenery(beach, ENV, { nivel: 'medio' }), ud = g.userData;
    // userData.landmarks[0]: o marco do plano de abertura fica no mar, além do corredor (aparece no quadro de jogo)
    const m = ud.landmarks && ud.landmarks[0];
    assert.ok(m && Number.isFinite(m.x) && Number.isFinite(m.z), `${beach.id}: sem landmarks[0]`);
    assert.ok(m.z < cor.zFar, `${beach.id}: landmarks[0] (${m.id}) não está no mar além do corredor (z = ${m.z.toFixed(0)})`);
    // userData.sun: as seis horas, { az, el } em graus
    for (const h of HORAS) {
      const s = ud.sun && ud.sun[h];
      assert.ok(s && Number.isFinite(s.az) && Number.isFinite(s.el), `${beach.id}: userData.sun['${h}'] ausente`);
      assert.ok(s.az >= -180 && s.az <= 180 && s.el >= 2 && s.el <= 89, `${beach.id}: sol de '${h}' fora da faixa: ${JSON.stringify(s)}`);
    }
    for (const h of ['amanhecer', 'por-do-sol']) assert.ok(ud.sun[h].el <= 8, `${beach.id}: sol de '${h}' alto demais para hora dourada`);
    // userData.lineup: a câmera não pode nascer dentro de pedra, morro ou areia
    const L = ud.lineup;
    assert.ok(L && [L.x, L.z, L.lookX, L.lookY, L.lookZ, L.fov].every(Number.isFinite), `${beach.id}: lineup incompleto`);
    assert.ok(L.z < -20, `${beach.id}: câmera do line-up fora d'água (z = ${L.z})`);
    let perto = Infinity;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) if (P.getY(i) > 0.3) perto = Math.min(perto, Math.hypot(P.getX(i) - L.x, P.getZ(i) - L.z));
    });
    assert.ok(perto > 25, `${beach.id}: terreno a ${perto.toFixed(0)} m da câmera do line-up`);
    g.userData.dispose();
  }
});

test('controle: o teste tem dentes (corredor alargado em 500 m pega os costões)', () => {
  for (const id of ['arpoador', 'felix', 'cacimba']) {
    const beach = BEACHES.find((b) => b.id === id), cor = surfCorridor(beach);
    const g = buildScenery(beach, ENV, { nivel: 'medio' });
    const r = confere(g, { ...cor, halfWidth: cor.halfWidth + 500 });
    assert.ok(r.vertices > 20 && r.triangulos > 20, `${id}: o controle deveria achar terreno em |x| ≤ ${cor.halfWidth + 500} (achou ${r.vertices} vértices)`);
    const r2 = confere(g, { ...cor, zFar: -4000 });
    assert.ok(r2.vertices + r2.triangulos > 20, `${id}: o controle deveria achar ilhas/marcos além de z = ${cor.zFar}`);
  }
});

test('litoral genérico (praia sem composição) também respeita o corredor padrão', () => {
  const g = buildScenery(null, ENV, { nivel: 'alto' });
  const r = confere(g, g.userData.corridor);
  assert.equal(r.vertices + r.triangulos + r.luzes, 0, `genérico: pior ${JSON.stringify(r.pior)}`);
});
