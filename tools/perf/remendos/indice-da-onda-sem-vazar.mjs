// RASCUNHO de correção (não é código do jogo): o índice da malha da onda deixa de vazar um buffer de GPU
// a cada troca de lado da onda (esquerda ↔ direita).
// Hoje `WaveMesh.setWave()` chama `_buildIndex()` quando o lado muda, e `_buildIndex()` faz
// `geometry.setIndex(new THREE.BufferAttribute(...))`: o three.js só apaga buffers no `dispose()` da geometria,
// então o WebGLBuffer do índice antigo fica vivo para sempre (221 kB no nível médio por troca de lado).
// Aqui o índice existente é reescrito no lugar quando o tamanho é o mesmo (sempre, fora de setLevel()).
// Usado por: node tests/e2e/perf-memoria.cjs --so vazamento --remendo tools/perf/remendos/indice-da-onda-sem-vazar.mjs
export default [
  {
    arquivo: 'src/render/waveMesh.js',
    de: 'this.geometry.setIndex(new THREE.BufferAttribute(idx, 1));',
    para: 'const velho = this.geometry.index;\n    if (velho && velho.array.length === idx.length && velho.array.constructor === idx.constructor) { velho.array.set(idx); velho.needsUpdate = true; }\n    else this.geometry.setIndex(new THREE.BufferAttribute(idx, 1));',
  },
];
