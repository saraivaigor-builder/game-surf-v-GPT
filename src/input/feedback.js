// Retorno visual mínimo do toque: um anel fino no centro flutuante e um ponto no dedo de direção,
// um anel pequeno no dedo de ação. Camada própria com pointer-events: none — não recebe toque,
// não cobre a onda (traço de 1,5 px, baixa opacidade) e pode ser desligada (settings.feedback).
// Só mexe em transform e opacity: nada de layout no caminho do toque.

const BASE = 'position:absolute;left:0;top:0;border-radius:50%;pointer-events:none;opacity:0;' +
  'will-change:transform,opacity;transition:opacity 120ms linear;box-sizing:border-box;';

function el(doc, css) {
  const d = doc.createElement('div');
  d.style.cssText = BASE + css;
  return d;
}

export class TouchFeedback {
  /** @param {{ parent?: HTMLElement, zIndex?: number, doc?: Document }} [o] */
  constructor(o = {}) {
    const doc = o.doc || document;
    const layer = this.layer = doc.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('data-input-feedback', '');
    layer.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;' +
      `contain:strict;z-index:${o.zIndex ?? 5};`;
    this.ring = el(doc, 'border:1.5px solid rgba(255,255,255,.30);box-shadow:0 0 0 1px rgba(0,30,50,.10);');
    this.dot = el(doc, 'width:18px;height:18px;margin:-9px 0 0 -9px;background:rgba(255,255,255,.62);box-shadow:0 0 0 1px rgba(0,30,50,.18);');
    this.act = el(doc, 'width:46px;height:46px;margin:-23px 0 0 -23px;border:2px solid rgba(255,214,102,.72);');
    layer.append(this.ring, this.dot, this.act);
    (o.parent || doc.body).appendChild(layer);
    this._ringSize = 0;
    this.visible = true;
  }

  destroy() { this.layer.remove(); }

  setVisible(v) {
    this.visible = !!v;
    this.layer.style.display = this.visible ? '' : 'none';
  }

  /**
   * @param {import('./schemes/common.js').Finger[]} fingers
   * @param {'stick'|'track'|'dot'} kind estilo pedido pelo esquema
   * @param {number} radius raio do comando máximo (px)
   */
  render(fingers, kind, radius) {
    if (!this.visible) return;
    let steer = null, action = null;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      if (f.dormant) continue;
      if (f.role === 'steer' && !steer) steer = f; else if (f.role === 'action' && !action) action = f;
    }
    if (steer) {
      this.dot.style.transform = `translate3d(${steer.x}px,${steer.y}px,0)`;
      this.dot.style.opacity = '1';
      if (kind === 'dot') this.ring.style.opacity = '0';
      else {
        const size = Math.round(radius * 2);
        if (size !== this._ringSize) {
          this._ringSize = size;
          this.ring.style.width = this.ring.style.height = `${size}px`;
          this.ring.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
        }
        this.ring.style.transform = `translate3d(${steer.x0}px,${steer.y0}px,0)`;
        this.ring.style.opacity = '1';
      }
    } else {
      this.dot.style.opacity = '0';
      this.ring.style.opacity = '0';
    }
    if (action) {
      this.act.style.transform = `translate3d(${action.x}px,${action.y}px,0)`;
      this.act.style.opacity = '1';
    } else this.act.style.opacity = '0';
  }
}
