// Seleção de praias: um trilho de cartões-postais por região, a ficha do pico e as condições.
import { h, clear, svg, reducedMotion } from '../dom.js';
import { icon } from '../icons.js';
import { botao, topo, medidor, opcoes, postal, fato } from '../pecas.js';
import { int, nota, sizeRange, sideInfo, BEACH_METERS, BOTTOMS, REGION_SHORT, modeName } from '../formato.js';

export function praias(ctx) {
  const el = h('section.tela.tela--praias', { 'data-tela': 'praias' });
  let regionShown = null;      // aba aberta (estado só da interface)
  let lastSelected = null;
  let rail = null;

  function centerSelected(instant) {
    if (!rail) return;
    const card = rail.querySelector('.cartao.is-sel');
    if (!card) return;
    // pela caixa na tela: offsetLeft/offsetTop mediriam a partir da tela inteira, não do trilho
    const rr = rail.getBoundingClientRect(); const cr = card.getBoundingClientRect();
    if (rail.scrollWidth > rail.clientWidth + 2) rail.scrollLeft += (cr.left + cr.width / 2) - (rr.left + rr.width / 2);
    else if (rail.scrollHeight > rail.clientHeight + 2) rail.scrollTop += (cr.top + cr.height / 2) - (rr.top + rr.height / 2);
    void instant;
  }

  function render(d, info = {}) {
    const beaches = d.beaches || [];
    const sel = beaches.find((b) => b.id === d.selected) || beaches[0];
    if (!sel) { clear(el); return; }
    const selectionChanged = sel.id !== lastSelected;
    if (regionShown == null || info.first || selectionChanged) regionShown = sel.region;
    lastSelected = sel.id;
    const regions = d.regions || [];
    const cond = d.conditions || {};
    const opt = d.options || {};
    clear(el);

    // ── cabeçalho ──
    el.appendChild(topo({
      titulo: 'Praias', onVoltar: () => ctx.act('voltar'),
      lado: d.mode ? h('span.selo', { text: modeName(d.mode) }) : null,
    }));

    // ── regiões + trilho ──
    const tabs = h('div.abas', { role: 'tablist', 'aria-label': 'Regiões' });
    for (const rg of regions) {
      const on = rg.id === regionShown;
      tabs.appendChild(h('button', {
        type: 'button', class: `aba${on ? ' is-sel' : ''}`, role: 'tab', 'aria-selected': on ? 'true' : 'false', 'data-k': `regiao:${rg.id}`,
        onClick: on ? null : () => { regionShown = rg.id; ctx.redraw(); },
      }, h('span.aba__nome', { text: REGION_SHORT[rg.id] || rg.name }), h('span.aba__uf', { text: rg.uf || '' })));
    }
    rail = h('div.trilho', { 'data-rolagem': 'trilho', role: 'list' });
    const region = regions.find((r) => r.id === regionShown);
    for (const b of beaches.filter((x) => x.region === regionShown)) {
      const on = b.id === sel.id;
      rail.appendChild(h('button', {
        type: 'button', class: `cartao${on ? ' is-sel' : ''}`, role: 'listitem', 'aria-pressed': on ? 'true' : 'false', 'data-k': `praia:${b.id}`,
        'aria-label': `${b.name}. ${b.tagline}`,
        onClick: on ? null : () => ctx.act('praia', { id: b.id }),
      },
      postal(b, { format: 'retrato' }),
      h('span.cartao__veu', { 'aria-hidden': 'true' }),
      h('span.cartao__nome', { text: b.short || b.name }),
      h('span.cartao__dif', { 'aria-hidden': 'true' }, ...[1, 2, 3, 4, 5].map((i) => h(i <= b.dif ? 'i.on' : 'i'))),
      on ? h('span.cartao__marca', { 'aria-hidden': 'true', html: icon('check', { size: 16 }) }) : null));
    }
    const lista = h('div.praias__lista', null, tabs,
      region && region.note ? h('p.praias__regiao', { text: region.note }) : null, rail);

    // ── ficha do pico ──
    const side = sideInfo(sel.leftShare);
    const lado = h('span.fato.fato--lado', null,
      h('span.setas', { 'aria-hidden': 'true' },
        h('span', { style: { opacity: String(0.25 + side.left * 0.75) }, html: icon('esquerda', { size: 18 }) }),
        h('span', { style: { opacity: String(0.25 + side.right * 0.75) }, html: icon('direita', { size: 18 }) })),
      h('span', { text: side.text }));
    const meters = h('div.medidores');
    for (const m of BEACH_METERS) meters.appendChild(medidor(m.label, sel[m.key], m.tone));
    const rec = sel.record;
    const ficha = h('div.ficha.ficha--pico', null,
      // faixa do pico: a foto da praia (ou o postal ilustrado) com o nome por cima
      h('div.capa', null,
        postal(sel, { format: 'faixa', hour: cond.hour, cls: 'capa__foto', wide: true }),
        h('span.capa__veu', { 'aria-hidden': 'true' }),
        h('div.capa__txt', null, h('h2.ficha__nome', { text: sel.name }), h('p.ficha__lema', { text: sel.tagline || '' }))),
      h('p.ficha__sobre', { text: sel.about || '' }),
      h('div.ficha__fatos', null, lado, fato('tamanho', sizeRange(sel.heights)), fato('onda', BOTTOMS[sel.bottom] || sel.bottom || '')),
      meters,
      h('div.recorde', null,
        svg(icon('medalha', { size: 20 })),
        rec ? h('span.recorde__txt', null, h('span.recorde__rot', { text: 'Seu recorde' }),
          h('span.recorde__par', null, h('b.recorde__num', { text: int(rec.arcade) }), h('span.recorde__uni', { text: 'pontos' })),
          rec.nota ? h('span.recorde__par', null, h('b.recorde__num', { text: nota(rec.nota) }), h('span.recorde__uni', { text: 'nota' })) : null)
          : h('span.recorde__txt', null, h('span.recorde__rot', { text: 'Sem recorde aqui. A primeira onda já vale.' }))));

    // ── condições ──
    const pick = (key) => (value) => ctx.act('condicao', { key, value });
    const condicoes = h('div.condicoes', null,
      h('h2.secao', { text: 'Condições' }),
      h('div.condicoes__grade', null,
        opt.sizes ? opcoes({ titulo: 'Tamanho', ico: 'tamanho', lista: opt.sizes, valor: cond.size, onPick: pick('size'), k: 'size' }) : null,
        opt.winds ? opcoes({ titulo: 'Vento', ico: 'vento', lista: opt.winds, valor: cond.wind, onPick: pick('wind'), k: 'wind' }) : null,
        opt.tides ? opcoes({ titulo: 'Maré', ico: 'mare', lista: opt.tides, valor: cond.tide, onPick: pick('tide'), k: 'tide' }) : null,
        opt.sides ? opcoes({ titulo: 'Lado da onda', ico: 'onda', lista: opt.sides, valor: cond.side, onPick: pick('side'), k: 'side' }) : null,
        opt.hours ? opcoes({ titulo: 'Horário', ico: 'sol', lista: opt.hours, valor: cond.hour, onPick: pick('hour'), k: 'hour', max: 3, cls: 'grupo--largo' }) : null),
      d.difficulties ? h('div.condicoes__dif', null,
        h('h2.secao', { text: 'Dificuldade' }),
        opcoes({ titulo: 'Ajuda da prancha', lista: d.difficulties, valor: d.difficulty, onPick: (id) => ctx.act('dificuldade', { id }), k: 'dif', max: 4, cls: 'grupo--largo' })) : null);

    const sizeName = (opt.sizes || []).find((s) => s.id === cond.size);
    // No iPhone deitado a ficha ocupa a área visível inteira; o texto longo desce para um quadro próprio logo abaixo
    // (o CSS mostra um ou outro, nunca os dois).
    const sobre = sel.about ? h('p.praias__sobre', { text: sel.about }) : null;
    // a chave de rolagem leva o pico: trocar de praia volta a ficha ao topo; mexer nas condições não tira do lugar
    const detalhe = h('div.praias__detalhe', { 'data-rolagem': `detalhe:${sel.id}` }, ficha, sobre, condicoes);
    const corpo = h('div.praias__corpo', { 'data-rolagem': 'corpo' }, lista, detalhe);
    // Atalho para as condições (só aparece onde elas ficam abaixo da dobra: iPhone deitado).
    const verCondicoes = () => {
      const sc = detalhe.scrollHeight > detalhe.clientHeight + 2 ? detalhe : corpo;
      const top = sc.scrollTop + condicoes.getBoundingClientRect().top - sc.getBoundingClientRect().top - 2;
      if (typeof sc.scrollTo === 'function') sc.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' });
      else sc.scrollTop = top;
    };
    // O SURFAR mora fora das áreas que rolam: fica fixo e não passa por cima de nada.
    const base = h('footer.base.base--praias', null,
      botao({ label: 'Condições', ico: 'vento', k: 'ver-condicoes', cls: 'base__cond', onClick: verCondicoes }),
      botao({ label: 'Surfar', sub: [sel.short || sel.name, sizeName ? sizeName.name.toLowerCase() : ''].filter(Boolean).join(', mar '), kind: 'primario', cls: 'btn--heroi', k: 'surfar', icoEnd: 'avancar', onClick: () => ctx.act('surfar') }));

    el.append(corpo, base);
    if (info.first || selectionChanged || info.local) centerSelected(true);
  }

  return { el, render, resize: () => centerSelected(true) };
}
