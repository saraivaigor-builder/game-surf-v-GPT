// Resultado da onda. É aqui que se decide jogar "mais uma": número grande, leitura em um segundo,
// e o botão MAIS UMA ONDA liberado desde o primeiro quadro, onde o polegar já está.
import { h, clear, svg, reducedMotion } from '../dom.js';
import { icon } from '../icons.js';
import { botao, estrelas } from '../pecas.js';
import { int, dec, nota, secs, meters, qualityLabel, beachName } from '../formato.js';

export function resultado(ctx) {
  const el = h('section.tela.tela--resultado', { 'data-tela': 'resultado' });
  let raf = 0;
  let xpSeen = null;        // objeto de XP já contabilizado (a tela pode reabrir depois do replay)
  let xpBar = null;

  // Progresso dentro do nível, antes e depois da onda (0..1). Usa `data.profile` se o app mandar
  // (perfil já atualizado); senão, o último perfil que passou pela interface.
  function xpProgress(d, info) {
    const xp = d.xp;
    if (xp === xpSeen) return xpBar ? { ...xpBar, fresh: false } : null;
    if (!info.first) return xpBar;
    xpSeen = xp; xpBar = null;
    const p = d.profile;
    if (p && p.xpNext > (p.xpPrev || 0)) {
      const span = p.xpNext - (p.xpPrev || 0);
      const to = Math.max(0, Math.min(1, (p.xp - (p.xpPrev || 0)) / span));
      xpBar = { from: xp.levelUp ? 0 : Math.max(0, to - xp.gained / span), to };
    } else {
      const c = ctx.profile;
      if (c && c.xpNext > (c.xpPrev || 0)) {
        const span = c.xpNext - (c.xpPrev || 0);
        const from = Math.max(0, Math.min(1, (c.xp - (c.xpPrev || 0)) / span));
        if (xp.levelUp && c.level < xp.level) { xpBar = { from, to: 1 }; ctx.profile = null; }      // os limites do nível novo só o app sabe
        else if (!xp.levelUp && c.level === xp.level) { xpBar = { from, to: Math.min(1, from + xp.gained / span) }; c.xp += xp.gained; }
      }
    }
    return xpBar ? { ...xpBar, fresh: true } : null;
  }

  function countUp(node, to, fmt) {
    cancelAnimationFrame(raf);
    if (reducedMotion() || to <= 0) { node.textContent = fmt(to); return; }
    const t0 = performance.now();
    const dur = 620;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      node.textContent = fmt(to * e);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    node.textContent = fmt(0);
    raf = requestAnimationFrame(step);
  }

  function stat(label, value, unit, tone, aria) {
    return h(`div.stat${tone ? '.stat--' + tone : ''}`, { role: 'img', 'aria-label': aria || `${label}: ${value}${unit ? ' ' + unit : ''}` },
      h('span.stat__val', { 'aria-hidden': 'true' }, h('b', { text: value }), unit ? h('span', { text: unit }) : null),
      h('span.stat__rot', { 'aria-hidden': 'true', text: label }));
  }

  function render(d, info = {}) {
    const w = d.wave || {};
    const comp = d.rules === 'competitivo';
    const heat = d.heat;
    clear(el);

    // ── placar ──
    const num = h('div.res__num', { 'aria-hidden': 'true' });
    const placar = h(`div.res__placar${w.newRecord ? '.is-recorde' : ''}`, null);
    if (w.newRecord) placar.appendChild(h('p.res__recorde', null, svg(icon('medalha', { size: 20 })), h('span', { text: 'Novo recorde' })));
    if (comp) {
      const js = (w.judges || []).slice(0, 5);
      // cai a maior e a menor: marca uma de cada
      let hi = -1; let lo = -1;
      js.forEach((v, i) => { if (hi < 0 || v > js[hi]) hi = i; });
      js.forEach((v, i) => { if (i !== hi && (lo < 0 || v < js[lo])) lo = i; });
      const juizes = h('div.juizes', { role: 'img', 'aria-label': `Notas dos juízes: ${js.map((v) => nota(v)).join(', ')}. A maior e a menor caem.` });
      js.forEach((v, i) => juizes.appendChild(h(`span.juiz${i === hi || i === lo ? '.juiz--fora' : ''}`, null, h('b', { text: nota(v) }))));
      placar.appendChild(h('p.res__rot', { text: 'Nota dos juízes' }));
      placar.appendChild(h('div.res__linha', null, num, w.label ? h(`span.res__selo`, { text: w.label }) : null));
      placar.appendChild(h('p.sr', { text: `Nota ${nota(w.nota)}${w.label ? ', ' + w.label : ''}` }));
      placar.appendChild(juizes);
      placar.appendChild(h('p.res__sub', { text: `Média das três do meio. ${int(w.points)} pontos de manobra.` }));
    } else {
      placar.appendChild(h('p.res__rot', { text: 'Pontos da onda' }));
      placar.appendChild(h('div.res__linha', null, num));
      placar.appendChild(h('p.sr', { text: `${int(w.points)} pontos` }));
    }
    if (info.first) countUp(num, comp ? Number(w.nota) || 0 : Number(w.points) || 0, comp ? nota : int);
    else num.textContent = comp ? nota(w.nota) : int(w.points);

    // ── números da onda ──
    const stats = h('div.res__stats');
    const bc = w.bestCombo;
    // multiplicador com vírgula ("×2,5"); inteiro sem casa ("×3")
    const bm = bc ? (Number.isInteger(Number(bc.mult)) ? String(bc.mult) : dec(bc.mult, 1)) : '';
    if (bc) stats.appendChild(stat('Melhor combo', int(bc.points), `×${bm}`, 'sol', `Melhor combo: ${int(bc.points)} pontos, ${bc.count} manobras, multiplicador ${bm}`));
    if (w.tubeTime > 0) stats.appendChild(stat('No tubo', dec(w.tubeTime, 1), 's', 'agua', `Tempo de tubo: ${dec(w.tubeTime, 1)} segundos`));
    stats.appendChild(stat('Velocidade', String(Math.round(w.maxSpeed || 0)), 'km/h', null, `Velocidade máxima: ${Math.round(w.maxSpeed || 0)} quilômetros por hora`));
    if (w.airMax > 0) stats.appendChild(stat('No ar', dec(w.airMax, 1), 'm', null, `Aéreo mais alto: ${dec(w.airMax, 1)} metros`));

    // ── manobras ──
    const tricks = w.tricks || [];
    const lista = h('ul.manobras');
    for (const t of tricks) {
      const q = qualityLabel(t.quality);
      lista.appendChild(h('li.manobra', null,
        h('span.manobra__nome', null, h('span', { text: t.name }), t.count > 1 ? h('span.manobra__vezes', { text: `${t.count}×` }) : null),
        h(`span.manobra__qual.tom--${q.tone}`, { text: q.text }),
        h('b.manobra__pts', { text: int(t.points) })));
    }
    const manobras = h('section.res__manobras', { 'aria-label': 'Manobras' },
      h('h2.secao', { text: 'Manobras' }),
      tricks.length ? lista : h('p.vazio', { text: 'Nenhuma manobra nesta onda. Suba até o lábio e vire com força.' }));

    // ── XP ──
    const xp = d.xp;
    let xpBox = null;
    // onda sem XP nem novidade: não mostra um "+0" para quem acabou de cair
    if (xp && (xp.gained > 0 || xp.levelUp || (xp.unlocked || []).length)) {
      const bar = xpProgress(d, info);
      let barEl = null;
      if (bar) {
        const animate = info.first && bar.fresh && !reducedMotion();
        const fill = h('i', { style: { transform: `scaleX(${(animate ? bar.from : bar.to).toFixed(3)})` } });
        if (animate) requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transform = `scaleX(${bar.to.toFixed(3)})`; }));
        barEl = h(`div.xp__barra${xp.levelUp ? '.is-subiu' : ''}`, { 'aria-hidden': 'true' }, fill);
      }
      xpBox = h('section.res__xp', { 'aria-label': 'Experiência' },
        h('div.xp__cab', null, h('b.xp__ganho', { text: `+${int(xp.gained)} XP` }),
          h('span.xp__nivel', { text: xp.levelUp ? `Subiu para o nível ${xp.level}` : `Nível ${xp.level}` })),
        barEl,
        (xp.unlocked || []).length ? h('ul.xp__liberou', null, ...xp.unlocked.map((u) => h('li', null, svg(icon(u.kind === 'prancha' ? 'prancha' : 'estrela', { size: 18 })),
          h('span', { text: `${u.kind === 'prancha' ? 'Prancha liberada' : 'Novo título'}: ${u.name}` })))) : null);
    }

    // ── treino e desafio do dia (quando a onda valeu para um deles) ──
    const extra = [];
    if (d.lesson) {
      extra.push(h('section.res__licao', { 'aria-label': 'Lição' },
        h('span.res__licao-txt', null, h('span', { text: d.lesson.done ? 'Lição cumprida' : 'Lição ainda não cumprida' }), h('b', { text: d.lesson.title || '' })),
        estrelas(d.lesson.stars || 0)));
    }
    if (d.daily && d.daily.goal) {
      extra.push(h(`section.res__licao${d.daily.done ? '.is-feita' : ''}`, { 'aria-label': 'Desafio do dia' },
        h('span.res__licao-txt', null, h('span', { text: d.daily.done ? 'Desafio do dia cumprido' : 'Desafio do dia' }), h('b', { text: d.daily.goal.text || '' })),
        svg(icon(d.daily.done ? 'check' : 'alvo', { size: 22 }))));
    }

    // ── sessão e bateria ──
    const s = d.session;
    const sessao = s ? h('p.res__sessao', null,
      h('span', null, 'Onda ', h('b', { text: String(s.waves) }), ' da sessão'),
      h('span', null, 'Melhor ', h('b', { text: comp && s.bestNota != null ? nota(s.bestNota) : int(s.best) })),
      h('span', null, 'Total ', h('b', { text: int(s.total) }))) : null;
    const bateria = heat ? h('p.res__bateria', null, svg(icon('cronometro', { size: 18 })),
      h('span', { text: heat.need != null ? `Precisa de ${nota(heat.need)} para virar. ${heat.wavesLeft === 1 ? 'Falta 1 onda.' : `Faltam ${heat.wavesLeft} ondas.`}` : `Você está na frente. ${heat.wavesLeft === 1 ? 'Falta 1 onda.' : `Faltam ${heat.wavesLeft} ondas.`}` })) : null;

    el.appendChild(h('header.res__topo', null,
      h('p.res__pico', { text: w.duration > 0 ? `${beachName(d.beach)}, onda de ${dec(w.duration, 1)} s` : beachName(d.beach) }),
      h('h1.res__fim', { text: w.endReason || 'Fim da onda' })));
    el.appendChild(h('div.res__corpo', { 'data-rolagem': 'resultado' },
      h('div.res__col', null, placar, stats, bateria),
      h('div.res__col', null, extra, manobras, xpBox, sessao)));
    el.appendChild(h('footer.res__acoes', null,
      botao({ label: 'Mais uma onda', kind: 'primario', cls: 'btn--heroi', k: 'outra-onda', icoEnd: 'avancar', onClick: () => ctx.act('outra-onda') }),
      h('div.res__sec', null,
        botao({ label: 'Replay', ico: 'replay', k: 'replay', onClick: () => ctx.act('replay') }),
        botao({ label: 'Trocar praia', ico: 'onda', k: 'trocar-praia', onClick: () => ctx.act('trocar-praia') }),
        botao({ label: 'Sair', ico: 'sair', k: 'sair', kind: 'fantasma', onClick: () => ctx.act('sair') }))));
  }

  return { el, render, leave: () => cancelAnimationFrame(raf) };
}
