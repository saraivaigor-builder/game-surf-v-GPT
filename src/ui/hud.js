// HUD da partida. O jogador olha para a onda, não para o HUD: tudo fica no terço de cima, nada
// pisca a cada quadro, e `update` só toca no DOM quando o texto ou a barra exibidos mudam.
//
// Caminho comum de `update` (60 Hz): comparações de inteiros contra o último valor guardado. Texto
// vai por nó de texto (`.data`), barras por tabela de strings `scaleX(...)` já prontas. Sem criar
// objeto, array ou closure por quadro; string nova só quando o número mostrado muda.
import { h, svg, reducedMotion } from './dom.js';
import { icon } from './icons.js';
import { int, dec, QUALITY_TONES, qualityLabel } from './formato.js';

const SCALE = [];
for (let i = 0; i <= 100; i++) SCALE.push(`scaleX(${(i / 100).toFixed(2)})`);
const q100 = (x) => (x >= 1 ? 100 : x > 0 ? (x * 100 + 0.5) | 0 : 0);

const TENTHS = [];
const tenths = (i) => TENTHS[i] || (TENTHS[i] = dec(i / 10, 1));
const HUNDREDTHS = [];
const hundredths = (i) => HUNDREDTHS[i] || (HUNDREDTHS[i] = dec(i / 100, 2));
const SMALL = [];
const small = (i) => SMALL[i] || (SMALL[i] = String(i));
const MULT = [];
const mult = (i) => MULT[i] || (MULT[i] = `×${i % 10 === 0 ? i / 10 : dec(i / 10, 1)}`);
const SPINS = ['', '180°', '360°', '540°', '720°', '900°', '1080°'];

const BAL_TONES = ['coral', 'sol', 'agua'];

// Bateria: a cor de cada situação. O rótulo vem pronto do app (`heatLabel`); a cor é da interface, e a palavra está
// sempre escrita (a cor nunca é a única pista). Rótulo desconhecido: água para quem está na zona, sol para quem não.
const HEAT_TONES = { 'Na frente': 'agua', Classificando: 'agua', Valem: 'espuma', Empate: 'espuma', 'Precisa de': 'sol', 'Duas somando': 'sol', Atrás: 'coral', 'Sem virada': 'coral' };
/** Aviso de última seção: quanto tempo a onda ainda dura quando o app não diz (`in`), em segundos. */
const LAST_SECTION_S = 2.5;

export function createHud() {
  const t = (s) => document.createTextNode(s);
  const num = (cls, text) => { const node = t(text); return [h(cls, null, node), node]; };

  // ── placar (canto de cima) ──
  const [elPoints, tPoints] = num('b.hud__num', '0');
  const [elNota, tNota] = num('b.hud__num', '0,00');
  const [elSpeed, tSpeed] = num('b', '0');
  const progFill = h('i');
  const [elNeed, tNeed] = num('b', '');
  const tWaves = t('');
  const elNeedRot = t('Precisa de');
  // combo que acabou de entrar no placar: aparece colado nos pontos, de onde o olho já vem
  const tGainSum = t('');
  const sec = h('b.hud__ganho', null, tGainSum);
  const heat = h('div.hud__bateria', null, h('span.hud__precisa', null, h('span', null, elNeedRot), elNeed), h('span.hud__ondas', null, tWaves));
  const placar = h('div.hud__placar', { 'aria-hidden': 'true' },
    h('div.hud__pontos', null, elPoints, h('span.hud__rot', { text: 'pontos' }), sec),
    h('div.hud__nota', null, elNota, h('span.hud__rot', { text: 'nota' })),
    h('div.hud__onda', null, progFill),
    h('div.hud__vel', null, elSpeed, h('span', { text: 'km/h' })),
    heat);

  // ── pausa: o módulo de input liga os toques aqui; a interface não põe listener nenhum ──
  const pauseButton = h('button.hud__pausa', { type: 'button', 'aria-label': 'Pausar' }, svg(icon('pausa', { size: 22 })));

  // ── avisos (abaixo da pausa) ──
  const tNotice = t('');
  const noticeIco = h('span.svg');
  const noticeBar = h('i.hud__aviso-tempo');      // só no aviso de última seção: o tempo que resta, esvaziando
  const notice = h('div.hud__aviso', { 'aria-hidden': 'true' }, noticeIco, h('span', null, tNotice), noticeBar);

  // ── combo aberto (ao lado da pausa): pontos pendentes × multiplicador e o tempo para fechar ──
  const [elPending, tPending] = num('b.hud__combo-pts', '0');
  const [elMult, tMult] = num('span.hud__combo-x', '×1');
  const comboFill = h('i');
  const combo = h('div.hud__combo', { 'aria-hidden': 'true' }, h('div.hud__combo-lin', null, elPending, elMult), h('span.hud__combo-barra', null, comboFill));

  // ── coluna central: manobra e medidores de contexto ──
  const tName = t(''); const tGain = t(''); const tLabel = t('');
  const elLabel = h('i', null, tLabel);
  const main = h('div.hud__manobra', null, h('span.hud__manobra-nome', null, tName), h('span.hud__manobra-sub', null, h('b', null, tGain), elLabel));
  const [elTube, tTube] = num('b', '0,0');
  const tube = h('div.hud__tubo', null, h('span', { text: 'Tubo' }), elTube, h('span', { text: 's' }));
  const tSpin = t(''); const [elAir, tAir] = num('b', '0,0');
  const air = h('div.hud__ar', null, h('span', { text: 'No ar' }), elAir, h('span', { text: 's' }), h('b.hud__giro', null, tSpin));
  const balFill = h('i');
  const bal = h('div.hud__equi', null, h('span', { text: 'Equilíbrio' }), h('span.hud__equi-barra', null, balFill));
  const centro = h('div.hud__centro', { 'aria-hidden': 'true' }, main, h('div.hud__ctx', null, tube, air, bal));

  const el = h('div.hud', { hidden: true }, h('div.hud__veu', { 'aria-hidden': 'true' }), placar, combo, pauseButton, notice, centro);

  // último valor exibido de cada coisa
  const L = {
    points: -1, nota: -2, speed: -1, progress: -1, comboOn: false, pending: -1, mult: -1, comboTime: -1, comboLow: false,
    tube: false, tubeT: -1, air: false, airT: -1, spin: -1, balOn: false, bal: -1, balTone: -1, heatOn: false, need: -2, waves: -1,
    placing: -1, heatLab: null, heatVal: null, heatTone: '', intro: false,
  };
  let root = null;          // #ui: recebe data-abertura enquanto a câmera mostra a praia
  let shown = false;
  let competitive = false;
  let timerNotice = 0;
  let timerLost = 0;
  let nameLen = -1;

  function reset() {
    L.points = -1; L.nota = -2; L.speed = -1; L.progress = -1; L.pending = -1; L.mult = -1; L.comboTime = -1;
    L.tubeT = -1; L.airT = -1; L.spin = -1; L.bal = -1; L.balTone = -1; L.need = -2; L.waves = -1;
    L.placing = -1; L.heatLab = null; L.heatVal = null; L.heatTone = '';
    heat.classList.remove('is-ultima');
    setIntro(false);
    L.comboOn = false; L.comboLow = false; L.tube = false; L.air = false; L.balOn = false; L.heatOn = false;
    for (const n of [combo, tube, air, bal, heat, notice]) n.classList.remove('is-on');
    el.classList.remove('hud--bateria', 'hud--combo');
    combo.classList.remove('is-fim', 'is-perdido');
    for (const n of [main, sec]) stop(n);
    clearTimeout(timerNotice);
    clearTimeout(timerLost); timerLost = 0;
  }

  // Plano de abertura: enquanto a câmera mostra o marco da praia, o HUD fica reduzido ao botão de pausa. O estado
  // vai para `#ui[data-abertura="1"]` (o CSS faz o resto); quem liga é o app, por `HudFrame.intro` (segundos que
  // restam do plano) ou por `ui.hud.show({ intro })`. Só toca no DOM quando o estado muda.
  function setIntro(on) {
    if (on === L.intro) return;
    L.intro = on;
    if (!root) root = el.closest('.ui');
    if (!root) return;
    if (on) root.dataset.abertura = '1'; else delete root.dataset.abertura;
  }

  function setHeatTone(tone) {
    if (tone !== L.heatTone) { L.heatTone = tone; heat.dataset.tom = tone; }
  }

  // ── animações de evento (só transform e opacity) ──
  const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
  function stop(node) { if (node._anim) { node._anim.cancel(); node._anim = null; } node.classList.remove('is-pop'); }
  function pop(node, ms) {
    stop(node);
    if (typeof node.animate !== 'function') { node.classList.add('is-pop'); return; }   // sem WAAPI: aparece e fica até o próximo
    // A curva vai em cada quadro-chave: no tempo geral ela distorceria os offsets e encurtaria a leitura.
    const frames = reducedMotion()
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }]
      : [{ opacity: 0, transform: 'translateY(10px) scale(0.92)', easing: EASE }, { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.09 },
        { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.86, easing: 'ease-in' }, { opacity: 0, transform: 'translateY(-8px) scale(1)' }];
    node._anim = node.animate(frames, { duration: ms, easing: 'linear', fill: 'both' });
  }

  function pulse(node) {
    if (typeof node.animate !== 'function' || reducedMotion()) return;
    node.animate([{ transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }

  function showMain(name, gain, label, tone) {
    tName.data = name || '';
    // quantos caracteres o nome tem: o CSS encolhe a letra para o nome caber numa linha (--n), sem medir nada
    const n = name ? (name.length < 6 ? 6 : name.length) : 6;
    if (n !== nameLen) { nameLen = n; main.style.setProperty('--n', String(n)); }
    tGain.data = gain || '';
    tLabel.data = label || '';
    main.dataset.tom = tone || 'espuma';
    pop(main, 1500);          // entra em ~135 ms: legível bem antes dos 300 ms
  }
  function showGain(text) {
    tGainSum.data = text;
    pop(sec, 1500);
  }
  // Combo perdido: os pontos pendentes ficam um instante riscados, no lugar onde estavam.
  function showLost() {
    if (L.pending <= 0) return;
    stop(sec);                // o ganho do combo anterior sai: o lugar ao lado dele é do combo riscado
    combo.classList.add('is-perdido');
    clearTimeout(timerLost);
    timerLost = setTimeout(() => { timerLost = 0; combo.classList.remove('is-perdido'); }, 1100);
  }
  function showNotice(text, ico, tone, ms) {
    tNotice.data = text || '';
    noticeIco.innerHTML = icon(ico, { size: 18 });
    notice.dataset.tom = tone;
    notice.classList.add('is-on');
    clearTimeout(timerNotice);
    timerNotice = setTimeout(() => notice.classList.remove('is-on'), ms);
  }
  // Última seção: a onda acaba em `secs` segundos, com o surfista em pé. O aviso fica até o fim da onda (sai no
  // evento `fim`, numa queda ou quando o HUD some) e uma linha esvazia no tempo que resta: é a contagem para fechar a
  // última manobra. A linha é uma animação CSS de transform (para junto com a pausa); nada roda por quadro aqui.
  function showLastSection(text, secs) {
    const s = secs > 0.2 && secs < 20 ? secs : LAST_SECTION_S;
    notice.style.setProperty('--resta', `${s.toFixed(2)}s`);
    notice.classList.remove('is-on');
    showNotice(text, 'cronometro', 'fim', s * 1000 + 4000);
    // recomeça a linha do zero se o aviso repetir
    noticeBar.style.animationName = 'none';
    void noticeBar.offsetWidth;
    noticeBar.style.animationName = '';
  }
  function hideNotice() {
    clearTimeout(timerNotice);
    notice.classList.remove('is-on');
  }

  const api = {
    el,
    pauseButton,

    /**
     * @param {{mode?:string, rules?:'arcade'|'competitivo', scheme?:string, lefty?:boolean, intro?:boolean|number}} [opts]
     *   `intro`: a onda abre com o plano da praia; o HUD entra reduzido até `HudFrame.intro` chegar a zero.
     */
    show(opts = {}) {
      competitive = opts.rules === 'competitivo';
      el.classList.toggle('hud--competitivo', competitive);
      el.classList.toggle('hud--canhoto', !!opts.lefty);
      el.dataset.modo = opts.mode || '';
      reset();
      setIntro(opts.intro === true || opts.intro > 0);
      tName.data = ''; tGain.data = ''; tLabel.data = ''; tGainSum.data = '';
      shown = true;
      el.hidden = false;
    },

    hide() {
      if (!shown && el.hidden) return;
      shown = false;
      el.hidden = true;
      reset();
    },

    /** @param {object} f HudFrame */
    update(f) {
      if (!shown || !f) return;
      let v;

      v = (f.points + 0.5) | 0;
      if (v !== L.points) { L.points = v; tPoints.data = int(v); }

      if (competitive) {
        v = f.nota == null ? -1 : (f.nota * 100 + 0.5) | 0;
        if (v !== L.nota) { L.nota = v; tNota.data = v < 0 ? '–' : hundredths(v); }
      }

      v = (f.speed + 0.5) | 0;
      if (v !== L.speed) { L.speed = v; tSpeed.data = small(v); }

      v = q100(f.progress);
      if (v !== L.progress) { L.progress = v; progFill.style.transform = SCALE[v]; }

      // combo aberto
      const comboOn = f.chain > 0;
      if (comboOn !== L.comboOn) {
        L.comboOn = comboOn; combo.classList.toggle('is-on', comboOn);
        el.classList.toggle('hud--combo', comboOn);      // em pé e estreito, o ganho do combo anterior cede o lugar
        if (comboOn && timerLost) { clearTimeout(timerLost); timerLost = 0; combo.classList.remove('is-perdido'); }
      }
      if (comboOn) {
        v = (f.pending + 0.5) | 0;
        if (v !== L.pending) { L.pending = v; tPending.data = int(v); }
        v = (f.mult * 10 + 0.5) | 0;
        if (v !== L.mult) { L.mult = v; tMult.data = mult(v); }
        v = q100(f.comboTime);
        if (v !== L.comboTime) {
          L.comboTime = v; comboFill.style.transform = SCALE[v];
          const low = v < 28;
          if (low !== L.comboLow) { L.comboLow = low; combo.classList.toggle('is-fim', low); }
        }
      }

      // tubo
      const inTube = f.tube === true;
      if (inTube !== L.tube) { L.tube = inTube; tube.classList.toggle('is-on', inTube); }
      if (inTube) {
        v = (f.tubeTime * 10) | 0;
        if (v !== L.tubeT) { L.tubeT = v; tTube.data = tenths(v); }
      }

      // aéreo
      const inAir = f.air === true;
      if (inAir !== L.air) { L.air = inAir; air.classList.toggle('is-on', inAir); }
      if (inAir) {
        v = (f.airTime * 10) | 0;
        if (v !== L.airT) { L.airT = v; tAir.data = tenths(v); }
        v = ((f.spin < 0 ? -f.spin : f.spin) / 180 + 0.04) | 0;      // meias-voltas completas
        if (v > 6) v = 6;
        if (v !== L.spin) { L.spin = v; tSpin.data = SPINS[v]; }
      }

      // equilíbrio: só quando está em risco (com histerese, para não piscar)
      const b = f.balance >= 0 ? f.balance : 1;
      let balOn = L.balOn;
      if (inTube || f.phase === 'floater' || b < 0.85) balOn = true; else if (b > 0.95) balOn = false;
      if (balOn !== L.balOn) { L.balOn = balOn; bal.classList.toggle('is-on', balOn); }
      if (balOn) {
        v = q100(b);
        if (v !== L.bal) {
          L.bal = v; balFill.style.transform = SCALE[v];
          const tone = v < 30 ? 0 : v < 55 ? 1 : 2;
          if (tone !== L.balTone) { L.balTone = tone; bal.dataset.tom = BAL_TONES[tone]; }
        }
      }

      // plano de abertura: `intro` são os segundos que restam (ausente ou zero: acabou)
      if (f.intro !== undefined) setIntro(f.intro > 0);

      // bateria
      const heatOn = f.wavesLeft != null;
      if (heatOn !== L.heatOn) { L.heatOn = heatOn; heat.classList.toggle('is-on', heatOn); el.classList.toggle('hud--bateria', heatOn); }
      if (heatOn) {
        const lab = f.heatLabel;
        if (lab) {
          // Situação pronta do app: rótulo + valor ("Precisa de" "6,58" · "Na frente" "" · "Duas somando" "17,35").
          const val = f.heatValue || '';
          if (lab !== L.heatLab || val !== L.heatVal) {
            L.heatLab = lab; L.heatVal = val; L.need = -2; L.placing = -1;
            elNeedRot.data = lab; tNeed.data = val;
            setHeatTone(f.heatTone || HEAT_TONES[lab] || (f.need == null ? 'agua' : 'sol'));
          }
        } else {
          // Sem texto pronto: sai de `need` (nulo SÓ para quem está na zona de classificação) e de `placing`.
          // Quem está atrás nunca lê "Na frente": lê quanto precisa ou, se uma onda não basta, só "Atrás".
          v = f.need == null ? -1 : (f.need * 100 + 0.5) | 0;
          const pl = f.placing | 0;
          if (v !== L.need || pl !== L.placing || L.heatLab !== null) {
            L.need = v; L.placing = pl; L.heatLab = null; L.heatVal = null;
            if (v < 0) { elNeedRot.data = pl > 1 ? 'Classificando' : 'Na frente'; tNeed.data = ''; setHeatTone('agua'); }
            else if (v <= 1000) { elNeedRot.data = 'Precisa de'; tNeed.data = hundredths(v); setHeatTone('sol'); }
            else { elNeedRot.data = 'Atrás'; tNeed.data = ''; setHeatTone('coral'); }
          }
        }
        v = f.wavesLeft | 0;
        if (v !== L.waves) {
          L.waves = v; tWaves.data = v === 1 ? 'Última onda' : `${v} ondas`;
          heat.classList.toggle('is-ultima', v === 1);
        }
      }
    },

    /** @param {object} ev HudEvent */
    onEvent(ev) {
      if (!shown || !ev) return;
      switch (ev.type) {
        case 'manobra': {
          const label = ev.label || qualityLabel(ev.quality).text;
          showMain(ev.name, ev.points ? `+${int(ev.points)}` : '', label, QUALITY_TONES[label] || 'espuma');
          break;
        }
        case 'combo-fechado':
          if (ev.points > 0) showGain(`+${int(ev.points)}`);
          break;
        case 'combo-perdido':
          showLost();
          break;
        case 'tubo-entrou':
          pulse(tube);
          break;
        case 'tubo-saiu':
          showMain(`Tubo de ${dec(ev.time || 0, 1)} s`, '', ev.clean ? 'Saída limpa' : 'Saiu no sufoco', ev.clean ? 'agua' : 'sol');
          break;
        case 'queda':
          showMain(ev.cause || 'Caiu', '', '', 'coral');
          if (notice.dataset.tom === 'fim') hideNotice();
          break;
        case 'aviso':
          // Última seção (a onda termina por tempo, com o surfista em pé): `kind: 'ultima'` e `in` (segundos que
          // restam) vêm do app; sem eles, vale o texto combinado com a física.
          if (ev.kind === 'ultima' || ev.kind === 'fim' || ev.text === 'Última seção') showLastSection(ev.text || 'Última seção', ev.in);
          else showNotice(ev.text, 'alerta', 'aviso', 2200);
          break;
        case 'recorde':
          showNotice(ev.text || 'Novo recorde', 'medalha', 'sol', 3200);
          break;
        case 'fim':
          if (notice.dataset.tom === 'fim') hideNotice();
          // `reason` pode vir como código da simulação; só mostra quando é frase pronta (`text`, se o app mandar,
          // tem preferência). Onda que foi até o fim do tempo (`code: 'time'`) fecha em tom de acerto.
          {
            const frase = typeof ev.text === 'string' && ev.text ? ev.text : typeof ev.reason === 'string' && /^[A-ZÀ-Ý].*\s/.test(ev.reason) ? ev.reason : '';
            if (frase) showMain(frase, '', '', ev.code === 'time' || ev.reason === 'time' ? 'agua' : 'espuma');
          }
          break;
        default:
      }
    },
  };
  return api;
}
