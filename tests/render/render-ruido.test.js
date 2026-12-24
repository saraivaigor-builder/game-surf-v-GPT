// MARÉ ALTA — texturas de ruído (src/render/textures.js): mais baratas e fora do arranque, SEM mudar um byte.
// Rodar: node --test tests/render/render-ruido.test.js
//
// As duas texturas 256² alimentam todos os shaders (água, espuma, céu, cenário). A rodada 5 trocou os hashes por
// tabelas e passou a gerar em fatias; a imagem do jogo não pode mudar por causa disso. Os hashes abaixo são os da
// saída da rodada 4 (commit 0b27f19, `makeNoiseTextures()` original), calculados com o código antigo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeNoiseTextures, startNoiseTextures, cpuFbm } from '../../src/render/textures.js';

const sha = (a) => createHash('sha256').update(a).digest('hex');
const DETAIL = '7e139219ed93ed909fc9ffbe90bb9bfcae96b55b894b7c3d540c2893939128a3';
const FOAM = '1ad6af95e221b7d63dec2da0b5df0242af739f588a9ab20410ca0165f9efa23a';

test('makeNoiseTextures(): bytes idênticos aos da rodada 4', () => {
  const t = makeNoiseTextures();
  assert.equal(t.detail.image.width, 256); assert.equal(t.detail.image.data.length, 256 * 256 * 4);
  assert.equal(sha(t.detail.image.data), DETAIL);
  assert.equal(sha(t.foam.image.data), FOAM);
  assert.ok(t.detail.version > 0 && t.foam.version > 0, 'marcadas para envio à GPU');
});

test('startNoiseTextures(): em fatias dá os mesmos bytes, e as texturas só são marcadas para envio no fim', () => {
  const job = startNoiseTextures();
  assert.equal(job.done, false);
  assert.equal(job.detail.version, 0); assert.equal(job.foam.version, 0);
  let fatias = 0;
  while (!job.step(0)) {                                    // orçamento 0: uma linha por chamada
    fatias++;
    assert.equal(job.detail.version, 0, 'nada vai para a GPU pela metade');
    assert.equal(job.foam.version, 0);
  }
  assert.ok(fatias >= 4 * 256, `${fatias} fatias: uma linha de textura por vez`);
  assert.equal(job.done, true);
  assert.equal(job.detail.version, 1); assert.equal(job.foam.version, 1);
  assert.equal(sha(job.detail.image.data), DETAIL);
  assert.equal(sha(job.foam.image.data), FOAM);
  assert.equal(job.step(5), true, 'step depois de pronto não faz nada');
  job.finish();
  assert.equal(job.detail.version, 1);
});

test('finish() no meio termina de uma vez com os mesmos bytes; dois trabalhos não se misturam', () => {
  const a = startNoiseTextures(), b = startNoiseTextures();
  for (let i = 0; i < 300; i++) a.step(0);
  for (let i = 0; i < 700; i++) b.step(0);
  a.finish();
  assert.equal(sha(a.detail.image.data), DETAIL); assert.equal(sha(a.foam.image.data), FOAM);
  assert.equal(b.done, false);
  b.finish();
  assert.equal(sha(b.detail.image.data), DETAIL); assert.equal(sha(b.foam.image.data), FOAM);
});

test('step(ms) respeita o orçamento (uma fatia não vira tarefa longa)', () => {
  const job = startNoiseTextures();
  let pior = 0, n = 0;
  while (!job.done) { const t0 = performance.now(); job.step(4); pior = Math.max(pior, performance.now() - t0); n++; }
  assert.ok(n >= 3, `${n} fatias de 4 ms`);
  // folga larga: a montagem das tabelas (uma "linha") e a máquina de teste carregada não podem derrubar o teste
  assert.ok(pior < 60, `pior fatia ${pior.toFixed(1)} ms`);
});

test('cpuFbm (geometria do cenário) não mudou: valores do código da rodada 4', () => {
  const v = [cpuFbm(0.1, 0.2), cpuFbm(0.5, 0.5, 4, 4, 7), cpuFbm(-1.25, 3.75, 3, 5, 2), cpuFbm(12.3, 0.01, 6, 3, 9)];
  assert.deepEqual(v.map((x) => +x.toFixed(12)), [0.358354948027, 0.772548077457, 0.358328053020, 0.696741972550].map((x) => +x.toFixed(12)));
});
