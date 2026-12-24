// MARÉ ALTA — entrada do jogo publicado.
import { boot } from './app/boot.js';
import { createUI } from './ui/index.js';
import { createSurfer, loadSurferAssets } from './render/surfer/index.js';

const game = boot({
  canvas: document.getElementById('gl'),
  touch: document.getElementById('touch'),
  uiRoot: document.getElementById('ui'),
  createUI,
  createSurfer: async () => { await loadSurferAssets(); return createSurfer({}); },
});

// Gancho para os testes automatizados e para a captura de vídeo. Não é API do jogo.
window.__game = game;
