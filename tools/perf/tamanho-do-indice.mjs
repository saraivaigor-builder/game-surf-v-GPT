// Tamanho do buffer de índices da malha da onda em cada nível, instanciando a classe WaveMesh do jogo
// (src/render/waveMesh.js) em Node. É o tamanho de cada buffer de GPU que vaza a cada troca de lado da onda
// (ver docs/relatorios/desempenho.md, 3.3 e F5).
//   node tools/perf/tamanho-do-indice.mjs
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { WaveMesh } = await import(pathToFileURL(path.join(RAIZ, 'src', 'render', 'waveMesh.js')).href);
console.log('nível | faixas | colunas (máx) | vértices (máx) | índices | tipo | bytes');
for (const n of ['baixo', 'medio', 'alto']) {
  const w = new WaveMesh(n), idx = w.geometry.index.array;
  console.log(`${n.padEnd(5)} | ${w.rows} | ${w.maxCols} | ${w.maxVertices} | ${idx.length} | ${idx.constructor.name} | ${idx.byteLength}`);
}
