// Quiver: quem surfa e com que prancha. As pranchas ficam em pé num rack, na proporção real.
import { h, clear, svg } from '../dom.js';
import { icon } from '../icons.js';
import { topo, barra, perfil } from '../pecas.js';
import { boardSvg, boardBox, surferSvg } from '../figuras.js';
import { BOARD_STATS, SURFER_STATS, STANCES } from '../formato.js';

export function quiver(ctx) {
  const el = h('section.tela.tela--quiver', { 'data-tela': 'quiver' });
  // o que está sendo olhado (pode ser um item bloqueado); a escolha de verdade é do app
  let viewSurfer = null;
  let viewBoard = null;

  function render(d, info = {}) {
    const surfers = d.surfers || [];
    const boards = d.boards || [];
    if (info.first || !surfers.some((s) => s.id === viewSurfer)) viewSurfer = d.surferId;
    if (info.first || !boards.some((b) => b.id === viewBoard)) viewBoard = d.boardId;
    if (!info.local && !info.first) {            // o app confirmou uma troca
      if (info.changed && info.changed.surferId) viewSurfer = d.surferId;
      if (info.changed && info.changed.boardId) viewBoard = d.boardId;
    }
    const s = surfers.find((x) => x.id === viewSurfer) || surfers[0];
    const b = boards.find((x) => x.id === viewBoard) || boards[0];
    const chosenBoard = boards.find((x) => x.id === d.boardId);
    clear(el);
    el.appendChild(topo({ titulo: 'Quiver', onVoltar: () => ctx.act('voltar'), lado: perfil(d.profile) }));

    // ── surfistas ──
    const fila = h('div.fila', { role: 'list' });
    for (const x of surfers) {
      const on = x.id === d.surferId;
      const seen = x.id === viewSurfer;
      fila.appendChild(h('button', {
        type: 'button', class: `fig${on ? ' is-sel' : ''}${seen ? ' is-vista' : ''}${x.locked ? ' is-trancado' : ''}`, role: 'listitem',
        'aria-pressed': on ? 'true' : 'false', 'data-k': `surfista:${x.id}`, 'aria-label': `${x.name}, ${x.style}${x.locked ? ', bloqueado' : ''}`,
        onClick: () => { viewSurfer = x.id; if (x.locked || on) ctx.redraw(); else ctx.act('surfista', { id: x.id }); },
      },
      h('span.fig__arte', { 'aria-hidden': 'true', html: surferSvg(x, { boardColor: chosenBoard ? chosenBoard.colors.deck : undefined, accent: chosenBoard ? chosenBoard.colors.accent : undefined }) }),
      h('span.fig__nome', { text: x.name.split(' ')[0] }),
      x.locked ? svg(icon('cadeado', { size: 16 }), 'fig__cadeado') : null));
    }
    let fichaS = null;
    if (s) {
      const st = STANCES[s.stance] || { name: s.stance, note: '' };
      const bars = h('div.atributos');
      for (const a of SURFER_STATS) bars.appendChild(barra(a.label, s.stats ? s.stats[a.key] : 0));
      fichaS = h('div.ficha', null,
        h('div.ficha__cab', null,
          h('div', null, h('h3.ficha__nome', { text: s.name }), h('p.ficha__lema', { text: s.style })),
          s.id === d.surferId ? h('span.selo.selo--agua', { text: 'Na água' }) : s.locked ? h('span.selo.selo--trancado', null, svg(icon('cadeado', { size: 14 })), 'Bloqueado') : null),
        h('div.ficha__fatos', null,
          h('span.fato', null, svg(icon('pessoa', { size: 18 })), h('span', { text: s.from })),
          h('span.fato', null, svg(icon(s.stance === 'goofy' ? 'esquerda' : 'direita', { size: 18 })), h('span', { text: `${st.name}: ${st.note.toLowerCase()}` }))),
        // bloqueado: o que falta vem primeiro, antes da descrição
        s.locked ? h('p.trava', null, svg(icon('cadeado', { size: 18 })), h('span', { text: s.unlockText || 'Libera com a sua evolução no jogo.' })) : null,
        h('p.ficha__sobre', { text: s.about }),
        bars);
    }

    // ── pranchas ──
    const rack = h('div.rack', { role: 'list' });
    const tallest = Math.max(1, ...boards.map((x) => boardBox(x).h));
    for (const x of boards) {
      const on = x.id === d.boardId;
      const seen = x.id === viewBoard;
      const box = boardBox(x);
      rack.appendChild(h('button', {
        type: 'button', class: `tabua${on ? ' is-sel' : ''}${seen ? ' is-vista' : ''}${x.locked ? ' is-trancado' : ''}`, role: 'listitem',
        'aria-pressed': on ? 'true' : 'false', 'data-k': `prancha:${x.id}`, 'aria-label': `${x.name}, ${x.size}${x.locked ? ', bloqueada' : ''}`,
        onClick: () => { viewBoard = x.id; if (x.locked || on) ctx.redraw(); else ctx.act('prancha', { id: x.id }); },
      },
      h('span.tabua__arte', { 'aria-hidden': 'true', style: { '--h': (box.h / tallest).toFixed(3), '--ar': (box.w / box.h).toFixed(4) }, html: boardSvg(x) }),
      h('span.tabua__nome', { text: x.size }),
      x.locked ? svg(icon('cadeado', { size: 16 }), 'tabua__cadeado') : null));
    }
    let fichaB = null;
    if (b) {
      const bars = h('div.atributos');
      for (const a of BOARD_STATS) bars.appendChild(barra(a.label, b.stats ? b.stats[a.key] : 0));
      fichaB = h('div.ficha', null,
        h('div.ficha__cab', null,
          h('div', null, h('h3.ficha__nome', { text: b.name }), h('p.ficha__lema', { text: b.size })),
          b.id === d.boardId ? h('span.selo.selo--agua', { text: 'No pé' }) : b.locked ? h('span.selo.selo--trancado', null, svg(icon('cadeado', { size: 14 })), 'Bloqueada') : null),
        b.locked ? h('p.trava', null, svg(icon('cadeado', { size: 18 })), h('span', { text: b.unlockText || (b.unlock && b.unlock.level ? `Libera no nível ${b.unlock.level}.` : 'Libera com a sua evolução no jogo.') })) : null,
        h('p.ficha__sobre', { text: b.about }),
        bars);
    }

    el.appendChild(h('div.corpo.quiver', { 'data-rolagem': 'quiver' },
      h('section.quiver__bloco', { 'aria-label': 'Surfista' }, h('h2.secao', { text: 'Surfista' }), fila, fichaS),
      h('section.quiver__bloco', { 'aria-label': 'Prancha' }, h('h2.secao', { text: 'Prancha' }), rack, fichaB)));
  }

  return { el, render };
}
