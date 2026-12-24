// Comando de pausa. Existe UM caminho de toque: o MESMO dedo começa e termina dentro do botão.
//
// Por que a pausa fantasma é impossível aqui, e não apenas improvável:
//  1. Este arquivo não escuta 'click'. Clique sintético de webview, clique atrasado, clique num
//     alvo errado: nenhum deles tem para onde ir.
//  2. Os listeners de toque ficam NO BOTÃO. Pela especificação de Touch Events, todos os eventos
//     de um dedo vão para o elemento onde ele encostou. Um arrasto que nasce na área de jogo e
//     passa por cima do botão nunca entrega evento algum ao botão.
//  3. No fim do toque a posição é conferida de novo: começou no botão e terminou fora, não pausa.
//     Saiu da área do botão no meio do caminho, o toque é descartado de vez.
//  4. touchcancel descarta. blur, resize, visibilitychange não passam por aqui.
// Os outros caminhos (Esc/P no teclado, Start no gamepad) são tão intencionais quanto: ficam em
// keyboard.js e gamepad.js e chegam ao mesmo evento 'pause' do gerenciador.
import { now } from './touch.js';

export class PauseCommand {
  /**
   * @param {(source:'touch'|'mouse') => void} fire
   * @param {{ slop?: number, win?: Window }} [o] slop: folga em px em volta do botão
   */
  constructor(fire, o = {}) {
    this._fire = fire;
    this._win = o.win || window;
    this.slop = o.slop ?? 10;
    /** @type {HTMLElement|null} */
    this.button = null;
    this._pending = null;
    this._ac = null;
    /** ms do último fim de toque no botão (a guarda de cliques fantasma usa) */
    this.lastEnd = -1e9;
  }

  /** Liga (ou troca) o botão de pausa. Chame de novo se a UI recriar o elemento. */
  attach(button) {
    this.detach();
    if (!button) return;
    this.button = button;
    this._ac = new AbortController();
    const signal = this._ac.signal;
    const active = { passive: false, signal };
    button.addEventListener('touchstart', (e) => this._touchStart(e), active);
    button.addEventListener('touchmove', (e) => this._touchMove(e), active);
    button.addEventListener('touchend', (e) => this._touchEnd(e, false), active);
    button.addEventListener('touchcancel', (e) => this._touchEnd(e, true), active);
    button.addEventListener('pointerdown', (e) => this._mouseDown(e), { signal });
    this._win.addEventListener('pointerup', (e) => this._mouseUp(e), { signal });
    this._win.addEventListener('pointercancel', (e) => { if (e.pointerType === 'mouse') this._clear(); }, { signal });
    const s = button.style;
    s.touchAction = 'none'; s.userSelect = 'none'; s.webkitUserSelect = 'none';
    s.webkitTouchCallout = 'none'; s.webkitTapHighlightColor = 'transparent';
  }

  detach() {
    if (this._ac) this._ac.abort();
    this._ac = null;
    this._clear();
    this.button = null;
  }

  /** O alvo pertence ao botão? (a camada de toque usa para não tratar esse dedo como dedo de jogo) */
  owns(target) {
    const b = this.button;
    return !!b && !!target && (target === b || (typeof target.nodeType === 'number' && b.contains(target)));
  }

  get pressed() { return !!this._pending; }

  _inside(x, y) {
    const r = this.button.getBoundingClientRect(), m = this.slop;
    return x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
  }

  _arm(pending) {
    this._pending = pending;
    if (this.button) this.button.setAttribute('data-pressed', 'true');   // a UI estiliza o estado
  }

  _clear() {
    this._pending = null;
    if (this.button) this.button.removeAttribute('data-pressed');
  }

  _swallow(e) {
    if (e.cancelable) e.preventDefault();   // sem clique de compatibilidade, sem zoom de toque duplo
    e.stopPropagation();                    // o dedo no botão não é dedo de jogo
  }

  _touchStart(e) {
    this._swallow(e);
    if (this._pending) return;              // um toque de pausa por vez
    const t = e.changedTouches[0];
    if (t) this._arm({ id: t.identifier, mouse: false });
  }

  _touchMove(e) {
    this._swallow(e);
    const p = this._pending;
    if (!p || p.mouse) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === p.id && !this._inside(t.clientX, t.clientY)) this._clear();   // saiu: não vale mais
    }
  }

  _touchEnd(e, cancelled) {
    this._swallow(e);
    const p = this._pending;
    if (!p || p.mouse) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== p.id) continue;
      const ok = !cancelled && this._inside(t.clientX, t.clientY);
      this._clear();
      this.lastEnd = now();
      if (ok) this._fire('touch');
      return;
    }
  }

  _mouseDown(e) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    this._arm({ id: 'mouse', mouse: true });
  }

  _mouseUp(e) {
    const p = this._pending;
    if (e.pointerType !== 'mouse' || !p || !p.mouse) return;
    const ok = this._inside(e.clientX, e.clientY);
    this._clear();
    if (ok) this._fire('mouse');
  }
}
