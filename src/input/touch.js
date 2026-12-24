// Camada de toque. Regras que impedem a "pausa fantasma" da versão anterior:
//  - Touch Events com listeners NÃO passivos e preventDefault() em tudo que nasce na superfície:
//    sem cliques de compatibilidade, sem rolagem, sem zoom, sem menu de contexto.
//  - Nenhum setPointerCapture. Nenhum listener de 'click'. Pointer Events só para o mouse.
//  - Cada dedo é seguido pelo identificador do Touch; o papel (direção/ação) é dado no contato e
//    não muda mais, mesmo que os dedos se cruzem.
//  - touchcancel solta aquele dedo e mais nada. Esta camada não sabe o que é pausa.
//  - Autocorreção: todo evento de toque traz a lista de dedos realmente na tela (e.touches); dedo
//    rastreado que sumiu de lá sem touchend é solto na hora. Um dedo preso dura no máximo até o
//    próximo toque.
/** @typedef {import('./schemes/common.js').Finger} Finger */

export const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class TouchLayer {
  /**
   * @param {HTMLElement} surface elemento dedicado ao jogo (canvas ou div sem menus dentro)
   * @param {object} o
   * @param {(x:number, y:number, fingers:Finger[], mouseButton:number) => 'steer'|'action'|'extra'} o.roleFor
   * @param {{down:(f:Finger)=>void, move:(f:Finger)=>void, up:(f:Finger, cancelled:boolean)=>void}} o.hooks
   * @param {(target:EventTarget|null) => boolean} [o.ignoreTarget] alvos que não são do jogo (botão de pausa)
   * @param {(kind:'start'|'end', device:'touch'|'mouse') => void} [o.onActivity]
   * @param {() => void} [o.onChange] depois de qualquer mudança (para o retorno visual)
   * @param {Window} [o.win]
   */
  constructor(surface, o) {
    this.surface = surface;
    /** @type {Finger[]} */
    this.fingers = [];
    this.counts = { start: 0, move: 0, end: 0, cancel: 0, stale: 0 };
    this.lastEnd = -1e12;
    this._o = o;
    this._ac = new AbortController();
    const win = o.win || window;
    const signal = this._ac.signal;
    const active = { passive: false, signal };
    surface.addEventListener('touchstart', (e) => this._touchStart(e), active);
    surface.addEventListener('touchmove', (e) => this._touchMove(e), active);
    surface.addEventListener('touchend', (e) => this._touchEnd(e, false), active);
    surface.addEventListener('touchcancel', (e) => this._touchEnd(e, true), active);
    // Mouse (desktop). Toques também geram pointer events, com pointerType 'touch': ignorados.
    surface.addEventListener('pointerdown', (e) => this._mouseDown(e), { signal });
    win.addEventListener('pointermove', (e) => this._mouseMove(e), { passive: true, signal });
    win.addEventListener('pointerup', (e) => this._mouseUp(e), { signal });
    win.addEventListener('pointercancel', (e) => this._mouseUp(e), { signal });
  }

  destroy() { this._ac.abort(); this.fingers.length = 0; }

  // ───────────────────────── estado ─────────────────────────

  _find(id) {
    const list = this.fingers;
    for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  _ignored(target) { return !!(this._o.ignoreTarget && this._o.ignoreTarget(target)); }

  _add(id, touch, x, y, button) {
    const t = now();
    /** @type {Finger} */
    const f = {
      id, touch, role: this._o.roleFor(x, y, this.fingers, button),
      x, y, x0: x, y0: y, sx: x, sy: y, t0: t, t,
      mode: '', dormant: false, stale: false, rebase: false, axes: null,
    };
    this.fingers.push(f);
    this._o.hooks.down(f);
    return f;
  }

  _drop(f, cancelled) {
    const i = this.fingers.indexOf(f);
    if (i < 0) return;
    this.fingers.splice(i, 1);
    this._o.hooks.up(f, cancelled);
  }

  _moveTo(f, x, y) {
    if (f.rebase) {                        // o viewport mudou no meio do arrasto: preserva o vetor
      f.x0 += x - f.x; f.y0 += y - f.y; f.rebase = false;
    }
    f.x = x; f.y = y; f.t = now();
    if (f.dormant) {                       // deu sinal de vida: o gesto recomeça daqui
      f.dormant = false; f.stale = false; f.mode = ''; f.t0 = f.t; f.sx = x; f.sy = y;
      this._o.hooks.down(f);
      return;
    }
    this._o.hooks.move(f);
  }

  /** Solta dedos rastreados que não estão mais na tela (touchend perdido pelo navegador). */
  _reconcile(e) {
    const live = e.touches, changed = e.changedTouches;
    if (!live) return;
    for (let i = this.fingers.length - 1; i >= 0; i--) {
      const f = this.fingers[i];
      if (!f.touch) continue;
      let found = false;
      for (let j = 0; j < live.length && !found; j++) found = live[j].identifier === f.id;
      for (let j = 0; changed && j < changed.length && !found; j++) found = changed[j].identifier === f.id;
      if (!found) { this._drop(f, true); this.counts.stale++; }
    }
  }

  _changed() { if (this._o.onChange) this._o.onChange(); }

  // ───────────────────────── toque ─────────────────────────

  /** `foreign`: toques entregues a outro elemento e devolvidos para cá (ver foreign()). */
  _touchStart(e, list = e.changedTouches, foreign = false) {
    if (e.cancelable) e.preventDefault();
    this._reconcile(e);
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!foreign && this._ignored(t.target)) continue;
      const old = this._find(t.identifier);
      if (old) this._drop(old, true);      // identificador reaproveitado sem touchend
      this._add(t.identifier, true, t.clientX, t.clientY, -1);
      this.counts.start++;
    }
    if (this._o.onActivity) this._o.onActivity('start', 'touch');
    this._changed();
  }

  _touchMove(e) {
    if (e.cancelable) e.preventDefault();
    const list = e.changedTouches;
    for (let i = 0; i < list.length; i++) {
      const f = this._find(list[i].identifier);
      if (!f) continue;
      this._moveTo(f, list[i].clientX, list[i].clientY);
      this.counts.move++;
    }
    this._reconcile(e);
    this._changed();
  }

  _touchEnd(e, cancelled) {
    if (e.cancelable) e.preventDefault();
    const list = e.changedTouches;
    let any = false;
    for (let i = 0; i < list.length; i++) {
      const f = this._find(list[i].identifier);
      if (!f) continue;
      if (!cancelled) { f.x = list[i].clientX; f.y = list[i].clientY; }
      f.t = now();
      this._drop(f, cancelled);
      this.counts[cancelled ? 'cancel' : 'end']++;
      any = true;
    }
    this._reconcile(e);
    if (any) this.lastEnd = now();
    if (any && !cancelled && this._o.onActivity) this._o.onActivity('end', 'touch');
    this._changed();
  }

  /** O identificador é de um dedo que esta camada está seguindo? */
  has(id) { return !!this._find(id); }

  /**
   * Toques que o navegador entregou a OUTRO elemento mas que são do jogo. O Chromium "corrige" o alvo
   * do toque para o elemento clicável mais próximo: um dedo que encosta a poucos px do botão de pausa
   * tem todos os seus eventos entregues ao botão. O botão confere a posição, vê que o dedo nasceu
   * fora dele e devolve o evento para cá: daqui em diante é um dedo de jogo como qualquer outro.
   * @param {'start'|'move'|'end'|'cancel'} kind
   * @param {TouchEvent} e o evento original (traz e.touches, a lista de dedos realmente na tela)
   * @param {ArrayLike<Touch>} [list] no 'start', só os toques que são do jogo
   */
  foreign(kind, e, list) {
    if (kind === 'start') this._touchStart(e, list || e.changedTouches, true);
    else if (kind === 'move') this._touchMove(e);
    else this._touchEnd(e, kind === 'cancel');
  }

  // ───────────────────────── mouse ─────────────────────────
  // Botão esquerdo = dedo de direção; botão direito = ação. pointerdown só dispara na passagem de
  // "nenhum botão" para "algum botão"; o segundo botão chega como pointermove com `buttons` mudado.

  _mouseDown(e) {
    if (e.pointerType !== 'mouse' || this._ignored(e.target)) return;
    if (e.cancelable) e.preventDefault();
    this._mouseSync(e, true);
    if (this._o.onActivity) this._o.onActivity('start', 'mouse');
    this._changed();
  }

  _mouseMove(e) {
    if (e.pointerType !== 'mouse') return;
    if (!this._find('mouse') && !this._find('mouse2')) return;
    this._mouseSync(e, false);
    this._changed();
  }

  _mouseUp(e) {
    if (e.pointerType !== 'mouse') return;
    const had = this.releaseMouse(e.type === 'pointercancel');
    if (had && e.type === 'pointerup' && this._o.onActivity) this._o.onActivity('end', 'mouse');
    if (had) this._changed();
  }

  _mouseSync(e, allowNew) {
    const want = [(e.buttons & 1) !== 0, (e.buttons & 2) !== 0];
    const ids = ['mouse', 'mouse2'];
    const dragging = !!(this._find('mouse') || this._find('mouse2'));
    for (let b = 0; b < 2; b++) {
      const f = this._find(ids[b]);
      if (f && !want[b]) this._drop(f, false);                       // botão solto (talvez fora da janela)
      else if (f) this._moveTo(f, e.clientX, e.clientY);
      else if (want[b] && (allowNew || dragging)) this._add(ids[b], false, e.clientX, e.clientY, b === 0 ? 0 : 2);
    }
  }

  // ───────────────────────── comandos do gerenciador ─────────────────────────

  /** Solta os "dedos" do mouse (pointerup pode se perder quando a janela perde o foco). */
  releaseMouse(cancelled = true) {
    let had = false;
    for (const id of ['mouse', 'mouse2']) { const f = this._find(id); if (f) { this._drop(f, cancelled); had = true; } }
    return had;
  }

  /** Solta tudo (só na destruição ou a pedido explícito). */
  releaseAll() {
    while (this.fingers.length) this._drop(this.fingers[this.fingers.length - 1], true);
    this._changed();
  }

  /** O gesto recomeça do ponto onde cada dedo está. `stale` marca dedos segurados através da mudança. */
  recenter(stale = false) {
    for (const f of this.fingers) { f.x0 = f.x; f.y0 = f.y; if (stale) f.stale = true; }
    this._changed();
  }

  /** Dedos passam a ser ignorados até se mexerem (app voltou do segundo plano, reset forçado). */
  setDormant() {
    for (const f of this.fingers) f.dormant = true;
    this._changed();
  }

  /** A tela girou: as coordenadas saltam, então o próximo movimento reancora o centro (vetor preservado). */
  markRebase() { for (const f of this.fingers) f.rebase = true; }
}
