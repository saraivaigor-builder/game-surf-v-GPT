// Ciclo de vida da página. O que cada evento do navegador pode e não pode fazer:
//
//   visibilitychange → oculto, pagehide, freeze   ⇒ 'freeze' (congela em silêncio, sem menu)
//   visibilitychange → visível, pageshow, resume  ⇒ 'thaw'   (retoma sozinho)
//   resize, orientationchange, visualViewport     ⇒ 'layout' (recalcular tamanhos; a partida segue)
//   blur                                          ⇒ solta teclas e mouse; nada além disso
//   focus                                         ⇒ nada
//   toque, clique ou tecla com a página visível   ⇒ 'thaw', se estava congelado (ver "gesto" abaixo)
//
// Nenhum deles emite pausa. Navegadores internos (Instagram, WhatsApp) disparam blur no meio de um
// toque e resize quando a barra de endereço some: tratar isso como pausa foi o defeito da versão anterior.

export class Lifecycle {
  /**
   * @param {object} o
   * @param {(reason:string) => void} o.onFreeze
   * @param {(reason:string) => void} o.onThaw
   * @param {(info:{width:number, height:number, landscape:boolean, rotated:boolean, reason:string}) => void} o.onLayout
   *        rotated: a orientação mudou de verdade (as coordenadas dos dedos na tela saltam)
   * @param {() => void} o.onBlur
   * @param {Window} [o.win] @param {Document} [o.doc]
   */
  constructor(o) {
    this._o = o;
    const win = this._win = o.win || window;
    const doc = this._doc = o.doc || document;
    this.frozen = false;
    this._ac = new AbortController();
    this._timers = [];
    this._sig = this._signature();
    this._landscape = this._size().landscape;
    this._angle0 = this._angle();
    const signal = this._ac.signal;

    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'hidden') this._freeze('visibilitychange'); else this._thaw('visibilitychange');
    }, { signal });
    win.addEventListener('pagehide', () => this._freeze('pagehide'), { signal });
    win.addEventListener('pageshow', () => { if (doc.visibilityState !== 'hidden') this._thaw('pageshow'); }, { signal });
    doc.addEventListener('freeze', () => this._freeze('freeze'), { signal });
    doc.addEventListener('resume', () => { if (doc.visibilityState !== 'hidden') this._thaw('resume'); }, { signal });

    // "gesto" (QA-14): nem todo 'pagehide' ou 'freeze' vem com o par de volta ('pageshow'/'resume') — o iOS
    // manda 'pagehide' ao abrir a troca de apps e, se a pessoa desiste, às vezes não manda mais nada. O jogo
    // ficaria congelado para sempre, sem menu e sem resposta. Um gesto do jogador com a página visível prova
    // que ela está na frente: descongela ali mesmo. Na fase de captura, antes de qualquer outro ouvinte: o
    // toque que acorda já encontra os comandos acordados. É um 'thaw' como os outros — o app volta pela
    // contagem — e nunca uma pausa.
    const wake = () => { if (this.frozen && doc.visibilityState !== 'hidden') this._thaw('gesto'); };
    for (const type of ['pointerdown', 'touchstart', 'keydown']) win.addEventListener(type, wake, { signal, capture: true, passive: true });

    win.addEventListener('blur', () => this._o.onBlur(), { signal });

    win.addEventListener('resize', () => this._layout('resize', false), { signal });
    win.addEventListener('orientationchange', () => this._layout('orientationchange', true), { signal });
    if (win.visualViewport) win.visualViewport.addEventListener('resize', () => this._layout('viewport', false), { signal });
    const so = win.screen && win.screen.orientation;
    if (so && so.addEventListener) so.addEventListener('change', () => this._layout('orientation', true), { signal });

    if (doc.visibilityState === 'hidden') this.frozen = true;   // nasceu em aba oculta
  }

  destroy() {
    this._ac.abort();
    for (const t of this._timers) clearTimeout(t);
    this._timers.length = 0;
  }

  _freeze(reason) {
    if (this.frozen) return;
    this.frozen = true;
    this._o.onFreeze(reason);
  }

  _thaw(reason) {
    if (!this.frozen) return;
    this.frozen = false;
    this._o.onThaw(reason);
  }

  _size() {
    const win = this._win, vv = win.visualViewport;
    const width = Math.round(vv ? vv.width : win.innerWidth);
    const height = Math.round(vv ? vv.height : win.innerHeight);
    return { width, height, landscape: width > height };
  }

  _angle() {
    const win = this._win;
    return win.screen && win.screen.orientation ? win.screen.orientation.angle : (win.orientation || 0);
  }

  _signature() {
    const win = this._win, s = this._size();
    return `${s.width}x${s.height}@${win.innerWidth}x${win.innerHeight}/${this._angle()}`;
  }

  _layout(reason, force) {
    this._emitIfChanged(reason, force);
    // O iOS entrega orientationchange antes de atualizar innerWidth/innerHeight: confere de novo.
    for (const t of this._timers) clearTimeout(t);
    this._timers = [120, 400].map((ms) => setTimeout(() => this._emitIfChanged(reason, false), ms));
  }

  _emitIfChanged(reason, force) {
    const sig = this._signature();
    if (!force && sig === this._sig) return;
    this._sig = sig;
    const size = this._size(), angle = this._angle();
    const rotated = size.landscape !== this._landscape || angle !== this._angle0;
    this._landscape = size.landscape; this._angle0 = angle;
    this._o.onLayout({ ...size, rotated, reason });
  }
}
