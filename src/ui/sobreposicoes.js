// Sobreposições da partida: pausa, contagem, dica do treino e barra do replay.
// Só a pausa e as barras do replay aceitam toque; contagem e dica deixam o toque passar.
import { h, clear, svg, setHidden, reducedMotion } from './dom.js';
import { icon, tipIcon } from './icons.js';
import { botao, botaoIcone } from './pecas.js';
import { modeName, beachName } from './formato.js';

const SPEEDS = [{ v: 1, t: '1×' }, { v: 0.5, t: '0,5×' }, { v: 0.25, t: '0,25×' }];

function clock(s) {
  s = Math.max(0, s || 0);
  const m = (s / 60) | 0;
  const r = (s - m * 60) | 0;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export function createOverlays(ctx) {
  // ── pausa ──
  const pausa = h('div.pausa', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Jogo pausado', hidden: true, inert: true });

  // Em bateria, reiniciar (e, no campeonato, sair) gasta a onda: ela entra no placar como nota zero. O menu avisa
  // ANTES do toque, ao lado dos botões. Os textos vêm prontos do app (`restartLabel`, `restartNote`, `quitNote`);
  // com um app que ainda não os manda, vale o modo: em bateria e campeonato o aviso aparece do mesmo jeito.
  const NOTA_PADRAO = 'Em bateria, reiniciar gasta a onda: ela conta como nota zero.';

  function renderPausa(d) {
    clear(pausa);
    const custa = d.costsWave != null ? !!d.costsWave : d.mode === 'bateria' || d.mode === 'campeonato';
    const notas = [d.restartNote, d.quitNote].filter((t) => typeof t === 'string' && t);
    if (custa && d.canRestart && !d.restartNote) notas.unshift(NOTA_PADRAO);
    const left = custa && d.wavesLeft > 0 ? d.wavesLeft : 0;
    const continuar = botao({ label: 'Continuar', kind: 'primario', cls: 'btn--heroi', k: 'continuar', ico: 'play', onClick: () => ctx.act('continuar') });
    pausa.classList.toggle('pausa--custa', notas.length > 0);
    pausa.appendChild(h('div.pausa__caixa', null,
      h('div.pausa__cab', null,
        h('h2.pausa__titulo', { text: 'Pausado' }),
        h('p.pausa__onde', { text: [beachName(d.beach), modeName(d.mode), left === 1 ? 'última onda' : ''].filter(Boolean).join(', ') }),
        notas.length ? h('p.pausa__aviso', null, svg(icon('alerta', { size: 20 })), h('span', null, ...notas.map((t) => h('span', { text: t })))) : null),
      h('div.pausa__acoes', null,
        continuar,
        d.canRestart ? botao({
          label: d.restartLabel || 'Reiniciar a onda', ico: 'reiniciar', k: 'reiniciar', cls: notas.length ? 'btn--custa' : '',
          onClick: () => ctx.act('reiniciar'),
        }) : null,
        botao({ label: 'Ajustes', ico: 'ajustes', k: 'ir:ajustes', onClick: () => ctx.act('ir', { to: 'ajustes' }) }),
        botao({ label: 'Sair da onda', ico: 'sair', kind: 'fantasma', k: 'sair', onClick: () => ctx.act('sair') }))));
    return continuar;
  }

  // ── contagem ──
  const tCount = document.createTextNode('');
  const countNum = h('span.contagem__n', null, tCount);
  const contagem = h('div.contagem', { role: 'status', 'aria-live': 'assertive', hidden: true, inert: true }, countNum);
  let countTimer = 0;

  // ── dica ──
  const tipIco = h('span.svg.dica__ico', { 'aria-hidden': 'true' });
  const tTipTitle = document.createTextNode('');
  const tTipText = document.createTextNode('');
  const tipFill = h('i');
  const tipBar = h('span.dica__barra', { 'aria-hidden': 'true' }, tipFill);
  const dica = h('div.dica', { role: 'status', hidden: true, inert: true },
    tipIco, h('div.dica__txt', null, h('b', null, tTipTitle), h('span', null, tTipText)), tipBar);
  const lastTip = { icon: null, title: null, text: null, progress: -1 };
  const TIP_LONG = 76;     // letras; as dicas de hoje têm até 73 (curtas) ou de 81 a 116 (compridas)
  let tipLong = false;

  // ── replay ──
  const tReplayTitle = document.createTextNode('');
  const tTime = document.createTextNode('0:00');
  const tDur = document.createTextNode('0:00');
  const replayFill = h('i');
  const playIco = h('span.svg');
  const playBtn = h('button.btn-ico.replay__play', { type: 'button', 'aria-label': 'Pausar o replay', 'data-k': 'replay-play', onClick: () => ctx.act('replay-play') }, playIco);
  const speedBtns = SPEEDS.map((s) => h('button.chip', {
    type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': `Velocidade ${s.t}`, 'data-k': `replay-velocidade:${s.v}`,
    onClick: () => ctx.act('replay-velocidade', { value: s.v }),
  }, h('span', { text: s.t })));
  const replay = h('div.replay', { hidden: true, inert: true },
    h('div.replay__topo', null,
      h('div.replay__titulos', null, h('span.replay__rot', { text: 'Replay' }), h('b.replay__titulo', null, tReplayTitle)),
      botaoIcone({ ico: 'fechar', aria: 'Sair do replay', label: 'Sair', k: 'replay-sair', cls: 'btn-ico--rot', onClick: () => ctx.act('replay-sair') })),
    h('div.replay__base', null,
      h('div.replay__tempo', { 'aria-hidden': 'true' }, h('span', null, tTime), h('span.replay__trilho', null, replayFill), h('span', null, tDur)),
      h('div.replay__controles', null,
        playBtn,
        h('div.replay__vel', { role: 'radiogroup', 'aria-label': 'Velocidade do replay' }, speedBtns),
        botaoIcone({ ico: 'camera', aria: 'Trocar a câmera', label: 'Câmera', k: 'replay-camera', cls: 'btn-ico--rot', onClick: () => ctx.act('replay-camera') }))));
  const R = { t: -1, dur: -1, fill: -1, playing: null, speed: null };

  const el = h('div.sobre', null, pausa, contagem, dica, replay);
  const layers = { pausa, contagem, dica, replay };
  let kind = null;
  let tipDirty = true;
  let tipH = 0;

  function setKind(next) {
    if (next === kind) return;
    if (kind) setHidden(layers[kind], true);
    kind = next;
    if (kind) setHidden(layers[kind], false);
    el.dataset.tipo = kind || '';
  }

  function show(next, data = {}) {
    if (next != null && !layers[next]) next = null;
    clearTimeout(countTimer);
    const changed = next !== kind;
    setKind(next);
    if (next === 'pausa') {
      const first = renderPausa(data);
      if (changed) { fadeIn(pausa.firstChild); try { first.focus({ preventScroll: true }); } catch { /* sem foco, sem problema */ } }
    } else if (next === 'contagem') {
      tCount.data = String(data.n ?? '');
      if (typeof countNum.animate === 'function') {
        countNum.animate(reducedMotion()
          ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
          : [{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)', offset: 0.18 }, { opacity: 1, transform: 'scale(1)', offset: 0.78 }, { opacity: 0, transform: 'scale(0.9)' }],
        { duration: 880, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'both' });
      }
      // some sozinha: se o app não mandar o próximo número, a camada se recolhe
      countTimer = setTimeout(() => { if (kind === 'contagem') setKind(null); }, 1100);
    } else if (next === 'dica') {
      const ico = tipIcon(data.icon);
      if (ico !== lastTip.icon) { lastTip.icon = ico; tipIco.innerHTML = icon(ico, { size: 26 }); }
      if (data.title !== lastTip.title) { lastTip.title = data.title; tTipTitle.data = data.title || ''; tipDirty = true; }
      if (data.text !== lastTip.text) {
        lastTip.text = data.text; tTipText.data = data.text || ''; tipDirty = true; if (!changed) fadeIn(dica.children[1]);
        tipLong = (data.text || '').length > TIP_LONG;
      }
      const p = typeof data.progress === 'number' ? Math.max(0, Math.min(1, data.progress)) : -1;
      if (p !== lastTip.progress) {
        lastTip.progress = p;
        if (tipBar.hidden !== p < 0) tipDirty = true;
        tipBar.hidden = p < 0;
        if (p >= 0) { tipFill.style.transform = `scaleX(${p.toFixed(3)})`; dica.classList.toggle('is-feita', p >= 1); }
      }
      if (changed) { tipDirty = true; fadeIn(dica); }
    } else if (next === 'replay') {
      tReplayTitle.data = data.title || '';
      if (changed) { R.t = -1; R.dur = -1; R.fill = -1; R.playing = null; R.speed = null; updateReplay({ t: 0, duration: 0, playing: true, speed: 1 }); }
    }
  }

  function fadeIn(node) {
    if (!node || typeof node.animate !== 'function') return;
    node.animate(reducedMotion() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }

  /** @param {{t:number, duration:number, playing:boolean, speed:number}} s */
  function updateReplay(s) {
    if (kind !== 'replay' || !s) return;
    let v = s.t | 0;
    if (v !== R.t) { R.t = v; tTime.data = clock(v); }
    v = s.duration | 0;
    if (v !== R.dur) { R.dur = v; tDur.data = clock(v); }
    v = s.duration > 0 ? Math.max(0, Math.min(200, (s.t / s.duration * 200 + 0.5) | 0)) : 0;
    if (v !== R.fill) { R.fill = v; replayFill.style.transform = `scaleX(${(v / 200).toFixed(3)})`; }
    const playing = !!s.playing;
    if (playing !== R.playing) {
      R.playing = playing;
      playIco.innerHTML = icon(playing ? 'pausa' : 'play', { size: 28 });
      playBtn.setAttribute('aria-label', playing ? 'Pausar o replay' : 'Tocar o replay');
    }
    if (s.speed !== R.speed) {
      R.speed = s.speed;
      SPEEDS.forEach((sp, i) => {
        const on = Math.abs((s.speed || 1) - sp.v) < 0.01;
        speedBtns[i].classList.toggle('is-sel', on);
        speedBtns[i].setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }
  }

  // Altura da dica do treinador na tela. Só lê o layout quando o texto mudou (o app troca a dica poucas vezes
  // por onda) ou quando a tela mudou de tamanho (`force`); fora disso devolve o valor guardado.
  // Dica comprida (mais letras do que cabem em três linhas ao lado do placar, em telefone de pé): a interface marca
  // `#ui[data-dica-longa]` e o CSS a deixa na largura toda, abaixo do aviso, em vez de ao lado da velocidade.
  function tipHeight(force) {
    if (kind !== 'dica') return 0;
    if (force || tipDirty) {
      tipH = dica.offsetHeight;
      tipDirty = tipH <= 0;      // 0 = a camada ainda não tem leiaute: mede de novo na próxima vez
    }
    return tipH;
  }

  return { el, show, updateReplay, tipHeight, get kind() { return kind; }, get tipLong() { return kind === 'dica' && tipLong; } };
}
