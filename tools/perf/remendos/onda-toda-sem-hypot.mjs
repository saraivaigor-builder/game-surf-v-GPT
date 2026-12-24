// RASCUNHO de correção (não é código do jogo): o de malha-e-dorso-sem-hypot.mjs MAIS `Wave.front()` em src/sim/wave.js.
// ATENÇÃO: `front()` é usado pela física (src/sim/surfer.js). sqrt(a² + b²) e Math.hypot(a, b) podem diferir no
// último bit; replays gravados com a conta antiga podem deixar de repetir a onda. Só entra junto com a subida
// de SIM_VERSION (src/app/setup.js) e com os testes de determinismo da física refeitos. Aqui serve para medir
// quanto esse passo a mais renderia.
import base from './malha-e-dorso-sem-hypot.mjs';
const W = 'src/sim/wave.js';
export default [
  ...base,
  { arquivo: W, de: 'const m = Math.hypot(L, dy) || 1;', para: 'const m = Math.sqrt(L * L + dy * dy) || 1;' },
  { arquivo: W, de: 'const m = Math.hypot(out.tz, out.ty) || 1e-6;', para: 'const m = Math.sqrt(out.tz * out.tz + out.ty * out.ty) || 1e-6;' },
];
