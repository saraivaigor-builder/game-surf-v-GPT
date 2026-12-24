// Comando de pausa. Existe UM caminho de toque: o MESMO dedo começa e termina dentro da forma
// visível do botão, sem ter andado mais que uma folga pequena.
//
// Por que a pausa fantasma é impossível aqui, e não apenas improvável:
//  1. Este arquivo não escuta 'click'. Clique sintético de webview, clique atrasado, clique num
//     alvo errado: nenhum deles tem para onde ir.
//  2. Quem decide é a POSIÇÃO do dedo, nunca o alvo do evento. O alvo engana: o Chromium "corrige"
//     o toque para o elemento clicável mais próximo e entrega ao botão o touchstart de um dedo que
//     encostou até 10–15 px fora dele (QA-39). Por isso o ponto de contato é conferido contra a
//     forma visível do botão (caixa de borda e cantos arredondados), sem folga nenhuma.
//  3. Dedo entregue ao botão mas nascido fora da forma é dedo de JOGO: volta para a camada de toque
//     e dirige a prancha como qualquer outro. Não pausa nem se vier a passar por cima do botão.
//  4. Os listeners de toque ficam NO BOTÃO. Pela especificação de Touch Events, todos os eventos
//     de um dedo vão para o elemento onde ele encostou: um arrasto que nasce na área de jogo e
//     passa por cima do botão nunca entrega evento algum aqui. E um identificador que a camada de
//     toque já segue (dedo que está na tela controlando a prancha) nunca arma a pausa.
//  5. No fim do toque a posição é conferida de novo, contra a forma medida no início (o estado
//     "apertado" pode encolher o botão): terminou fora, não pausa. Saiu da forma ou andou mais que
//     a folga no meio do caminho: o toque é descartado de vez, mesmo que volte.
//  6. touchcancel descarta. blur, resize, visibilitychange não passam por aqui.
// Os outros caminhos (Esc/P no teclado, Start no gamepad) são tão intencionais quanto: ficam em
// keyboard.js e gamepad.js e chegam ao mesmo evento 'pause' do gerenciador.
import { now } from './touch.js';

const CORNERS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];
/** Sinais (x, y) que levam de cada canto da caixa para dentro dela, na ordem de CORNERS. */
const INWARD = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
const len = (v, ref) => { const n = parseFloat(v); return n > 0 ? (/%\s*$/.test(v) ? n * ref / 100 : n) : 0; };

/**
 * Forma visível do elemento agora: caixa de borda e raios dos quatro cantos, em px de tela.
 * Lê o layout (getBoundingClientRect + estilo computado): só é chamada quando um toque nasce no
 * botão de pausa, nunca nos eventos dos dedos de jogo.
 * @returns {{l:number, t:number, r:number, b:number, rx:number[], ry:number[]}}
 */
export function visibleBox(el) {
  const r = el.getBoundingClientRect();
  const w = r.right - r.left, h = r.bottom - r.top;
  const box = { l: r.left, t: r.top, r: r.right, b: r.bottom, rx: [0, 0, 0, 0], ry: [0, 0, 0, 0] };
  const view = el.ownerDocument && el.ownerDocument.defaultView;
  const cs = view && view.getComputedStyle ? view.getComputedStyle(el) : null;
  if (!cs || !(w > 0) || !(h > 0)) return box;
  const { rx, ry } = box;
  for (let i = 0; i < 4; i++) {
    const p = String(cs[CORNERS[i]] || '').trim().split(/\s+/);
    rx[i] = len(p[0], w); ry[i] = len(p[1] || p[0], h);
  }
  // CSS: raios vizinhos que somam mais que o lado encolhem todos na mesma proporção.
  const k = Math.min(1, w / (rx[0] + rx[1] || 1), w / (rx[3] + rx[2] || 1), h / (ry[0] + ry[3] || 1), h / (ry[1] + ry[2] || 1));
  if (k < 1) for (let i = 0; i < 4; i++) { rx[i] *= k; ry[i] *= k; }
  return box;
}

/** O ponto está dentro da forma? Borda de baixo e da direita ficam de fora (o pixel x pertence a [x, x+1)). */
export function hitBox(box, x, y) {
  if (!(x >= box.l && x < box.r && y >= box.t && y < box.b)) return false;
  for (let i = 0; i < 4; i++) {
    const rx = box.rx[i], ry = box.ry[i];
    if (!(rx > 0) || !(ry > 0)) continue;
    const sx = INWARD[i][0], sy = INWARD[i][1];
    // distância do ponto ao centro do arco, positiva na direção do canto
    const dx = ((sx > 0 ? box.l : box.r) + sx * rx - x) * sx;
    const dy = ((sy > 0 ? box.t : box.b) + sy * ry - y) * sy;
    if (dx > 0 && dy > 0 && (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) return false;   // no canto, fora do arco
  }
  return true;
}

export class PauseCommand {
  /**
   * @param {(source:'touch'|'mouse') => void} fire
   * @param {object} [o]
   * @param {number} [o.slop] quanto o dedo pode andar, em px, entre encostar e soltar (padrão 10)
   * @param {(id:number|string) => boolean} [o.isGameFinger] o identificador já é um dedo de jogo?
   * @param {(kind:'start'|'move'|'end'|'cancel', e:TouchEvent, list?:Touch[]) => void} [o.stray] recebe os
   *        toques que o navegador entregou ao botão mas que nasceram fora dele (são dedos de jogo)
   * @param {Window} [o.win]
   */
  constructor(fire, o = {}) {
    this._fire = fire;
    this._win = o.win || window;
    this.slop = o.slop ?? 10;
    this._isGameFinger = o.isGameFinger || null;
    this._strayTo = o.stray || null;
    /** @type {HTMLElement|null} */
    this.button = null;
    this._pending = null;
    this._ac = null;
    /** ms do último fim de toque no botão (a guarda de cliques fantasma usa) */
    this.lastEnd = -1e9;
    /** toques entregues ao botão que nasceram fora da forma visível (diagnóstico) */
    this.strays = 0;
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
    this._win.addEventListener('pointermove', (e) => this._mouseMove(e), { passive: true, signal });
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

  /** O alvo pertence ao botão? (a guarda de cliques usa: clique no botão nunca chega a ninguém) */
  owns(target) {
    const b = this.button;
    return !!b && !!target && (target === b || (typeof target.nodeType === 'number' && b.contains(target)));
  }

  get pressed() { return !!this._pending; }

  /** O toque armado continua valendo neste ponto? Dentro da forma medida no início e dentro da folga. */
  _holds(p, x, y) {
    const dx = x - p.x0, dy = y - p.y0;
    return dx * dx + dy * dy <= this.slop * this.slop && hitBox(p.box, x, y);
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
    e.stopPropagation();                    // quem entrega o dedo ao jogo, quando é o caso, é _stray
  }

  _stray(kind, e, list) { if (this._strayTo) this._strayTo(kind, e, list); }

  _touchStart(e) {
    this._swallow(e);
    const list = e.changedTouches;
    const box = visibleBox(this.button);    // antes de armar: o estado "apertado" pode encolher o botão
    let stray = null;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!hitBox(box, t.clientX, t.clientY)) { (stray = stray || []).push(t); continue; }   // nasceu fora: é do jogo
      if (this._pending) continue;                                                  // um toque de pausa por vez
      if (this._isGameFinger && this._isGameFinger(t.identifier)) continue;         // dedo de jogo nunca pausa
      this._arm({ id: t.identifier, mouse: false, x0: t.clientX, y0: t.clientY, box });
    }
    if (stray) { this.strays += stray.length; this._stray('start', e, stray); }
  }

  _touchMove(e) {
    this._swallow(e);
    const p = this._pending;
    if (p && !p.mouse) {
      const list = e.changedTouches;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t.identifier === p.id && !this._holds(p, t.clientX, t.clientY)) this._clear();   // saiu ou andou demais: não vale mais
      }
    }
    this._stray('move', e);
  }

  _touchEnd(e, cancelled) {
    this._swallow(e);
    const p = this._pending;
    let ok = false;
    if (p && !p.mouse) {
      const list = e.changedTouches;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (t.identifier !== p.id) continue;
        ok = !cancelled && this._holds(p, t.clientX, t.clientY);
        this._clear();
        this.lastEnd = now();
        break;
      }
    }
    this._stray(cancelled ? 'cancel' : 'end', e);
    if (ok) this._fire('touch');
  }

  _mouseDown(e) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    if (this._pending) return;
    const box = visibleBox(this.button);
    if (hitBox(box, e.clientX, e.clientY)) this._arm({ id: 'mouse', mouse: true, x0: e.clientX, y0: e.clientY, box });
  }

  _mouseMove(e) {
    const p = this._pending;
    if (!p || !p.mouse || e.pointerType !== 'mouse') return;
    if (!this._holds(p, e.clientX, e.clientY)) this._clear();
  }

  _mouseUp(e) {
    const p = this._pending;
    if (e.pointerType !== 'mouse' || !p || !p.mouse) return;
    const ok = this._holds(p, e.clientX, e.clientY);
    this._clear();
    if (ok) this._fire('mouse');
  }
}
