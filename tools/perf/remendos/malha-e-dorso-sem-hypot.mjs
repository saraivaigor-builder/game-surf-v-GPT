// RASCUNHO de correção (não é código do jogo): o de malha-sem-hypot.mjs MAIS o dorso da onda em src/sim/wave.js.
// `Wave.back()` só é chamado pela malha (render): mudar a conta dele NÃO muda a simulação nem os replays.
//   - Math.hypot → sqrt nas 3 contas do dorso;
//   - a função interna `thick` (criada de novo a cada chamada) vira conta direta.
// `Wave.front()` e `Wave._pt()` ficam como estão: a física usa os dois, e trocar hypot por sqrt ali pode mudar
// o último bit da simulação (replays gravados deixariam de bater sem subir SIM_VERSION).
import malha from './malha-sem-hypot.mjs';
const W = 'src/sim/wave.js';
export default [
  ...malha,
  { arquivo: W, de: 'const thick = (th) => (0.03 + 0.2 * smooth(o.thTop, o.thF, th)) * o.Hc * tl;', para: 'const thickK = o.Hc * tl;' },
  { arquivo: W, de: 'const m = Math.hypot(_v.tz, _v.ty) || 1, d = thick(th);', para: 'const m = Math.sqrt(_v.tz * _v.tz + _v.ty * _v.ty) || 1, d = (0.03 + 0.2 * smooth(o.thTop, o.thF, th)) * thickK;' },
  { arquivo: W, de: 'const m = Math.hypot(_v.tz, _v.ty) || 1, d = thick(thB);', para: 'const m = Math.sqrt(_v.tz * _v.tz + _v.ty * _v.ty) || 1, d = (0.03 + 0.2 * smooth(o.thTop, o.thF, thB)) * thickK;' },
  { arquivo: W, de: 'const mt = Math.hypot(tz, ty) || 1, L = this.backLen;', para: 'const mt = Math.sqrt(tz * tz + ty * ty) || 1, L = this.backLen;' },
];
