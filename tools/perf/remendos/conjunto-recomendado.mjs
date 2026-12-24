// RASCUNHO de correção (não é código do jogo): as três correções recomendadas para já, juntas.
//   1. malha-e-dorso-sem-hypot.mjs   — malha da onda sem Math.hypot (só render; a simulação não muda)
//   2. indice-da-onda-sem-vazar.mjs  — o índice da malha deixa de vazar um buffer de GPU por troca de lado
//   3. aparencia-so-quando-muda.mjs  — surfista e prancha não são reconstruídos quando a aparência é a mesma
// Usado por: node tests/e2e/perf-memoria.cjs --remendo tools/perf/remendos/conjunto-recomendado.mjs --saida memoria-conjunto.json
import malha from './malha-e-dorso-sem-hypot.mjs';
import indice from './indice-da-onda-sem-vazar.mjs';
import aparencia from './aparencia-so-quando-muda.mjs';
export default [...malha, ...indice, ...aparencia];
