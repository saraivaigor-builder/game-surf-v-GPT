// RASCUNHO de correção (não é código do jogo): o surfista e a prancha deixam de ser reconstruídos a cada onda.
// Hoje `Game._setRide()` chama `rig.setLook(...)` em toda troca de onda (onda nova, "outra onda", replay de
// fundo do resultado, vitrine do menu) e `setLook` sempre faz `board.rebuild()` e `body._applyLook()`:
// joga fora materiais, geometrias e a textura pintada da prancha e cria tudo de novo — o three.js apaga os
// 7 programas de shader (ficaram sem uso) e compila os 7 de novo no primeiro quadro seguinte.
// Aqui `setLook` volta sem fazer nada quando o pedido é idêntico ao anterior.
// Usado por: node tests/e2e/perf-carga.cjs --so transicoes --remendo tools/perf/remendos/aparencia-so-quando-muda.mjs
export default [
  {
    arquivo: 'src/render/surfer/index.js',
    de: "setLook(o = {}) {\n      if (o.stance)",
    para: "setLook(o = {}) {\n      const chave = JSON.stringify(o);\n      if (chave === this._chaveLook) return;          // nada mudou: mantém malhas, materiais, textura e programas\n      this._chaveLook = chave;\n      if (o.stance)",
  },
];
