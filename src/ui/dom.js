// Utilidades de DOM da interface. Sem framework: elementos reais, um listener por botão.

/**
 * Cria um elemento.
 * @param {string} tag  'div', 'button.btn.btn--primario', 'span#id.classe'
 * @param {object|null} [props]  atributos; chaves especiais: text, html, on{Evento}, dataset, style (objeto)
 * @param {...(Node|string|number|null|false|undefined|Array)} kids
 */
export function h(tag, props, ...kids) {
  const parts = tag.split('.');
  const head = parts[0].split('#');
  const el = document.createElement(head[0] || 'div');
  if (head[1]) el.id = head[1];
  if (parts.length > 1) el.className = parts.slice(1).join(' ');
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;          // só para SVG gerado pela própria interface
      else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style') { for (const n in v) { if (n.startsWith('--')) el.style.setProperty(n, v[n]); else el.style[n] = v[n]; } }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, kids);
  return el;
}

export function append(el, kids) {
  for (const kid of kids) {
    if (kid == null || kid === false || kid === '') continue;
    if (Array.isArray(kid)) append(el, kid);
    else el.appendChild(typeof kid === 'object' ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Invólucro para SVG em string (ícone, logo, ilustração) gerado pela própria interface. */
export function svg(markup, cls) {
  const span = document.createElement('span');
  span.className = cls ? `svg ${cls}` : 'svg';
  span.innerHTML = markup;
  return span;
}

/** Liga/desliga uma classe só quando muda (evita invalidar estilo à toa). */
export function toggle(el, cls, on) {
  if (el.classList.contains(cls) !== !!on) el.classList.toggle(cls, !!on);
}

/** Esconde de verdade: display none + inert. */
export function setHidden(el, hidden) {
  if (hidden) { el.hidden = true; el.setAttribute('inert', ''); } else { el.hidden = false; el.removeAttribute('inert'); }
}

/** Movimento reduzido pedido pelo sistema (consulta pontual, sem listener global). */
export function reducedMotion() {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/**
 * Guarda e devolve rolagem e foco de uma árvore que vai ser redesenhada.
 * Os elementos precisam de data-rolagem="chave" (rolagem) e data-k="chave" (foco).
 */
export function keepState(root) {
  const scroll = [];
  root.querySelectorAll('[data-rolagem]').forEach((el) => scroll.push([el.dataset.rolagem, el.scrollTop, el.scrollLeft]));
  const active = root.ownerDocument.activeElement;
  const focusKey = active && root.contains(active) ? active.dataset.k : null;
  return () => {
    for (const [key, top, left] of scroll) {
      const el = root.querySelector(`[data-rolagem="${key}"]`);
      if (el) { el.scrollTop = top; el.scrollLeft = left; }
    }
    if (focusKey) {
      const el = root.querySelector(`[data-k="${CSS.escape(focusKey)}"]`);
      if (el) el.focus({ preventScroll: true });
    }
  };
}
