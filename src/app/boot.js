// Montagem do jogo: cria render, áudio, controles, interface e perfil, e entrega tudo ao Game.
// main.js chama com a interface de verdade; as bancadas e os testes podem trocar a interface.
import { GameView, HORAS } from '../render/view.js';
import { createAudio } from '../audio/engine.js';
import { InputManager } from '../input/index.js';
import { makeBot as simBot } from '../sim/bots.js';
import { BEACH_BY_ID } from '../data/beaches.js';
import { Profile } from './profile.js';
import { Game } from './game.js';
import { adaptView, adaptAudio } from './adapters.js';

/** Quem surfa a vitrine do menu, por tipo de pico. */
const SHOWCASE = {
  tubo: ['variado', 'tube', 'excelente'], laje: ['variado', 'tube'], parede: ['variado', 'excelente', 'cutback'],
  beach: ['variado', 'aerial', 'excelente'], escola: ['variado', 'cutback'],
};

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas @param {HTMLElement} o.touch superfície de jogo (só gestos de jogo nascem aqui)
 * @param {HTMLElement} o.uiRoot
 * @param {(root:HTMLElement, o:{onAction:(type:string, payload?:object)=>void}) => object} o.createUI
 * @param {(view:GameView) => Promise<{group:object, update:Function, setLook?:Function}>|null} [o.createSurfer]
 */
export function boot(o) {
  const profile = new Profile();
  /** @type {Game} */
  let game = null;
  const ui = o.createUI(o.uiRoot, { onAction: (type, payload) => { if (game) game.action(type, payload); } });
  ui.show('carregando', { progress: 0.15 });

  let raw;
  try {
    raw = new GameView(o.canvas, { quality: profile.settings.quality });
  } catch (err) {
    ui.show('carregando', { error: 'Este navegador não abriu os gráficos 3D (WebGL2). Tente atualizar o sistema ou abrir no Safari ou no Chrome.' });
    throw err;
  }
  const view = adaptView(raw, { hours: HORAS });
  const audio = adaptAudio(createAudio(), (id) => (BEACH_BY_ID[id] ? BEACH_BY_ID[id].region : 'rj'));
  const axesOut = { line: { x: 1, y: 0 }, up: { x: 0, y: 1 } };
  const input = new InputManager(o.touch, {
    getState: () => (game && game.run && game.run.kind === 'live' ? game.run.ride.state : null),
    getSide: () => (game && game.run ? game.run.ride.side : 1),
    // Eixos da face como aparecem na tela: em retrato a câmera gira, e "arraste para onde quer ir" tem de valer.
    getAxes: () => (raw && game && game.run && game.run.kind === 'live' ? raw.faceAxesOnScreen(axesOut) : null),
    feedbackParent: o.touch.parentElement || undefined,
  });

  const makeBot = (ride, kind, seed) => {
    const beach = BEACH_BY_ID[ride.meta.beachId];
    const list = SHOWCASE[beach.archetype] || SHOWCASE.parede;
    const fn = simBot(list[(seed >>> 3) % list.length], { seed });
    return { intent: (state, r) => fn(state, r || ride) };
  };

  game = new Game({ view, audio, input, ui, profile, makeBot });
  game.bots = simBot;               // robôs da simulação, para a demonstração e os testes (game.autopilot)
  // Rede de segurança do ciclo de vida (QA-14): se chega um 'pagehide' ou 'freeze' sem o par de volta e a página
  // continua visível, o jogo ficaria congelado para sempre, sem menu e sem resposta. Um gesto do jogador com a
  // página visível prova que ela está na frente: avisa quem escuta o ciclo de vida (controles e áudio) pelo
  // evento que eles já tratam como "voltei". Volta como qualquer volta do segundo plano: contagem, sem menu.
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const wake = () => {
      if (!game.loop.frozen || document.visibilityState === 'hidden') return;
      window.dispatchEvent(new Event('pageshow'));
    };
    for (const type of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true });
  }
  // Pausado, o jogo não redesenha: se o navegador devolver o contexto gráfico com ele parado, pede um quadro.
  if (o.canvas && o.canvas.addEventListener) o.canvas.addEventListener('webglcontextrestored', () => game.redraw());

  // Surfista definitivo: entra quando os modelos terminarem de carregar; até lá, o provisório do render.
  if (o.createSurfer) {
    Promise.resolve(o.createSurfer(raw)).then((rig) => {
      if (!rig) return;
      raw.setSurfer(rig);
      game.surferRig = rig;
      if (game.run) game._setRide(game.run.ride, raw.rig ? raw.rig.mode : 'menu');
      game.redraw();
    }).catch((err) => { console.warn('[maré alta] surfista 3D indisponível, usando o provisório', err); });
  }

  ui.show('carregando', { progress: 1 });
  game.start();
  return game;
}
