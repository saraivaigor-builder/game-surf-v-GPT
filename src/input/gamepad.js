// Gamepad padrão (desktop e, no iOS, controles MFi/DualSense/Xbox): analógico esquerdo ou
// direcional = direção na tela; A (e X) = ação; Start = pausa.
// O controle só é lido enquanto houver um conectado, num requestAnimationFrame próprio — assim o
// Start funciona mesmo com a simulação parada no menu de pausa.
import { shape } from './schemes/common.js';

const BTN_A = 0, BTN_X = 2, BTN_START = 9, DPAD_UP = 12, DPAD_DOWN = 13, DPAD_LEFT = 14, DPAD_RIGHT = 15;
const pressed = (pad, i) => !!(pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5));

export class GamepadInput {
  /**
   * @param {object} o
   * @param {(source:'gamepad') => void} o.onPause
   * @param {(kind:'start'|'end') => void} [o.onActivity]
   * @param {Window} [o.win]
   */
  constructor(o) {
    this._o = o;
    const win = this._win = o.win || window;
    this._nav = win.navigator;
    this.x = 0; this.y = 0; this.action = false; this.connected = false;
    this._start = false; this._stale = false; this._raf = 0; this._lastPoll = -1e12;
    this._ac = new AbortController();
    this._tick = this._tick.bind(this);
    if (!this._nav || typeof this._nav.getGamepads !== 'function') return;
    win.addEventListener('gamepadconnected', () => this._wake(), { signal: this._ac.signal });
    win.addEventListener('gamepaddisconnected', () => this._poll(), { signal: this._ac.signal });
    this._poll();
    if (this.connected) this._wake();
  }

  destroy() { this._ac.abort(); this._win.cancelAnimationFrame(this._raf); this._raf = 0; }

  _wake() { if (!this._raf) this._raf = this._win.requestAnimationFrame(this._tick); }

  _tick() {
    this._raf = 0;
    this._poll();
    if (this.connected) this._wake();
  }

  _pad() {
    let list;
    try { list = this._nav.getGamepads(); } catch { return null; }   // bloqueado por política da página
    if (!list) return null;
    let any = null;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || !p.connected) continue;
      if (p.mapping === 'standard') return p;
      any = any || p;
    }
    return any;
  }

  _poll() {
    this._lastPoll = this._win.performance.now();
    const pad = this._pad();
    this.connected = !!pad;
    if (!pad) { this.x = 0; this.y = 0; this.action = false; this._start = false; return; }
    let x = pad.axes[0] || 0, y = -(pad.axes[1] || 0);            // eixo Y do controle cresce para baixo
    const dx = (pressed(pad, DPAD_RIGHT) ? 1 : 0) - (pressed(pad, DPAD_LEFT) ? 1 : 0);
    const dy = (pressed(pad, DPAD_UP) ? 1 : 0) - (pressed(pad, DPAD_DOWN) ? 1 : 0);
    if (dx || dy) { const n = dx && dy ? Math.SQRT1_2 : 1; x = dx * n; y = dy * n; }
    this.x = x; this.y = y;
    const action = pressed(pad, BTN_A) || pressed(pad, BTN_X);
    if (action && !this.action && this._o.onActivity) this._o.onActivity('start');
    this.action = action;
    const start = pressed(pad, BTN_START);
    if (start && !this._start) this._o.onPause('gamepad');
    this._start = start;
  }

  /** Analógico segurado através de uma decolagem/pouso só volta a valer depois de passar pelo centro. */
  /** O controle está comandando agora? Botão de ação apertado ou direcional fora da zona morta. */
  isActive(settings) {
    if (!this.connected) return false;
    return this.action || Math.hypot(this.x, this.y) > settings.padDeadZone;
  }

  markStale() { this._stale = true; }
  clearStale() { this._stale = false; }

  /**
   * @param {{side:number, air?:boolean}} env
   * @param {{padDeadZone:number, curve:number, invertY:boolean}} settings
   * @param {{x:number, y:number, action:boolean}} out
   */
  read(env, settings, out) {
    out.x = 0; out.y = 0; out.action = false;
    if (!this.connected) return out;
    if (this._win.performance.now() - this._lastPoll > 12) this._poll();   // rAF atrasado: lê agora
    out.action = this.action;
    const d = Math.hypot(this.x, this.y);
    if (this._stale) {
      if (d > 0.3) return out;
      this._stale = false;
    }
    const m = shape(Math.min(1, d), settings.padDeadZone, settings.curve);
    if (m === 0) return out;
    out.x = env.side * (this.x / d) * m;
    out.y = (settings.invertY && !env.air ? -1 : 1) * (this.y / d) * m;   // inverter vale na água; no ar, para baixo é sempre o flip
    return out;
  }
}
