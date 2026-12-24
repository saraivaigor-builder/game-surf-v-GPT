// Travas de navegador: tudo o que o Safari, o Chrome e os navegadores internos fazem por conta
// própria com um toque (zoom, rolagem, menu, seleção, clique sintético) e que não pode acontecer
// sobre a área de jogo. Complementa as regras de CSS/HTML descritas em docs/relatorios/controles.md.
//
// Regra do clique: o input NÃO usa 'click' para nada. Para que ninguém mais use por engano durante
// a onda, os cliques são mortos na fase de captura da janela (o primeiro ponto do caminho do evento):
//   - sempre, se o alvo é a superfície de jogo ou o botão de pausa;
//   - todos os cliques reais enquanto a partida está ativa (isEnabled) — durante a onda o evento
//     'click' simplesmente não existe;
//   - por GHOST_MS depois de um toque de jogo (ou no botão de pausa) terminar: clique atrasado de
//     webview caindo no menu que acabou de aparecer debaixo do dedo.
// Exceção explícita: elementos dentro de [data-input-allow-click].
import { now } from './touch.js';

const GHOST_MS = 350;
const SURFACE_STYLE = {
  touchAction: 'none',
  userSelect: 'none',
  webkitUserSelect: 'none',
  webkitTouchCallout: 'none',
  webkitTapHighlightColor: 'transparent',
  overscrollBehavior: 'none',
};

/**
 * @param {HTMLElement} surface
 * @param {object} o
 * @param {() => boolean} o.isEnabled
 * @param {(target:EventTarget|null) => boolean} o.isPauseTarget
 * @param {() => number} o.lastTouchEnd ms do último fim de toque na superfície ou no botão de pausa
 * @param {Window} [o.win] @param {Document} [o.doc]
 */
export function installGuards(surface, o) {
  const win = o.win || window, doc = o.doc || document;
  const ac = new AbortController();
  const signal = ac.signal;
  const stats = { clicksBlocked: 0, pinchBlocked: 0, menusBlocked: 0 };

  const saved = {};
  for (const k in SURFACE_STYLE) { saved[k] = surface.style[k]; surface.style[k] = SURFACE_STYLE[k]; }

  const inSurface = (t) => t === surface || (!!t && typeof t.nodeType === 'number' && surface.contains(t));
  const own = (t) => inSurface(t) || o.isPauseTarget(t);
  const allowed = (t) => !!(t && t.closest && t.closest('[data-input-allow-click]'));
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };

  // Seleção de texto, arrastar imagem, zoom de toque duplo sobre a superfície.
  for (const type of ['selectstart', 'dragstart', 'dblclick']) surface.addEventListener(type, stop, { signal });
  // Rolagem/zoom por roda e trackpad sobre a superfície.
  surface.addEventListener('wheel', stop, { passive: false, signal });

  // Menu de contexto (toque longo, botão direito): nunca sobre o jogo; em lugar nenhum durante a onda.
  doc.addEventListener('contextmenu', (e) => {
    if (own(e.target) || (o.isEnabled() && !allowed(e.target))) { stop(e); stats.menusBlocked++; }
  }, { signal });

  // Pinça no iOS (eventos gesture* só existem no WebKit).
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    doc.addEventListener(type, (e) => { stop(e); stats.pinchBlocked++; }, { passive: false, signal });
  }
  // Dois dedos se movendo em qualquer parte da página = pinça. Um dedo fora da superfície continua
  // livre para rolar listas dos menus.
  doc.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 && e.cancelable) { e.preventDefault(); stats.pinchBlocked++; }
  }, { passive: false, signal });

  let warned = false;
  const kill = (e) => {
    const t = e.target;
    let block = own(t);
    if (!block && e.isTrusted && !allowed(t)) {
      const playing = o.isEnabled();
      block = playing || now() - o.lastTouchEnd() < GHOST_MS;
      if (playing && !warned && typeof __DEV__ !== 'undefined' && __DEV__) {
        warned = true;
        console.warn('[input] clique bloqueado durante a onda. Chame input.setEnabled(false) antes de abrir menus, ou marque o elemento com data-input-allow-click.', t);
      }
    }
    if (!block) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    stats.clicksBlocked++;
  };
  for (const type of ['click', 'dblclick', 'auxclick']) win.addEventListener(type, kill, { capture: true, signal });

  return {
    stats,
    destroy() {
      ac.abort();
      for (const k in saved) surface.style[k] = saved[k];
    },
  };
}
