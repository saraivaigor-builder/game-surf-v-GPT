// MARÉ ALTA — malha da onda (src/render/waveMesh.js), sem WebGL: só a geometria gerada na CPU.
// Rodar: node --test tests/render/render-malha.test.js
//
//  1. Fim da onda (rodada 5): além de `corridor.halfWidth` (docs/CENARIO-CONTRATO.md 4.2) a folha é mar plano, sem
//     espuma; onde se surfa, a malha é IDÊNTICA à de antes (bit a bit) — o corredor não pode mexer na onda do jogo.
//  2. O índice é reaproveitado quando a onda troca de lado (antes ficava um buffer vivo na GPU por troca).
//  3. O caminho por quadro não usa Math.hypot (no V8 ela aloca; eram megabytes de lixo por quadro).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WaveMesh, MESH_LEVELS, STRIDE, fadeColumn } from '../../src/render/waveMesh.js';
import { Wave, makeWaveSpec } from '../../src/sim/wave.js';
import { PEAKS } from '../../src/sim/constants.js';
import { BEACHES, surfCorridor, waveParams, defaultConditions } from '../../src/data/beaches.js';

const onda = (peak = PEAKS.dev, seed = 7) => new Wave(makeWaveSpec(peak, seed));
/** Gera a malha e devolve as colunas: [{ s, x, yMax, espuma, dados }] */
function colunas(mesh, t, sA, sB) {
  mesh.update(t, sA, sB);
  const nr = mesh.rows, D = mesh.data, out = [];
  for (let i = 0; i < mesh.cols; i++) {
    let yMax = 0, espuma = 0, aer = 0;
    for (let j = 0; j < nr; j++) {
      const b = (i * nr + j) * STRIDE;
      yMax = Math.max(yMax, Math.abs(D[b + 1])); espuma = Math.max(espuma, D[b + 8]); aer = Math.max(aer, D[b + 11]);
    }
    out.push({ s: mesh.colS[i], x: D[i * nr * STRIDE], yMax, espuma, aer, dados: D.slice(i * nr * STRIDE, (i + 1) * nr * STRIDE) });
  }
  return out;
}

test('além do corredor a onda acabou: altura e espuma zeradas em |x| ≥ halfWidth, nos três níveis e nos dois lados', () => {
  for (const peak of [PEAKS.dev, PEAKS.fechadeira, PEAKS.cavada]) {
    const w = onda(peak, 11);
    const hw = Math.ceil(w.length + 40);                   // corredor APERTADO de propósito: corta a onda ainda viva
    for (const nivel of Object.keys(MESH_LEVELS)) for (const side of [1, -1]) {
      const m = new WaveMesh(nivel); m.setWave(w, side); m.setCorridor(hw);
      for (const t of [2, w.duration * 0.5, w.duration, w.duration + 3]) {
        const cols = colunas(m, t, Math.min(w.length, w.curlS(t)), w.curlS(t));
        let fora = 0;
        for (const c of cols) {
          assert.ok(Math.abs(c.x - side * c.s) < 1e-3, 'x = lado · s');
          if (Math.abs(c.x) < hw) continue;
          fora++;
          assert.ok(c.yMax < 2e-3, `${nivel} lado ${side} t=${t.toFixed(1)}: y=${c.yMax.toFixed(3)} m em x=${c.x.toFixed(0)} (corredor ${hw})`);
          assert.equal(c.espuma, 0, `espuma em x=${c.x.toFixed(0)}`);
          assert.equal(c.aer, 0);
        }
        assert.ok(fora >= 3, 'a malha tem colunas além do corredor');
      }
    }
  }
});

test('sem o corte, a mesma onda teria altura além desse corredor (o teste acima testa alguma coisa)', () => {
  const w = onda(PEAKS.fechadeira, 11), hw = Math.ceil(w.length + 40);
  const m = new WaveMesh('medio'); m.setWave(w, 1);        // sem setCorridor
  const cols = colunas(m, w.duration * 0.5, w.length * 0.5, w.curlS(w.duration * 0.5));
  assert.ok(cols.some((c) => c.s >= hw && c.yMax > 0.2), 'a onda da simulação passa do corredor apertado');
});

test('onde se surfa nada muda: colunas até length + 25 m idênticas, com e sem corredor (14 praias, corredor do contrato)', () => {
  for (const beach of BEACHES) {
    const hw = surfCorridor(beach).halfWidth;
    for (const size of ['pequeno', 'grande']) {
      const w = new Wave(makeWaveSpec(waveParams(beach, { ...defaultConditions(beach), size }), 5));
      const a = new WaveMesh('baixo'), b = new WaveMesh('baixo');
      a.setWave(w, 1); b.setWave(w, 1); b.setCorridor(hw);
      assert.ok(hw > w.length + 25, `${beach.id}: corredor ${hw} m, onda ${w.length.toFixed(0)} m`);
      for (const t of [1, w.duration * 0.6, w.duration]) {
        const sF = Math.min(w.length, Math.max(0, w.curlS(t) + 8));
        const ca = colunas(a, t, sF, w.curlS(t)), cb = colunas(b, t, sF, w.curlS(t));
        assert.equal(ca.length, cb.length);
        let iguais = 0;
        for (let i = 0; i < ca.length; i++) {
          if (ca[i].s < -25 || ca[i].s > w.length + 25) continue;
          // normais usam as colunas vizinhas: compara posição e atributos (tudo menos a normal)
          for (let k = 0; k < ca[i].dados.length; k++) {
            const c = k % STRIDE; if (c >= 3 && c <= 5) continue;
            if (ca[i].dados[k] !== cb[i].dados[k]) assert.fail(`${beach.id} ${size} t=${t.toFixed(1)} s=${ca[i].s}: campo ${c} mudou (${ca[i].dados[k]} → ${cb[i].dados[k]})`);
          }
          iguais++;
        }
        assert.ok(iguais > 40);
        assert.equal(b.fadeAt(sF), 1); assert.equal(b.fadeAt(0), 1); assert.equal(b.fadeAt(w.length + 25), 1);
        assert.equal(b.fadeAt(hw), 0); assert.equal(b.fadeAt(-hw), 0);
      }
    }
  }
});

test('presença: 1 no trecho surfável, cai uma vez só de cada lado, 0 depois que a onda acaba (mesmo sem cenário)', () => {
  const w = onda(PEAKS.dev, 3);
  const m = new WaveMesh('baixo'); m.setWave(w, 1);
  let fim = 0; for (let s = 0; s < w.length + 600; s += 1) if (w.envelope(s) > 1e-3) fim = s;
  assert.equal(m.fadeAt(fim), 1, 'enquanto a onda tem altura, a presença é 1 (quem tira a altura é a simulação)');
  assert.equal(m.fadeAt(fim + 100), 0, 'pouco depois do fim da onda a linha some');
  assert.equal(m.fadeAt(-400), 0);
  let ant = 0, sobe = true;
  for (let s = -500; s <= w.length + 500; s += 0.5) {
    const k = m.fadeAt(s);
    assert.ok(k >= 0 && k <= 1);
    if (sobe) { if (k < ant - 1e-12) sobe = false; } else assert.ok(k <= ant + 1e-12, `presença volta a subir em s=${s}`);
    ant = k;
  }
  // o trapézio que vai para o shader é o mesmo, espelhado quando a onda é direita
  const v = { set(x, y, z, q) { this.v = [x, y, z, q]; return this; } };
  const e = m.fadeX(v).v.slice();
  assert.ok(e[0] < e[1] && e[1] < e[2] && e[2] < e[3]);
  m.setWave(w, -1);
  const d = m.fadeX(v).v.slice();
  assert.deepEqual(d, [-e[3], -e[2], -e[1], -e[0]]);
  assert.ok(d[0] < d[1] && d[1] < d[2] && d[2] < d[3], 'bordas crescentes (smoothstep do shader)');
});

test('fadeColumn encolhe a coluna inteira: a mesma onda com k vezes a altura', () => {
  const w = onda(PEAKS.cavada, 5), t = w.breakTime(60) + 0.6 * w.tau;
  const o = w.column(60, t, {}), f = {}, g = {};
  const ref = [0.2, 0.6, 1, 1.5, 2].map((u) => ({ ...w.front(o, u, f) }));
  const k = 0.37;
  fadeColumn(o, k);
  [0.2, 0.6, 1, 1.5, 2].forEach((u, i) => {
    w.front(o, u, g);
    assert.ok(Math.abs(g.y - k * ref[i].y) < 1e-9 && Math.abs(g.z - k * ref[i].z) < 1e-9, `u=${u}`);
  });
  fadeColumn(o, 0);
  for (const u of [-1, -0.3, 0, 0.5, 1, 2]) { w.front(o, u, g); assert.ok(Math.abs(g.y) < 1e-3 && Number.isFinite(g.tz) && Number.isFinite(g.ty) && Number.isFinite(g.J)); }
  // (o dorso da simulação guarda um calombo mesmo com altura zero — tangente de tamanho fixo; quem o achata é a malha)
  for (const p of [0, 0.2, 0.6, 1]) { w.back(o, p, g); assert.ok(Number.isFinite(g.y) && Number.isFinite(g.z)); }
});

test('onde a onda da simulação já não tem altura a folha é plana (sem o calombo do dorso), com ou sem corredor', () => {
  const w = onda(PEAKS.dev, 3);
  let fim = 0; for (let s = 0; s < w.length + 600; s += 1) if (w.envelope(s) > 1e-3) fim = s;
  const m = new WaveMesh('medio'); m.setWave(w, 1);
  const cols = colunas(m, w.duration * 0.5, w.length * 0.5, w.curlS(w.duration * 0.5));
  const mortas = cols.filter((c) => c.s > fim + 2 || c.s < -160);
  assert.ok(mortas.length >= 6);
  for (const c of mortas) assert.ok(c.yMax < 2e-3, `y=${c.yMax.toFixed(3)} m em s=${c.s.toFixed(0)} (a onda acaba em ${fim})`);
  // e a onda viva continua com dorso: a correção só age abaixo de 30 % da altura
  assert.ok(Math.max(...cols.map((c) => c.yMax)) > 0.5 * w.H0);
});

test('trocar de lado reaproveita o índice (o mesmo atributo, só reescrito)', () => {
  const w = onda();
  const m = new WaveMesh('medio');
  m.setWave(w, 1);
  const idx = m.geometry.index, v0 = idx.version, esq = idx.array.slice(0, 12);
  for (let i = 0; i < 12; i++) {
    m.setWave(w, i % 2 ? 1 : -1);
    assert.equal(m.geometry.index, idx, 'o atributo de índice é sempre o mesmo objeto');
  }
  assert.equal(idx.version, v0 + 12, 'reenviado uma vez por troca');
  assert.deepEqual([...idx.array.slice(0, 12)], [...esq], 'de volta ao lado inicial, o mesmo índice');
  m.setWave(w, -1);
  const dir = idx.array.slice(0, 6);
  assert.deepEqual([dir[0], dir[1], dir[2]], [esq[0], esq[2], esq[1]], 'lado trocado = triângulos na ordem inversa');
  const ver = idx.version;
  m.setWave(w, -1); m.setWave(onda(PEAKS.cavada, 9), -1);
  assert.equal(idx.version, ver, 'mesma mão: o índice nem é tocado');
  // trocar de nível muda o tamanho: aí sim nasce um índice novo (o `geometry.dispose()` de setLevel libera o antigo)
  m.setLevel('baixo');
  assert.notEqual(m.geometry.index, idx);
});

test('a malha não aloca por quadro pelo caminho conhecido: nada de Math.hypot em waveMesh.js', () => {
  const src = readFileSync(new URL('../../src/render/waveMesh.js', import.meta.url), 'utf8');
  assert.equal(/Math\.hypot/.test(src), false);
  const w = onda(), m = new WaveMesh('alto'); m.setWave(w, 1);
  const d = m.data, col = m.colS;
  for (let i = 0; i < 5; i++) m.update(2 + i * 0.016, 20, 24);
  assert.equal(m.data, d, 'o buffer de vértices é o mesmo de um quadro para o outro');
  assert.equal(m.colS, col);
  assert.equal(m.buffer.updateRanges.length, 1);
});
