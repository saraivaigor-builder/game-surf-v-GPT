// MARÉ ALTA — orçamento e contrato do cenário (docs/CENARIO-CONTRATO.md, seções 3 e 5).
// Rodar: node --test tests/render/cenario-orcamento.test.js
//
// Monta as 14 praias nos três níveis (sem DOM nem WebGL: só a geometria e os materiais) e confere:
//   1. triângulos dentro do teto do nível, no máximo 2 draw calls, nenhuma textura própria, nenhuma peça recusada;
//   2. userData do contrato inteiro (lineup, landmarks, sun nas seis horas, corridor) e o marco principal em landmarks[0];
//   3. matéria: o relevo usa o tipo MACIÇO (rocha/mata decididas por pixel), com os atributos em faixas válidas —
//      é o que impede a volta da "face grande de uma cor só";
//   4. nada de NaN na malha.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BEACHES } from '../../src/data/beaches.js';
import { buildScenery } from '../../src/render/scenery.js';

const TETO = { baixo: 9000, medio: 18000, alto: 30000 };
const HORAS = ['amanhecer', 'manha', 'meio-dia', 'tarde', 'por-do-sol', 'noite'];
const ENV = { uniforms: {}, hora: 'manha' };
const LISTA = Array.isArray(BEACHES) ? BEACHES : Object.values(BEACHES);

for (const praia of LISTA) {
  test(`orçamento e contrato: ${praia.id}`, () => {
    for (const nivel of Object.keys(TETO)) {
      const g = buildScenery(praia, ENV, { nivel });
      const u = g.userData, st = u.stats, onde = `${praia.id}/${nivel}`;

      assert.ok(st.triangulos <= TETO[nivel], `${onde}: ${st.triangulos} triângulos passam do teto de ${TETO[nivel]}`);
      assert.ok(st.drawCalls <= 2 && g.children.length <= 2, `${onde}: ${st.drawCalls} draw calls`);
      assert.equal(st.texturasProprias, 0, `${onde}: textura própria`);
      assert.equal(st.recusados, 0, `${onde}: peças recusadas pelo orçamento`);

      assert.ok(u.landmarks.length >= 1, `${onde}: sem marco`);
      for (const m of u.landmarks) assert.ok(m.id && m.name && [m.x, m.y, m.z].every(Number.isFinite), `${onde}: marco inválido ${JSON.stringify(m)}`);
      for (const k of ['x', 'y', 'z', 'lookX', 'lookY', 'lookZ', 'fov']) assert.ok(Number.isFinite(u.lineup[k]), `${onde}: lineup.${k}`);
      for (const h of HORAS) {
        const s = u.sun[h];
        assert.ok(s && Number.isFinite(s.az) && Number.isFinite(s.el), `${onde}: sun['${h}']`);
      }
      assert.ok(u.corridor.halfWidth > 0 && u.corridor.zFar < u.corridor.zNear, `${onde}: corridor`);

      const malha = g.children[0].geometry, pos = malha.attributes.position, aM = malha.attributes.aM;
      let macico = 0;
      for (let i = 0; i < pos.count; i++) {
        assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), `${onde}: NaN no vértice ${i}`);
        const tipo = aM.getX(i);
        if (tipo < 5.5) continue;
        macico++;
        assert.ok(tipo <= 6.9001, `${onde}: tipo de maciço fora da faixa (${tipo})`);
        assert.ok(aM.getY(i) >= 0 && aM.getY(i) <= 2, `${onde}: mata/casario fora de 0..2 (${aM.getY(i)})`);
        assert.ok(aM.getZ(i) >= 0 && aM.getZ(i) <= 1, `${onde}: ar fora de 0..1 (${aM.getZ(i)})`);
      }
      assert.ok(macico > 200, `${onde}: relevo sem vértices de maciço (${macico})`);
      const un = g.children[0].material.uniforms;
      assert.ok(un.uMata1 && un.uMata2 && un.uNevoa, `${onde}: uniforms da mata/névoa ausentes`);
      u.dispose?.();
    }
  });
}
