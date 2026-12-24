// Telas dos modos: treino, bateria, campeonato, desafio do dia e recordes.
import { h, clear, svg, reducedMotion } from '../dom.js';
import { icon, tipIcon } from '../icons.js';
import { botao, topo, postal, fato, estrelas } from '../pecas.js';
import { int, dec, nota, place, quanto, heatRead, beachName, optionName } from '../formato.js';
import { BEACH_BY_ID, SIZES, WINDS, TIDES, HOURS } from '../../data/beaches.js';

const beachOf = (b) => (b && typeof b === 'object' ? b : BEACH_BY_ID[b] || null);
const nameOfBeach = (b) => { const o = beachOf(b); return o ? o.name : beachName(b); };

// ───────────────────────────── treino ─────────────────────────────

export function treino(ctx) {
  const el = h('section.tela.tela--treino', { 'data-tela': 'treino' });
  return {
    el,
    render(d) {
      const lessons = d.lessons || [];
      const done = lessons.filter((l) => l.done).length;
      clear(el);
      el.appendChild(topo({ titulo: 'Treino', onVoltar: () => ctx.act('voltar'), sub: lessons.length ? `${done} de ${lessons.length} lições feitas` : null }));
      const list = h('ol.licoes');
      lessons.forEach((l, i) => {
        list.appendChild(h('li', null, h('button', {
          type: 'button', class: `licao${l.done ? ' is-feita' : ''}`, 'data-k': `licao:${l.id}`, onClick: () => ctx.act('licao', { id: l.id }),
        },
        h('span.licao__num', { 'aria-hidden': 'true' }, l.done ? svg(icon('check', { size: 20 })) : String(i + 1)),
        h('span.licao__txt', null, h('span.licao__titulo', { text: l.title }), h('span.licao__sub', { text: l.text })),
        h('span.licao__fim', null, estrelas(l.stars || 0), svg(icon('avancar', { size: 20 }), 'licao__seta')))));
      });
      el.appendChild(h('div.corpo.treino', { 'data-rolagem': 'treino' },
        lessons.length ? list : h('p.vazio', { text: 'As lições aparecem aqui assim que o mar carregar.' })));
    },
  };
}

// ───────────────────────────── bateria ─────────────────────────────

function placarBateria(heat) {
  const rows = [{ ...heat.me, me: true }, ...(heat.rivals || [])].sort((a, b) => (a.pos && b.pos ? a.pos - b.pos : b.total - a.total));
  const table = h('div.placar', { role: 'table', 'aria-label': 'Placar da bateria' });
  table.appendChild(h('div.placar__cab', { role: 'row' },
    h('span.sr', { role: 'columnheader', text: 'Posição' }), h('span', { role: 'columnheader', text: 'Surfista' }),
    h('span', { role: 'columnheader', text: 'Duas melhores' }), h('span', { role: 'columnheader', text: 'Soma' })));
  rows.forEach((r, i) => {
    const best = r.best || [];
    table.appendChild(h(`div.placar__lin${r.me ? '.is-eu' : ''}`, { role: 'row' },
      h('span.placar__pos', { role: 'cell', text: place(r.pos || i + 1) }),
      h('span.placar__nome', { role: 'cell' }, h('span.placar__quem', { text: r.name }), r.me ? h('span.selo.selo--agua', { text: 'Você' }) : null),
      h('span.placar__ondas', { role: 'cell', text: `${nota(best[0] || 0)} + ${nota(best[1] || 0)}` }),
      h('b.placar__total', { role: 'cell', text: nota(r.total || 0) })));
  });
  return table;
}

// O que a tela diz em cada situação da bateria: número grande, frase e (às vezes) uma linha a mais.
// O estado vem de `heatRead` (que lê `ahead`, `need`, `canTurn`, `needSum` do app); a frase é da tela, porque o
// número grande e a legenda são lidos juntos ("6,58 é a nota que você precisa para virar").
function chamadaBateria(heat, r) {
  const rival = r.rival || 'um rival';
  switch (r.estado) {
    case 'venceu': return [place(r.pos), 'Você venceu a bateria.'];
    case 'avancou': return [place(r.pos), 'Você avançou.'];
    case 'eliminado': return [place(r.pos), 'Não foi desta vez. A próxima bateria é sua.', r.missing > 0 ? `Faltaram ${nota(r.missing)} na soma.` : ''];
    case 'fim': return [place(r.pos), 'Bateria encerrada.'];
    case 'inicio': return [nota(0), 'A primeira onda abre a bateria.'];
    case 'frente': return [place(r.pos), 'Você está na frente. Segure a posição.'];
    case 'zona': return [place(r.pos), 'Você está classificando. Segure a posição.'];
    case 'empate': return r.need != null
      ? [nota(r.need), `é a nota que desempata. Você e ${rival} têm a mesma soma.`]
      : [place(r.pos), `Empate com ${rival} na soma.${r.ganha ? ' Você leva pela melhor onda.' : ''}`];
    case 'atras': return [nota(r.need), 'é a nota que você precisa para virar.'];
    default: return r.needSum != null
      ? [nota(r.needSum), 'é quanto as suas duas próximas ondas precisam somar. Uma só não vira.']
      : [place(r.pos), 'Não dá mais para virar esta bateria. Feche com a sua melhor onda.'];
  }
}

export function bateria(ctx) {
  const el = h('section.tela.tela--bateria', { 'data-tela': 'bateria' });
  return {
    el,
    render(d) {
      const heat = d.heat || {};
      const me = heat.me || { waves: [] };
      const r = heatRead(heat);
      clear(el);
      el.appendChild(h('header.topo.topo--simples', null, h('div.topo__titulos', null,
        h('h1.topo__titulo', { text: heat.finished ? 'Fim da bateria' : 'Bateria' }), h('p.topo__sub', { text: heat.title || '' }))));

      // Situação: uma etiqueta com palavra e cor (na frente, classificando, empate, atrás, sem virada) e, na última
      // onda, a etiqueta "Última onda" ao lado. A cor nunca é a única pista: a palavra está sempre lá.
      const [num, txt, extra] = chamadaBateria(heat, r);
      const left = r.left;
      const selos = h('p.chamada__selos', null,
        h(`span.selo.selo--${r.tom}`, { text: r.rotulo }),
        r.ultima ? h('span.selo.selo--ultima', null, svg(icon('cronometro', { size: 16 })), h('span', { text: 'Última onda' })) : null);
      // "Restam 5 ondas de 5." e a regra, em dois trechos: na tela mais baixa (320 px deitado) a regra sai, o cabeçalho
      // do placar já a diz ("Duas melhores").
      const sub = heat.finished ? (extra ? h('p.chamada__sub', { text: extra }) : null)
        : h('p.chamada__sub', null,
          h('span', { text: `${left === 1 ? 'Resta 1 onda' : `Restam ${quanto(left, 'onda')}`} de ${heat.wavesTotal || left}.` }),
          h('span.chamada__regra', { text: ' Valem as duas melhores.' }));
      const chamada = h(`div.chamada.chamada--${r.tom}`, { 'data-estado': r.estado, 'data-ultima': r.ultima ? '1' : null },
        h('div.chamada__cab', null, h('p.chamada__num', { text: num }), selos),
        h('p.chamada__txt', { text: txt }), sub);

      const minhas = h('div.ondas', { role: 'img', 'aria-label': `Suas ondas: ${(me.waves || []).map((v) => nota(v)).join(', ') || 'nenhuma ainda'}` });
      const total = heat.wavesTotal || (me.waves || []).length;
      const counted = [...(me.waves || [])].sort((a, b) => b - a).slice(0, 2);
      const next = heat.finished ? -1 : (me.waves || []).length;      // a onda que vem agora
      for (let i = 0; i < total; i++) {
        const v = (me.waves || [])[i];
        const idx = v != null ? counted.indexOf(v) : -1;
        if (idx >= 0) counted[idx] = null;      // cada nota conta uma vez só
        minhas.appendChild(h(`span.ondas__item${v == null ? '.is-vazia' : idx >= 0 ? '.is-vale' : ''}${i === next ? '.is-agora' : ''}`, null,
          h('span.ondas__n', { text: `Onda ${i + 1}` }), h('b', { text: v != null ? nota(v) : '–' })));
      }
      el.appendChild(h('div.corpo.bateria', { 'data-rolagem': 'bateria' }, chamada, minhas, placarBateria(heat)));
      el.appendChild(h('footer.base.base--dupla', null,
        heat.finished
          // Bateria encerrada: o contrato só prevê `sair`; é ele que leva de volta ao app.
          ? botao({ label: 'Continuar', kind: 'primario', cls: 'btn--heroi', k: 'sair', icoEnd: 'avancar', onClick: () => ctx.act('sair') })
          : botao({ label: 'Próxima onda', kind: 'primario', cls: 'btn--heroi', k: 'proxima-onda', icoEnd: 'avancar', onClick: () => ctx.act('proxima-onda') }),
        heat.finished ? null : botao({ label: 'Sair da bateria', kind: 'fantasma', ico: 'sair', k: 'sair', onClick: () => ctx.act('sair') })));
    },
  };
}

// ───────────────────────────── campeonato ─────────────────────────────

// Fim de temporada: a colocação final em número grande, o que a temporada rendeu e, no rodapé, o botão que abre
// a temporada seguinte (a mesma ação `disputar`: o app cria a temporada nova e já entra na primeira bateria).
function fechoTemporada(c, stages, ranking) {
  const mine = ranking.find((r) => r.me) || {};
  const pos = c.myPos || mine.pos || 0;
  const feitas = stages.filter((s) => s.done && s.placing != null);
  const melhor = feitas.reduce((m, s) => (!m || s.placing < m.placing ? s : m), null);
  const vitorias = feitas.filter((s) => s.placing === 1).length;
  const podios = feitas.filter((s) => s.placing <= 3).length;
  const tom = pos === 1 ? 'sol' : pos >= 2 && pos <= 3 ? 'agua' : 'espuma';
  const frase = pos === 1 ? 'O título do Circuito Brasileiro é seu.'
    : pos >= 2 && pos <= 3 ? 'Você fechou a temporada no pódio.'
      : pos ? 'é a sua posição final no Circuito Brasileiro.' : 'Circuito completo.';
  const ganho = (valor, rotulo, cls, onde) => h(`li.ganho${cls ? '.' + cls : ''}`, null,
    h('b', { text: valor }), h('span', { text: rotulo }), onde ? h('span.ganho__onde', { text: onde }) : null);
  return h(`div.fecho.fecho--${tom}`, { 'data-pos': pos ? String(pos) : null },
    h('p.fecho__rot', null, svg(icon('trofeu', { size: 18 })), h('span', { text: 'Temporada encerrada' })),
    h('div.fecho__linha', null,
      pos ? h('p.fecho__num', { text: place(pos) }) : null,
      h('h2.fecho__txt', { text: frase })),
    h('ul.fecho__ganhos', { 'aria-label': 'O que a temporada rendeu' },
      ganho(int(mine.points || 0), (mine.points || 0) === 1 ? 'ponto no ranking' : 'pontos no ranking', 'ganho--sol'),
      melhor ? ganho(place(melhor.placing), 'melhor etapa', null, melhor.name) : null,
      // o que houve de melhor: vitórias; sem vitória, pódios; sem pódio, as etapas disputadas (nunca um "0" de consolo)
      vitorias > 0 ? ganho(String(vitorias), vitorias === 1 ? 'etapa vencida' : 'etapas vencidas', 'ganho--agua')
        : podios > 0 ? ganho(String(podios), podios === 1 ? 'pódio em etapa' : 'pódios em etapas', 'ganho--agua')
          : ganho(String(feitas.length), feitas.length === 1 ? 'etapa disputada' : 'etapas disputadas'),
      // XP somado na temporada: só aparece se o app mandar (`champ.xpEarned`)
      c.xpEarned > 0 ? ganho(`+${int(c.xpEarned)}`, 'XP na temporada') : null));
}

export function campeonato(ctx) {
  const el = h('section.tela.tela--campeonato', { 'data-tela': 'campeonato' });
  return {
    el,
    render(d, info = {}) {
      const c = d.champ || {};
      const stages = c.stages || [];
      const ranking = c.ranking || [];
      const cur = stages[c.stageIndex];
      const over = c.done === true || !cur;
      clear(el);
      el.classList.toggle('tela--fecho', over);
      el.appendChild(topo({ titulo: 'Campeonato', onVoltar: () => ctx.act('voltar'), sub: c.season != null ? `Circuito Brasileiro, temporada ${c.season}` : null }));

      // As etapas são uma sequência de verdade: numeradas.
      const etapas = h('ol.etapas');
      stages.forEach((s, i) => {
        const atual = !over && i === c.stageIndex;
        etapas.appendChild(h(`li.etapa${s.done ? '.is-feita' : ''}${atual ? '.is-atual' : ''}`, { 'aria-current': atual ? 'step' : null },
          h('span.etapa__num', { 'aria-hidden': 'true', text: String(i + 1) }),
          h('span.etapa__txt', null, h('span.etapa__nome', { text: s.name }), h('span.etapa__lugar', { text: s.place || nameOfBeach(s.beachId) })),
          s.done ? h('span.etapa__res', null, h('b', { text: place(s.placing) }), h('span', { text: `${int(s.points)} pts` }))
            : atual ? h('span.selo.selo--coral', { text: 'Agora' }) : h('span.etapa__res.etapa__res--vazio', { text: 'A disputar' })));
      });

      const tabela = h('div.ranking', { role: 'table', 'aria-label': over ? 'Classificação final' : 'Classificação' });
      ranking.forEach((r) => tabela.appendChild(h(`div.ranking__lin${r.me ? '.is-eu' : ''}`, { role: 'row' },
        h('span.ranking__pos', { role: 'cell', text: place(r.pos) }),
        h('span.ranking__nome', { role: 'cell' }, h('span.placar__quem', { text: r.name }), r.me ? h('span.selo.selo--agua', { text: 'Você' }) : null),
        h('b.ranking__pts', { role: 'cell', text: int(r.points) }))));

      const beach = cur ? beachOf(cur.beachId) : null;
      const fecho = over ? fechoTemporada(c, stages, ranking) : null;
      const proxima = over ? null
        : h('div.proxima', null,
          beach ? postal(beach, { format: 'faixa', cls: 'proxima__arte', wide: true }) : null,
          h('div.proxima__txt', null,
            h('p.proxima__rot', { text: `Etapa ${c.stageIndex + 1} de ${stages.length}` }),
            h('h2.proxima__nome', { text: cur.name }),
            h('p.proxima__lugar', { text: cur.place || '' })));

      // Temporada em curso: a etapa e a lista de etapas, depois a classificação. Encerrada: o fecho, a classificação
      // final e só então as etapas (em pé, o que importa vem primeiro; deitado, a classificação fica na coluna ao lado).
      el.appendChild(over
        ? h('div.corpo.campeonato', { 'data-rolagem': 'campeonato' },
          h('div.campeonato__col.campeonato__col--fecho', null, fecho),
          h('div.campeonato__col.campeonato__col--final', null, h('h2.secao', { text: 'Classificação final' }), tabela),
          h('div.campeonato__col.campeonato__col--etapas', null, h('h2.secao', { text: 'Etapas' }), etapas))
        : h('div.corpo.campeonato', { 'data-rolagem': 'campeonato' },
          h('div.campeonato__col', null, proxima, h('h2.secao', { text: 'Etapas' }), etapas),
          h('div.campeonato__col', null, h('h2.secao', { text: 'Classificação' }), tabela)));
      // Temporada encerrada: o botão principal abre a próxima (o app já sabe: `disputar` com a temporada fechada
      // cria a seguinte e entra na primeira bateria). Sem ele o modo morria aqui.
      const primeira = stages[0];
      el.appendChild(h('footer.base', null, over
        ? botao({
          label: 'Próxima temporada', sub: [c.season != null ? `Temporada ${c.season + 1}` : '', primeira ? primeira.name : ''].filter(Boolean).join(': ') || null,
          kind: 'primario', cls: 'btn--heroi', k: 'disputar', icoEnd: 'avancar', onClick: () => ctx.act('disputar'),
        })
        : botao({ label: 'Disputar', sub: c.nextRound || null, kind: 'primario', cls: 'btn--heroi', k: 'disputar', icoEnd: 'avancar', onClick: () => ctx.act('disputar') })));

      if (fecho && info.first && !reducedMotion()) {
        const num = fecho.querySelector('.fecho__num');
        if (num && typeof num.animate === 'function') {
          num.animate([{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 420, delay: 120, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'backwards' });
        }
      }
    },
  };
}

// ───────────────────────────── desafio do dia ─────────────────────────────

function unidade(n, unit) {
  n = Number(n) || 0;
  if (unit === 's') return `${dec(n, 1)} s`;
  if (unit === '°') return `${Math.round(n)}°`;
  if (!unit || unit === 'nota') return nota(n);
  return `${Number.isInteger(n) ? int(n) : dec(n, 1)} ${unit}`;
}

export function desafio(ctx) {
  const el = h('section.tela.tela--desafio', { 'data-tela': 'desafio' });
  return {
    el,
    render(d) {
      const day = d.daily || {};
      const beach = beachOf(day.beach);
      const c = day.conditions || {};
      const goal = day.goal || {};
      const f = goal.target > 0 ? Math.max(0, Math.min(1, (day.best || 0) / goal.target)) : 0;
      clear(el);
      el.appendChild(topo({
        titulo: 'Desafio do dia', onVoltar: () => ctx.act('voltar'), sub: day.dateText || null,
        lado: day.streak > 0 ? h('span.selo.selo--sol', null, svg(icon('fogo', { size: 16 })), day.streak === 1 ? '1 dia seguido' : `${int(day.streak)} dias seguidos`) : null,
      }));
      el.appendChild(h('div.corpo.desafio', { 'data-rolagem': 'desafio' },
        beach ? h('div.desafio__pico', null, postal(beach, { format: 'faixa', hour: c.hour, cls: 'desafio__arte', wide: true }),
          h('div.desafio__picotxt', null, h('h2.ficha__nome', { text: beach.name }),
            h('div.ficha__fatos', null,
              c.size ? fato('tamanho', optionName(SIZES, c.size)) : null, c.wind ? fato('vento', optionName(WINDS, c.wind)) : null,
              c.tide ? fato('mare', optionName(TIDES, c.tide)) : null, c.hour ? fato('sol', optionName(HOURS, c.hour)) : null))) : null,
        h(`div.meta${day.done ? '.is-feita' : ''}`, null,
          h('p.meta__rot', null, svg(icon(day.done ? 'check' : 'alvo', { size: 20 })), h('span', { text: day.done ? 'Cumprido hoje' : 'A meta de hoje' })),
          h('p.meta__txt', { text: goal.text || '' }),
          goal.target != null ? h('div.meta__prog', null,
            h('span.meta__barra', { 'aria-hidden': 'true' }, h('i', { style: { transform: `scaleX(${f.toFixed(3)})` } })),
            h('span.meta__nums', null, h('span', null, 'Seu melhor ', h('b', { text: unidade(day.best || 0, goal.unit) })), h('span', null, 'Meta ', h('b', { text: unidade(goal.target, goal.unit) })))) : null),
        // recado do app sobre o dia (ex.: o relógio do aparelho voltou e este dia não vale bônus)
        day.note ? h('p.desafio__aviso', null, svg(icon('alerta', { size: 18 })), h('span', { text: day.note })) : null,
        h('p.desafio__nota', { text: 'Todo mundo surfa a mesma onda hoje. Amanhã o mar é outro.' })));
      el.appendChild(h('footer.base', null,
        botao({ label: day.done ? 'Surfar de novo' : 'Surfar', kind: 'primario', cls: 'btn--heroi', k: 'surfar', icoEnd: 'avancar', onClick: () => ctx.act('surfar') })));
    },
  };
}

// ───────────────────────────── recordes ─────────────────────────────

export function recordes(ctx) {
  const el = h('section.tela.tela--recordes', { 'data-tela': 'recordes' });
  return {
    el,
    render(d) {
      const records = d.records || [];
      const waves = d.bestWaves || [];
      clear(el);
      el.appendChild(topo({ titulo: 'Recordes', onVoltar: () => ctx.act('voltar') }));

      const ondas = h('ol.melhores');
      waves.forEach((w, i) => {
        const beach = beachOf(w.beach);
        ondas.appendChild(h('li.melhor', null,
          h('span.melhor__pos', { 'aria-hidden': 'true', text: String(i + 1) }),
          h('span.melhor__txt', null,
            h('span.melhor__pico', { text: `${beach ? beach.short || beach.name : beachName(w.beach)}${w.dateText ? `, ${w.dateText}` : ''}` }),
            h('span.melhor__manobras', { text: (w.tricks || []).slice(0, 4).join(', ') || 'Só linha, sem manobra' })),
          h('span.melhor__num', null, h('b', { text: int(w.points) }), w.nota != null ? h('span', { text: `nota ${nota(w.nota)}` }) : null),
          h('button.btn-ico.melhor__replay', { type: 'button', 'aria-label': `Ver o replay da onda ${i + 1}, ${int(w.points)} pontos`, 'data-k': `replay:${w.id}`, onClick: () => ctx.act('replay', { id: w.id }) },
            svg(icon('replay')))));
      });

      const picos = h('ul.picos');
      for (const r of records) {
        const beach = beachOf(r.beach);
        picos.appendChild(h('li.pico', null,
          beach ? postal(beach, { format: 'paisagem', cls: 'pico__arte' }) : null,
          h('div.pico__txt', null,
            h('h3.pico__nome', { text: beach ? beach.name : beachName(r.beach) }),
            h('div.pico__nums', null,
              h('span.pico__num.pico__num--sol', null, h('b', { text: int(r.arcade || 0) }), h('span', { text: 'pontos' })),
              r.nota ? h('span.pico__num', null, h('b', { text: nota(r.nota) }), h('span', { text: 'nota' })) : null,
              r.tube ? h('span.pico__num.pico__num--agua', null, h('b', { text: dec(r.tube, 1) }), h('span', { text: 's de tubo' })) : null,
              r.speed ? h('span.pico__num', null, h('b', { text: String(Math.round(r.speed)) }), h('span', { text: 'km/h' })) : null))));
      }

      el.appendChild(h('div.corpo.recordes', { 'data-rolagem': 'recordes' },
        h('section.recordes__col', { 'aria-label': 'Melhores ondas' }, h('h2.secao', { text: 'Melhores ondas' }),
          waves.length ? ondas : h('p.vazio', { text: 'Suas melhores ondas ficam guardadas aqui, com replay. Pegue a primeira.' })),
        h('section.recordes__col', { 'aria-label': 'Recordes por praia' }, h('h2.secao', { text: 'Por praia' }),
          records.length ? picos : h('p.vazio', { text: 'Nenhum recorde ainda. Cada praia guarda o seu.' }))));
    },
  };
}
