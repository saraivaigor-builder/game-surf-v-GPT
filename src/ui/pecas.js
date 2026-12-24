// Peças reutilizadas pelas telas. Cada botão recebe o próprio listener de click (nada delegado).
import { h, svg } from './dom.js';
import { icon } from './icons.js';
import { int } from './formato.js';
import { postcardSvg } from './postal.js';

/**
 * Botão de texto.
 * @param {{label:string, sub?:string, kind?:'primario'|'secundario'|'fantasma'|'perigo', ico?:string, icoEnd?:string,
 *          onClick?:Function, k?:string, aria?:string, disabled?:boolean, cls?:string}} o
 */
export function botao(o) {
  const b = h('button', {
    type: 'button', class: `btn btn--${o.kind || 'secundario'}${o.cls ? ' ' + o.cls : ''}`,
    'data-k': o.k || null, 'aria-label': o.aria || null, 'aria-disabled': o.disabled ? 'true' : null,
    onClick: o.disabled ? null : o.onClick,
  },
  h('span.btn__fundo', { 'aria-hidden': 'true' }),
  o.ico ? svg(icon(o.ico), 'btn__ico') : null,
  h('span.btn__txt', null, h('span.btn__rotulo', { text: o.label }), o.sub ? h('span.btn__sub', { text: o.sub }) : null),
  o.icoEnd ? svg(icon(o.icoEnd), 'btn__ico btn__ico--fim') : null);
  return b;
}

/** Botão só com ícone: sempre com aria-label. */
export function botaoIcone(o) {
  return h('button', { type: 'button', class: `btn-ico${o.cls ? ' ' + o.cls : ''}`, 'aria-label': o.aria, 'data-k': o.k || null, onClick: o.onClick },
    svg(icon(o.ico)), o.label ? h('span.btn-ico__rot', { text: o.label }) : null);
}

/** Cabeçalho padrão das telas internas. */
export function topo({ titulo, onVoltar, lado, sub }) {
  return h('header.topo', null,
    onVoltar ? botaoIcone({ ico: 'voltar', aria: 'Voltar', onClick: onVoltar, k: 'voltar', cls: 'topo__voltar' }) : null,
    h('div.topo__titulos', null, h('h1.topo__titulo', { text: titulo }), sub ? h('p.topo__sub', { text: sub }) : null),
    lado ? h('div.topo__lado', null, lado) : null);
}

/** Medidor de 1 a 5 em cinco marcas. */
export function medidor(label, value, tone) {
  const v = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  const pips = h('span.med__pips', { 'aria-hidden': 'true' });
  for (let i = 1; i <= 5; i++) pips.appendChild(h(i <= v ? 'i.on' : 'i'));
  return h(`div.med${tone ? '.med--' + tone : ''}`, { role: 'img', 'aria-label': `${label}: ${v} de 5` }, h('span.med__rot', { text: label }), pips);
}

/** Barra de atributo de 0 a 1. */
export function barra(label, value, tone) {
  const v = Math.max(0, Math.min(1, Number(value) || 0));
  const pct = Math.round(v * 100);
  return h(`div.atr${tone ? '.atr--' + tone : ''}`, { role: 'img', 'aria-label': `${label}: ${pct} de 100` },
    h('span.atr__rot', { text: label }),
    h('span.atr__trilho', { 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${v.toFixed(3)})` } })),
    h('span.atr__val', { text: String(pct), 'aria-hidden': 'true' }));
}

/**
 * Grupo de opções excludentes (rádio) em botões grandes.
 * @param {{titulo:string, ico?:string, lista:Array<{id:string,name:string,note?:string,disabled?:boolean}>, valor:string,
 *          onPick:(id:string)=>void, k:string, nota?:boolean, cls?:string}} o
 */
export function opcoes(o) {
  const chips = h('div.chips', { 'data-n': String(Math.min(o.lista.length, o.max || 4)) });
  let note = '';
  for (const it of o.lista) {
    const sel = it.id === o.valor;
    if (sel && it.note) note = it.note;
    chips.appendChild(h('button', {
      type: 'button', class: `chip${sel ? ' is-sel' : ''}`, role: 'radio', 'aria-checked': sel ? 'true' : 'false',
      'aria-disabled': it.disabled ? 'true' : null, 'data-k': `${o.k}:${it.id}`,
      onClick: it.disabled || sel ? null : () => o.onPick(it.id),
    }, h('span', { text: it.name })));
  }
  return h(`div.grupo${o.cls ? '.' + o.cls : ''}`, { role: 'radiogroup', 'aria-label': o.titulo },
    h('div.grupo__rot', null, o.ico ? svg(icon(o.ico, { size: 18 })) : null, h('span', { text: o.titulo })),
    chips,
    o.nota === false ? null : h('p.grupo__nota', { text: note || '\u00a0' }));
}

/** Nível, título e barra de XP do jogador. */
export function perfil(profile) {
  if (!profile) return null;
  const span = Math.max(1, (profile.xpNext || 0) - (profile.xpPrev || 0));
  const f = Math.max(0, Math.min(1, ((profile.xp || 0) - (profile.xpPrev || 0)) / span));
  return h('div.perfil', { role: 'img', 'aria-label': `Nível ${profile.level}, ${profile.title}. ${int(profile.xp)} de ${int(profile.xpNext)} XP` },
    h('span.perfil__nivel', { text: String(profile.level) }),
    h('span.perfil__txt', null,
      h('span.perfil__titulo', { text: profile.title || '' }),
      h('span.perfil__barra', null, h('i', { style: { transform: `scaleX(${f.toFixed(3)})` } }))));
}

/** Ilustração do pico: a captura 3D que o app mandou (thumb) ou o cartão-postal procedural. */
// Só existe pedido de foto para praia que chega com `thumb`: sem ele, nenhum <img> é criado e nada vai à rede.
// O app só manda `thumb` de praia que tem os dois arquivos (<id>.jpg e <id>@2x.jpg, lista em src/data/thumbs.js),
// então nenhum dos dois endereços pedidos aqui dá 404; o tratamento de erro abaixo é só defesa.
// Fotos de praia já carregadas ou que falharam, para não piscar nem pedir de novo a cada redesenho.
const FOTO_OK = new Set();
const FOTO_RUIM = new Set();
const FOTO_SEM_2X = new Set();
const twoX = (url) => (/@2x\.\w+$/.test(url) ? url : url.replace(/\.(\w+)$/, '@2x.$1'));

export function postal(beach, o = {}) {
  const box = h(`div.postal__arte${o.format === 'faixa' ? '.postal__arte--faixa' : ''}${o.cls ? '.' + o.cls : ''}`, { 'aria-hidden': 'true' });
  if (!beach) return box;
  // O postal ilustrado é a reserva: aparece enquanto a foto carrega e fica se ela faltar.
  box.innerHTML = postcardSvg(beach, { hour: o.hour, format: o.format });
  const url = typeof beach.thumb === 'string' ? beach.thumb : '';
  if (!url || FOTO_RUIM.has(url)) return box;
  const img = h('img.postal__foto', { alt: '', decoding: 'async', draggable: 'false' });
  // Peças largas (faixas) pedem a versão @2x em tela de alta densidade; cartões pequenos ficam na de 640 px.
  const big = o.wide && !FOTO_SEM_2X.has(url) ? (beach.thumb2x || twoX(url)) : '';
  // `tem-foto` no quadro: o postal ilustrado sai de cena (em quadro largo a foto não cobre o quadro inteiro)
  if (FOTO_OK.has(url)) { img.classList.add('is-pronta', 'is-ja'); box.classList.add('tem-foto', 'is-ja'); }
  img.addEventListener('load', () => { FOTO_OK.add(url); img.classList.add('is-pronta'); box.classList.add('tem-foto'); });
  img.addEventListener('error', () => {
    if (img.hasAttribute('srcset')) { FOTO_SEM_2X.add(url); img.removeAttribute('srcset'); img.src = url; return; }   // sem @2x: tenta a normal
    FOTO_RUIM.add(url); img.remove(); box.classList.remove('tem-foto', 'is-ja');
  });
  if (big && big !== url) img.srcset = `${url} 1x, ${big} 2x`;
  img.src = url;
  box.appendChild(img);
  return box;
}

/** Par ícone + texto curto (condições, fatos do pico). */
export function fato(ico, text, cls) {
  return h(`span.fato${cls ? '.' + cls : ''}`, null, svg(icon(ico, { size: 18 })), h('span', { text }));
}

/** Estrelas de uma lição (0–3). */
export function estrelas(n, max = 3) {
  const box = h('span.estrelas', { role: 'img', 'aria-label': `${n} de ${max} estrelas` });
  for (let i = 1; i <= max; i++) box.appendChild(svg(icon('estrela', { size: 18 }), i <= n ? 'on' : ''));
  return box;
}
