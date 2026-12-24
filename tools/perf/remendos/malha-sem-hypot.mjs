// RASCUNHO de correção (não é código do jogo): tira Math.hypot do laço por vértice da malha da onda.
// Só src/render/waveMesh.js — efeito puramente visual (comprimentos e normais), não toca na simulação.
// Math.hypot é uma chamada de biblioteca com número variável de argumentos: no V8 cada chamada encaixota os
// argumentos e o resultado (≈ 40 bytes de lixo) e custa dezenas de vezes mais que sqrt(a² + b²).
// Usado por: node tests/e2e/perf-alocacao.cjs --remendo tools/perf/remendos/malha-sem-hypot.mjs
//            node tests/e2e/perf-cpu.cjs --remendo tools/perf/remendos/malha-sem-hypot.mjs
const A = 'src/render/waveMesh.js';
export default [
  { arquivo: A, de: 'const m = Math.hypot(Tz, Ty) || 1;', para: 'const m = Math.sqrt(Tz * Tz + Ty * Ty) || 1;' },
  { arquivo: A, de: 'lipLen += Math.hypot(z - pz, y - py);', para: '{ const ez = z - pz, ey = y - py; lipLen += Math.sqrt(ez * ez + ey * ey); }' },
  { arquivo: A, de: 'const dz = z - pzo, dy = y - pyo, m = Math.hypot(dz, dy);', para: 'const dz = z - pzo, dy = y - pyo, m = Math.sqrt(dz * dz + dy * dy);' },
  { arquivo: A, de: 'const m = Math.hypot(nz, ny) || 1; nz /= m; ny /= m;', para: 'const m = Math.sqrt(nz * nz + ny * ny) || 1; nz /= m; ny /= m;' },
  { arquivo: A, de: 'q = j === 0 ? -z : q + Math.hypot(z - pz, y - py) * st;', para: '{ const ez = z - pz, ey = y - py; q = j === 0 ? -z : q + Math.sqrt(ez * ez + ey * ey) * st; }' },
  { arquivo: A, de: 'const m = Math.hypot(nx, ny, nz);', para: 'const m = Math.sqrt(nx * nx + ny * ny + nz * nz);' },
];
