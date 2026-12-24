// MARÉ ALTA — interface. Implementa docs/UI-CONTRATO.md.
//
// Regras que este arquivo garante (vêm do erro mais grave da versão anterior, a pausa fantasma):
//  - nenhum listener em document, window ou body; cada botão escuta o próprio click;
//  - tela escondida fica com display: none e inert;
//  - #ui nunca recebe toque: só as telas visíveis, a pausa, as barras do replay e o botão de pausa
//    (este sem listener da interface: quem liga os toques nele é o módulo de input);
//  - a interface não pausa nada e não reage a blur, focus, visibilitychange nem resize;
//  - tela nova nasce desarmada, e só vale o gesto que começa depois de ela armar (ver "Armar" abaixo). Para isso
//    os dois contêineres da própria interface anotam, em captura, a hora em que cada gesto começa.
//
// Estado que o #ui expõe em atributos (o app e os testes podem ler; o CSS depende deles):
//  - data-tela:    id da tela visível, ou '';
//  - data-sobre:   'pausa' | 'contagem' | 'replay' | ''  — só o que fica na frente da partida;
//  - data-dica:    '1' enquanto a dica do treinador está na tela (ela não é menu e não entra em data-sobre);
//                  junto vai a variável --dica-h, a altura da dica em px;
//  - data-armando: '1' enquanto uma tela que chegou sozinha ainda não aceita toque.
import { h, setHidden, keepState, reducedMotion } from './dom.js';
import { icon } from './icons.js';
import { createHud } from './hud.js';
import { createOverlays } from './sobreposicoes.js';
import { createFonts } from './fontes.js';
import { carregando, abertura } from './telas/abertura.js';
import { inicio } from './telas/inicio.js';
import { praias } from './telas/praias.js';
import { quiver } from './telas/quiver.js';
import { ajustes } from './telas/ajustes.js';
import { resultado } from './telas/resultado.js';
import { treino, bateria, campeonato, desafio, recordes } from './telas/modos.js';

const SCREENS = { carregando, abertura, inicio, praias, quiver, ajustes, treino, resultado, bateria, campeonato, desafio, recordes };

/**
 * Armar: uma tela recém-aberta ignora toques por um instante, e só vale o toque que COMEÇA depois disso
 * (um dedo que já vinha descendo, ou que estava na tela desde antes, não aperta nada).
 *  - ARM_MS: tela aberta por um toque de menu (o dedo que abriu não aperta o que nasceu embaixo dele);
 *  - ARM_PAUSE_MS: menu de pausa (pode abrir sozinho, quando o app pausa por conta própria);
 *  - ARM_GAME_MS: tela que aparece sozinha por cima do jogo (resultado, fim de bateria, lição concluída):
 *    as mãos ainda estão jogando.
 */
const ARM_MS = 160;
const ARM_PAUSE_MS = 320;
const ARM_GAME_MS = 650;
/**
 * Tela aberta dentro do próprio tratamento de uma ação da interface (ou logo em seguida, até este tempo)
 * é resposta ao toque de quem está no menu, não surpresa no meio do jogo.
 */
const ANSWER_MS = 150;
const TOAST_MS = { info: 2600, conquista: 3800, erro: 3600 };
const TOAST_ICON = { info: 'onda', conquista: 'medalha', erro: 'alerta' };

/**
 * @param {HTMLElement} root  o elemento #ui
 * @param {{ onAction?: (type: string, payload?: object) => void }} [opts]
 */
export function createUI(root, opts = {}) {
  const onAction = typeof opts.onAction === 'function' ? opts.onAction : () => {};
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  let current = null;       // id da tela visível
  let data = null;          // dados da tela visível
  let armedAt = 0;          // a partir de quando a tela (ou o menu) aceita toque
  let startedAt = -1;       // quando começou o gesto em curso dentro da interface
  let actedAt = -1e9;       // última ação que a interface emitiu
  let acting = false;       // o app está tratando uma ação agora
  let armTimer = 0;
  const made = {};          // telas já montadas

  function arm(ms) {
    armedAt = now() + ms;
    clearTimeout(armTimer);
    if (ms > ARM_MS) {      // espera longa: os botões aparecem apagados até valerem
      root.dataset.armando = '1';
      armTimer = setTimeout(() => { delete root.dataset.armando; }, ms);
    } else delete root.dataset.armando;
  }

  const ctx = {
    /** Emite uma ação para o app. Só passa o gesto que começou com a tela já armada. */
    act(type, payload) {
      const t = now();
      if (t < armedAt || startedAt < armedAt) return;
      actedAt = t;
      acting = true;
      try { onAction(type, payload); } finally { acting = false; }
    },
    /** Redesenha a tela atual com os mesmos dados (mudou só estado da própria interface). */
    redraw() { render({ local: true }); },
    /** Último perfil recebido (a tela de resultado usa para desenhar a barra de XP). */
    profile: null,
  };

  root.classList.add('ui');
  root.dataset.tela = '';
  root.dataset.sobre = '';
  const stage = h('div.ui__telas');
  const hud = createHud();
  const overlays = createOverlays(ctx);
  const toasts = h('div.avisos', { 'aria-live': 'polite' });
  root.append(hud.el, overlays.el, stage, toasts);

  // Início de cada gesto, anotado nos dois contêineres da própria interface (nada em document/window/body).
  // Não dispara ação nenhuma: só guarda a hora, para `act` recusar o clique de um dedo que desceu cedo demais.
  const mark = () => { startedAt = now(); };
  // Clique sem ponteiro (teclado, VoiceOver, controle assistivo) não tem "descida": vale a hora do próprio clique.
  const markClick = (ev) => { if (ev.detail === 0) startedAt = now(); };
  for (const box of [stage, overlays.el]) {
    box.addEventListener('pointerdown', mark, true);
    box.addEventListener('touchstart', mark, { capture: true, passive: true });
    box.addEventListener('keydown', mark, true);
    box.addEventListener('click', markClick, true);
  }

  function get(name) {
    if (!made[name]) {
      const scr = SCREENS[name](ctx);
      scr.el.hidden = true;
      scr.el.setAttribute('inert', '');
      scr.el.tabIndex = -1;
      stage.appendChild(scr.el);
      made[name] = scr;
    }
    return made[name];
  }

  function render(info) {
    if (!current) return;
    const scr = made[current];
    const restore = info.first ? null : keepState(scr.el);
    scr.render(data, info);
    if (restore) restore();
  }

  function remember(d) { if (d && d.profile && typeof d.profile === 'object') ctx.profile = { ...d.profile }; }

  function leave() {
    if (!current) return;
    const scr = made[current];
    if (scr.leave) scr.leave();
    setHidden(scr.el, true);
    current = null; data = null;
  }

  function show(name, d) {
    if (!SCREENS[name]) { console.warn(`[interface] tela desconhecida: ${name}`); return; }
    if (name === current) {            // mesma tela com dados novos: troca sem transição
      data = { ...(d || {}) };
      remember(data);
      render({ replace: true });
      return;
    }
    // Chega sozinha a tela que aparece sem tela nem menu na frente e sem ser resposta a um toque na interface
    // (fim da onda, fim da bateria, lição concluída, e a primeira tela ao carregar).
    const answering = acting || now() - actedAt < ANSWER_MS;
    const fromGame = current === null && !answering && overlays.kind !== 'pausa' && overlays.kind !== 'replay';
    leave();
    fonts.flush();                     // troca de tela: é a hora de a fonte que chegou entrar (nada pula no meio de uma tela)
    const scr = get(name);
    current = name;
    data = { ...(d || {}) };
    setHidden(scr.el, false);
    root.dataset.tela = name;
    scr.render(data, { first: true });
    remember(data);
    arm(fromGame ? ARM_GAME_MS : ARM_MS);
    if (typeof scr.el.animate === 'function') {
      scr.el.animate(reducedMotion() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    }
    try { scr.el.focus({ preventScroll: true }); } catch { /* foco é cortesia */ }
  }

  function patch(d) {
    if (!current || !d) return;
    const changed = {};
    for (const k in d) if (d[k] !== data[k]) changed[k] = true;
    Object.assign(data, d);
    remember(d);
    render({ patch: true, changed });
  }

  function hide() {
    leave();
    root.dataset.tela = '';
    fonts.flush();
  }

  // A dica do treinador não é menu: fica por cima da onda sem tomar o toque, então não entra em `data-sobre`
  // (que só vale 'pausa', 'contagem' ou 'replay'). Ela marca `data-dica="1"` e informa a própria altura em
  // `--dica-h`, para o HUD em pé empilhar o nome da manobra e os medidores abaixo dela, sem sobrepor.
  let tipH = -1;
  let tipRetry = false;
  function syncTip(force) {
    if (overlays.kind === 'dica') {
      // dica comprida muda de lugar (CSS): marca antes de medir, e mede de novo quando a marca troca
      const longa = overlays.tipLong;
      if (longa !== (root.dataset.dicaLonga === '1')) {
        if (longa) root.dataset.dicaLonga = '1'; else delete root.dataset.dicaLonga;
        force = true;
      }
      const hgt = overlays.tipHeight(force);
      if (hgt !== tipH) {
        tipH = hgt;
        // sem medida (camada ainda sem leiaute): vale a altura padrão do CSS e a medição se repete no quadro seguinte
        if (hgt > 0) root.style.setProperty('--dica-h', `${hgt}px`); else root.style.removeProperty('--dica-h');
      }
      if (root.dataset.dica !== '1') root.dataset.dica = '1';
      if (hgt <= 0 && !tipRetry) { tipRetry = true; requestAnimationFrame(() => { tipRetry = false; syncTip(true); }); }
    } else if (tipH !== -1) {
      tipH = -1;
      root.style.removeProperty('--dica-h');
      delete root.dataset.dica;
      delete root.dataset.dicaLonga;
    }
  }
  // as fontes chegam depois do primeiro leiaute: a dica pode quebrar em outra quantidade de linhas
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => syncTip(true)).catch(() => {});

  // Fontes fora do caminho crítico (ver fontes.js): buscadas depois do primeiro quadro, aplicadas só quando nada
  // pula na tela. "Seguro" = nenhuma tela, ou as duas telas de entrada (linhas soltas, de altura fixa), sem HUD
  // nem menu por cima.
  const SAFE_SCREENS = { carregando: true, abertura: true };
  let hudOn = false;
  const fonts = createFonts(root, {
    safe: () => !hudOn && !overlays.kind && (current === null || SAFE_SCREENS[current] === true),
    onApply() {
      syncTip(true);
      const scr = current && made[current];
      if (scr && scr.resize) scr.resize();
    },
  });
  fonts.start();
  const hudShow = (opts) => { fonts.flush(); hudOn = true; hud.show(opts); };
  const hudHide = () => { hud.hide(); hudOn = false; };

  function overlay(kind, d) {
    const before = overlays.kind;
    overlays.show(kind || null, d || {});
    root.dataset.sobre = overlays.kind && overlays.kind !== 'dica' ? overlays.kind : '';
    syncTip(false);
    if (overlays.kind !== before && overlays.kind === 'pausa') arm(ARM_PAUSE_MS);
    else if (overlays.kind !== before && overlays.kind === 'replay') arm(ARM_MS);
  }

  function toast(text, kind = 'info') {
    if (!text) return;
    if (!TOAST_MS[kind]) kind = 'info';
    while (toasts.children.length >= 3) toasts.firstChild.remove();
    const el = h(`div.aviso.aviso--${kind}`, { role: kind === 'erro' ? 'alert' : 'status' },
      h('span.svg', { 'aria-hidden': 'true', html: icon(TOAST_ICON[kind], { size: 20 }) }), h('span', { text: String(text) }));
    // Aviso que nasce antes de as fontes tardias valerem fica na fonte do sistema até sumir: se a fonte entrasse
    // com ele na tela, o texto requebrava na frente do jogador (o aviso de "progresso não está sendo salvo" nasce
    // no carregamento, bem na hora em que as fontes chegam).
    if (!root.dataset.fontes) el.classList.add('aviso--sistema');
    toasts.appendChild(el);
    const ms = TOAST_MS[kind];
    if (typeof el.animate === 'function') {
      const rm = reducedMotion();
      el.animate([
        rm ? { opacity: 0 } : { opacity: 0, transform: 'translateY(-10px)' },
        rm ? { opacity: 1, offset: 0.08 } : { opacity: 1, transform: 'translateY(0)', offset: 0.08 },
        rm ? { opacity: 1, offset: 0.92 } : { opacity: 1, transform: 'translateY(0)', offset: 0.92 },
        rm ? { opacity: 0 } : { opacity: 0, transform: 'translateY(-6px)' },
      ], { duration: ms, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'both' });
    }
    setTimeout(() => el.remove(), ms);
  }

  function resize() {
    const scr = current && made[current];
    if (scr && scr.resize) scr.resize();
    syncTip(true);            // a dica quebra em outra quantidade de linhas quando a largura muda
  }

  return {
    show, patch, hide, overlay, toast, resize,
    get current() { return current; },
    hud: { show: hudShow, hide: hudHide, update: hud.update, onEvent: hud.onEvent, pauseButton: hud.pauseButton },
    replay: { update: overlays.updateReplay },
    /** Fontes tardias: `ready` resolve quando estão valendo; `now()` busca e aplica já (bancada e testes de captura). */
    fonts: { ready: fonts.done, now: fonts.now },
  };
}
