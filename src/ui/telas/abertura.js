// Telas de entrada: carregando e abertura.
import { h, clear, svg } from '../dom.js';
import { logoSvg } from '../brand.js';

export function carregando() {
  const el = h('section.tela.tela--carregando', { 'data-tela': 'carregando', 'aria-label': 'Carregando' });
  let fill = null;
  let bar = null;
  let tip = null;
  let lastTip = null;
  function build() {
    clear(el);
    fill = h('i');
    bar = h('div.carga__barra', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Carregando o mar' }, fill);
    tip = h('p.carga__dica');
    el.appendChild(h('div.carga', null, svg(logoSvg({ layout: 'empilhado' }), 'carga__marca'), bar, tip));
  }
  return {
    el,
    render(d) {
      if (!fill) build();
      // O app também usa esta tela para dizer que o aparelho não abriu os gráficos.
      const failed = !!d.error;
      if (failed !== el.classList.contains('is-erro')) {
        el.classList.toggle('is-erro', failed);
        bar.hidden = failed;
        tip.setAttribute('role', failed ? 'alert' : 'status');
      }
      if (failed) { if (d.error !== lastTip) { lastTip = d.error; tip.textContent = d.error; } return; }
      const p = Math.max(0, Math.min(1, Number(d.progress) || 0));
      fill.style.transform = `scaleX(${p.toFixed(3)})`;
      bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      const text = d.tip || '';
      if (text !== lastTip) { lastTip = text; tip.textContent = text; }
    },
  };
}

export function abertura(ctx) {
  const el = h('section.tela.tela--abertura', { 'data-tela': 'abertura' });
  return {
    el,
    render(d) {
      clear(el);
      el.appendChild(h('button.abertura', { type: 'button', 'data-k': 'abrir', 'aria-label': 'Maré Alta. Toque para entrar na água', onClick: () => ctx.act('abrir') },
        svg(logoSvg({ layout: 'empilhado', title: '' }), 'abertura__marca'),
        h('span.abertura__lema', { text: 'A série está entrando.' }),
        h('span.abertura__cta', null, h('span', { text: 'Toque para entrar na água' })),
        d.version ? h('span.abertura__versao', { text: `Versão ${d.version}` }) : null));
    },
  };
}
