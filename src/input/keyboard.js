// Teclado (desktop). Setas ou WASD = direção na tela (como o esquema Direção); Espaço = ação;
// Shift = curva suave; Esc ou P = pausa. Usa event.code: vale a posição física da tecla.
const DIRS = {
  ArrowLeft: 0, KeyA: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowUp: 2, KeyW: 2,
  ArrowDown: 3, KeyS: 3,
};
const ACTION = 'Space';
const SOFT = { ShiftLeft: 1, ShiftRight: 1 };
const PAUSE = { Escape: 1, KeyP: 1 };

function typing(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable === true;
}

export class Keyboard {
  /**
   * @param {object} o
   * @param {(source:'keyboard') => void} o.onPause
   * @param {() => boolean} o.isEnabled com a partida ativa as teclas do jogo não rolam a página
   * @param {(kind:'start'|'end') => void} [o.onActivity]
   * @param {Window} [o.win]
   */
  constructor(o) {
    this._o = o;
    this.down = new Set();
    this._stale = new Set();
    this._ac = new AbortController();
    const win = o.win || window;
    win.addEventListener('keydown', (e) => this._keyDown(e), { signal: this._ac.signal });
    win.addEventListener('keyup', (e) => this._keyUp(e), { signal: this._ac.signal });
  }

  destroy() { this._ac.abort(); this.clear(); }

  _keyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    const code = e.code;
    if (PAUSE[code]) {
      if (!e.repeat) this._o.onPause('keyboard');
      e.preventDefault();
      return;
    }
    if (!(code in DIRS) && code !== ACTION && !SOFT[code]) return;
    if (this._o.isEnabled() && !SOFT[code]) e.preventDefault();   // seta e espaço não rolam a página
    if (!e.repeat) {
      this.down.add(code);
      if (this._o.onActivity) this._o.onActivity('start');
    }
  }

  _keyUp(e) {
    this.down.delete(e.code);
    this._stale.delete(e.code);
  }

  /** Há tecla de direção ou de ação apertada agora? (Shift sozinho não é comando.) Não aloca. */
  get active() {
    for (const code of this.down) if (code === ACTION || code in DIRS) return true;
    return false;
  }

  /** Perdeu o foco: o keyup pode nunca chegar. */
  clear() { this.down.clear(); this._stale.clear(); }

  clearStale() { this._stale.clear(); }

  /** Teclas de direção seguradas através de uma decolagem/pouso só voltam a valer depois de soltas. */
  markStale() { for (const code of this.down) if (code in DIRS) this._stale.add(code); }

  /**
   * @param {{side:number}} env
   * @param {{keySoft:number, invertY:boolean}} settings
   * @param {{x:number, y:number, action:boolean}} out
   */
  read(env, settings, out) {
    let l = 0, r = 0, u = 0, d = 0, soft = false, action = false;
    for (const code of this.down) {
      if (code === ACTION) action = true;
      else if (SOFT[code]) soft = true;
      else if (!this._stale.has(code)) {
        const k = DIRS[code];
        if (k === 0) l = 1; else if (k === 1) r = 1; else if (k === 2) u = 1; else d = 1;
      }
    }
    let x = r - l, y = u - d;
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    const m = soft ? settings.keySoft : 1;
    out.x = env.side * x * m;
    out.y = y * m;
    out.action = action;
    return out;
  }
}
