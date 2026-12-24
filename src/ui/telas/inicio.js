// Início: o oceano ao fundo, a praia da vez e um botão dominante. Um toque e está na água.
import { h, clear, svg } from '../dom.js';
import { icon } from '../icons.js';
import { logoSvg } from '../brand.js';
import { botao, botaoIcone, perfil, postal, fato } from '../pecas.js';
import { boardSvg } from '../figuras.js';
import { place } from '../formato.js';
import { REGIONS, SIZES, WINDS, TIDES, HOURS } from '../../data/beaches.js';

const nameOf = (list, id) => (list.find((x) => x.id === id) || {}).name || '';

export function inicio(ctx) {
  const el = h('section.tela.tela--inicio', { 'data-tela': 'inicio' });

  function modo(to, ico, label, sub, tone) {
    return h('button', { type: 'button', class: `modo${tone ? ' modo--' + tone : ''}`, 'data-k': `ir:${to}`, onClick: () => ctx.act('ir', { to }) },
      svg(icon(ico), 'modo__ico'), h('span.modo__rot', { text: label }), h('span.modo__sub', { text: sub || '\u00a0' }));
  }

  return {
    el,
    render(d) {
      clear(el);
      const b = d.beach || {};
      const c = d.conditions || {};
      const region = REGIONS.find((r) => r.id === b.region);
      const daily = d.daily;
      const champ = d.champ;

      const top = h('header.inicio__topo', null,
        svg(logoSvg({ title: 'Maré Alta' }), 'inicio__logo'),
        h('div.inicio__conta', null, perfil(d.profile),
          botaoIcone({ ico: 'ajustes', aria: 'Ajustes', label: 'Ajustes', k: 'ir:ajustes', cls: 'btn-ico--rot', onClick: () => ctx.act('ir', { to: 'ajustes' }) })));

      const pico = h('div.inicio__pico', null,
        h('p.inicio__regiao', { text: [b.place, region ? region.name : ''].filter(Boolean).join(', ') }),
        h('h1.inicio__nome', { text: b.name || '' }),
        h('p.inicio__lema', { text: b.tagline || '' }),
        h('div.inicio__cond', null,
          c.size ? fato('tamanho', nameOf(SIZES, c.size)) : null,
          c.wind ? fato('vento', nameOf(WINDS, c.wind)) : null,
          c.tide ? fato('mare', nameOf(TIDES, c.tide)) : null,
          c.hour ? fato('sol', nameOf(HOURS, c.hour)) : null));

      const surfar = botao({ label: 'Surfar', kind: 'primario', cls: 'btn--heroi inicio__surfar', k: 'surfar', icoEnd: 'avancar', onClick: () => ctx.act('surfar') });

      const atalhos = h('div.inicio__atalhos', null,
        h('button.atalho', { type: 'button', 'data-k': 'ir:praias', onClick: () => ctx.act('ir', { to: 'praias' }) },
          postal(b, { format: 'paisagem', hour: c.hour, cls: 'atalho__arte' }),
          h('span.atalho__txt', null, h('span.atalho__rot', { text: 'Praias' }), h('span.atalho__sub', { text: 'Trocar pico e condições' }))),
        h('button.atalho', { type: 'button', 'data-k': 'ir:quiver', onClick: () => ctx.act('ir', { to: 'quiver' }) },
          h('span.atalho__arte.atalho__arte--prancha', { 'aria-hidden': 'true', html: d.board ? boardSvg(d.board) : '' }),
          h('span.atalho__txt', null, h('span.atalho__rot', { text: 'Quiver' }),
            h('span.atalho__sub', { text: [d.surfer ? d.surfer.name.split(' ')[0] : '', d.board ? d.board.name : ''].filter(Boolean).join(' com ') }))));

      const stage = champ && champ.stages ? champ.stages[champ.stageIndex] : null;
      const modos = h('nav.inicio__modos', { 'aria-label': 'Modos de jogo' },
        modo('desafio', 'alvo', 'Desafio', daily ? (daily.done ? 'Feito hoje' : daily.streak > 0 ? (daily.streak === 1 ? '1 dia seguido' : `${daily.streak} dias seguidos`) : 'Novo hoje') : '', daily && !daily.done ? 'sol' : ''),
        // temporada encerrada: o atalho convida para a próxima, em vez de repetir "Etapa 6"
        modo('campeonato', 'trofeu', 'Campeonato', champ && champ.done ? 'Nova temporada' : stage ? `Etapa ${champ.stageIndex + 1}` : (champ && champ.ranking ? place((champ.ranking.find((r) => r.me) || {}).pos || 1) : '')),
        modo('bateria', 'cronometro', 'Bateria', 'Valem duas ondas'),
        modo('treino', 'treino', 'Treino', 'Lições'),
        modo('recordes', 'medalha', 'Recordes', 'Melhores ondas'));

      el.appendChild(top);
      el.appendChild(h('div.inicio__baixo', null, h('div.inicio__heroi', null, pico, surfar), h('div.inicio__menu', null, atalhos, modos)));
    },
  };
}
