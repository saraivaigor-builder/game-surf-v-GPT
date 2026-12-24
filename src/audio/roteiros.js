// Roteiros de medição: situações de jogo encenadas para renderizar offline e medir.
// Só a bancada e os testes importam este arquivo.
import { estadoBase, renderOffline, estatisticas, rmsJanelas, wav16, base64, validarDetector, modeloCelular, pesoK, nivelK, autocorrelacao } from './medicao.js';
import { FAIXAS, partitura } from './faixas.js';

export const CAMADAS = ['oceano', 'onda', 'prancha', 'vento', 'tubo', 'submerso'];
const E = estadoBase;

/** Dispara ações uma única vez quando o tempo passa de cada marca. */
function agenda(lista) {
  const feitos = new Set();
  return (audio, t) => { lista.forEach(([quando, fn], i) => { if (t >= quando && !feitos.has(i)) { feitos.add(i); fn(audio); } }); };
}
function solo(audio, nomes) { for (const c of CAMADAS) audio.debug.trim(c, nomes.includes(c) ? 1 : 0); }

/** Situação parada: um estado fixo durante `dur` segundos. */
function fixo(desc, estado, o = {}) {
  const dur = o.dur || 6;
  return {
    desc, dur,
    prepara: (a) => { a.setScene(o.cena || 'onda'); a.setVolumes(0, 1); if (o.solo) solo(a, o.solo); if (o.ride) a.startRide(o.ride); },
    quadro: () => estado,
    trechos: { estavel: [1.5, dur] },
  };
}

function evento(desc, ev, o = {}) {
  return {
    desc, dur: o.dur || 2.6,
    prepara: (a) => {
      a.setScene(o.cena || 'onda'); a.setVolumes(o.vol || { music: 0, sfx: 1, ambience: 1 }); solo(a, []);
      if (o.faixa) { a.setVolumes({ music: 0.0001 }); a.music.play(o.faixa); }
    },
    quadro: (() => {
      const lista = [].concat(ev), passo = o.passo || 0;
      const ag = agenda(lista.map((e, i) => [0.25 + i * passo, (a) => (typeof e === 'function' ? e(a) : a.onEvent(e))]));
      return (a, t) => { ag(a, t); return null; };
    }),
    fabrica: true,
    trechos: { antes: [0, 0.24], som: [0.25, (o.dur || 2.6) - 0.1] },
  };
}

function faixaInteira(id) {
  const p = partitura(id);
  const dur = Math.min(p.dur + 6, 150);
  return {
    desc: 'faixa inteira: ' + id, dur, fps: 20, log: true,
    prepara: (a) => { a.setScene('menu'); a.setVolumes(1, 0); a.music.play(id); },
    quadro: () => null,
    trechos: { tudo: [0.2, dur] },
    porCompasso: { t0: 0.12, compasso: p.compassoSeg, n: p.compassos, secoes: p.secoes.map((s) => ({ nome: s.nome, c0: s.c0, n: s.n })) },
    faixa: id,
  };
}

export const ROTEIROS = {
  // ---- camadas
  'oceano': { desc: 'cama de mar aberto (menu, sem onda)', dur: 26, prepara: (a) => { a.setScene('menu'); a.setVolumes(0, 1); }, quadro: () => null, trechos: { estavel: [1.5, 26] }, janelas: 1 },
  'planeio-lento': fixo('prancha planando devagar (3 m/s)', E({ speed: 3, curlDist: 30 }), { solo: ['prancha'] }),
  'planeio': fixo('prancha planando (9 m/s, sem borda)', E({ speed: 9, rail: 0.04, curlDist: 30 }), { solo: ['prancha'] }),
  'borda': fixo('curva forte: borda cortando (rail 0,95, 3 g)', E({ speed: 9, rail: 0.95, gforce: 3, curlDist: 30 }), { solo: ['prancha'] }),
  'borda-media': fixo('curva média (rail 0,5, 1,6 g)', E({ speed: 9, rail: 0.5, gforce: 1.6, curlDist: 30 }), { solo: ['prancha'] }),
  'derrapagem': fixo('rabeta derrapando (slide 0,9)', E({ speed: 8, rail: 0.3, slide: 0.9, curlDist: 30 }), { solo: ['prancha'] }),
  'vento-lento': fixo('vento a 3 m/s', E({ speed: 3 }), { solo: ['vento'] }),
  'vento': fixo('vento a 13 m/s', E({ speed: 13 }), { solo: ['vento'] }),
  'vento-ar': fixo('vento no aéreo', E({ phase: 'air', speed: 9 }), { solo: ['vento'] }),
  'onda-longe': fixo('onda quebrando longe (curl a 30 m)', E({ curlDist: 30, phi: -1.5, sig: 0.3 }), { solo: ['onda'] }),
  'onda-perto': fixo('onda quebrando em cima (curl a 1,5 m, seção estourando)', E({ curlDist: 1.5, phi: 0.6, sig: 1 }), { solo: ['onda'] }),
  'onda-direita': fixo('direita, curl a 12 m', E({ curlDist: 12, phi: -0.3, sig: 0.8, side: -1 }), { solo: ['onda'] }),
  'onda-esquerda': fixo('esquerda, curl a 12 m', E({ curlDist: 12, phi: -0.3, sig: 0.8, side: 1 }), { solo: ['onda'] }),
  // ---- situações completas (todas as camadas, sem música)
  'face': fixo('face aberta: 9 m/s, curva leve, curl a 8 m', E({ speed: 9, rail: 0.3, gforce: 1.4, curlDist: 8, phi: -0.3 })),
  'tubo-raso': fixo('tubo raso (profundidade 0,2)', E({ speed: 10, covered: true, tubeDepth: 0.2, curlDist: 3, phi: 0.4, sig: 1, rail: 0.15 })),
  'tubo': fixo('tubo fundo (profundidade 0,8)', E({ speed: 10, covered: true, tubeDepth: 0.8, curlDist: 2, phi: 0.4, sig: 1, rail: 0.15 })),
  'tubo-so-camada': fixo('tubo fundo, só a camada do tubo (ronco + ressonância)', E({ speed: 10, covered: true, tubeDepth: 0.8, curlDist: 2, phi: 0.4, sig: 1, rail: 0.15 }), { solo: ['tubo'] }),
  'tubo-so-onda': fixo('tubo fundo, só a onda (abafada pelo filtro do mundo)', E({ speed: 10, covered: true, tubeDepth: 0.8, curlDist: 2, phi: 0.4, sig: 1, rail: 0.15 }), { solo: ['onda'] }),
  'queda-so-camada': fixo('queda, só a camada submersa (rumor + bolhas)', E({ phase: 'wipeout', speed: 3, curlDist: 0, inFoam: true }), { solo: ['submerso'] }),
  'queda-so-onda': fixo('queda, só a onda (abafada)', E({ phase: 'wipeout', speed: 3, curlDist: 0, inFoam: true }), { solo: ['onda'] }),
  'ar': fixo('aéreo', E({ phase: 'air', speed: 9, airTime: 0.5, airHeight: 1.5, curlDist: 6 })),
  'queda': fixo('queda: debaixo d\'água', E({ phase: 'wipeout', speed: 3, curlDist: 0, inFoam: true })),
  // ---- transições (caça a estalos)
  'trans-tubo': {
    desc: 'face → tubo → saída do tubo', dur: 9,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 1); },
    quadro: (() => {
      const ag = agenda([[3, (a) => a.onEvent({ type: 'tubeIn', t: 3 })], [6, (a) => a.onEvent({ type: 'tubeOut', t: 6, time: 3, clean: true })]]);
      return (a, t) => { ag(a, t); const dentro = t >= 3 && t < 6; return E({ speed: 10, rail: 0.15, curlDist: dentro ? 2 : 8, covered: dentro, tubeDepth: dentro ? Math.min(0.85, (t - 3) * 0.5) : 0, phi: dentro ? 0.4 : -0.3, sig: 1 }); };
    }), fabrica: true,
    trechos: { face: [1.5, 2.95], entrada: [2.95, 3.6], tubo: [4.2, 5.95], saida: [5.95, 6.8], depois: [7.5, 9] },
  },
  'trans-ar': {
    desc: 'face → decolagem → ar → pouso → face', dur: 7,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 1); },
    quadro: (() => {
      const ag = agenda([[2.5, (a) => a.onEvent({ type: 'launch', t: 2.5 })], [3.7, (a) => a.onEvent({ type: 'land', t: 3.7, quality: 0.9 })]]);
      return (a, t) => { ag(a, t); const ar = t >= 2.5 && t < 3.7; return E({ phase: ar ? 'air' : 'face', speed: 10, rail: ar ? 0 : 0.5, gforce: ar ? 0 : 1.8, curlDist: 6 }); };
    }), fabrica: true,
    trechos: { face: [1.2, 2.45], decolagem: [2.45, 2.75], ar: [2.9, 3.65], pouso: [3.65, 4.2], depois: [4.8, 7] },
  },
  'trans-queda': {
    desc: 'face → queda (impacto, submerso) → superfície', dur: 9,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 1); },
    quadro: (() => {
      const ag = agenda([[2.5, (a) => a.onEvent({ type: 'wipeout', t: 2.5, cause: 'labio' })], [6, (a) => { a.onEvent({ type: 'end', t: 6, reason: 'wipeout' }); a.setScene('resultado'); }]]);
      return (a, t) => { ag(a, t); if (t >= 6) return null; return E({ phase: t >= 2.5 ? 'wipeout' : 'face', speed: t >= 2.5 ? 2 : 10, rail: 0.4, gforce: 1.5, curlDist: t >= 2.5 ? -1 : 5, inFoam: t >= 2.5 }); };
    }), fabrica: true,
    trechos: { face: [1.2, 2.45], impacto: [2.45, 3.1], submerso: [3.6, 5.95], volta: [5.95, 6.8], depois: [7.5, 9] },
  },
  'trans-cenas': {
    desc: 'troca de cenas com estado: onda → pausa → onda → resultado → menu', dur: 10,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 1); },
    quadro: (() => {
      const ag = agenda([[3, (a) => a.setScene('pausa')], [5, (a) => a.setScene('onda')], [7, (a) => a.setScene('resultado')], [8.5, (a) => a.setScene('menu')]]);
      return (a, t) => { ag(a, t); return t < 7 ? E({ speed: 9, rail: 0.6, gforce: 2, curlDist: 5 }) : null; };
    }), fabrica: true,
    trechos: { onda: [1.5, 2.95], pausa: [3.6, 4.95], onda2: [5.6, 6.95], resultado: [7.6, 8.45], menu: [9, 10] },
  },
  'suspend': {
    desc: 'suspend() aos 3 s e resume() aos 5 s, com música e onda', dur: 8,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(1, 1); a.music.play('arrebentacao'); },
    quadro: (() => {
      const ag = agenda([[3, (a) => a.suspend()], [5, (a) => a.resume()]]);
      return (a, t) => { ag(a, t); return E({ speed: 10, rail: 0.7, gforce: 2.2, curlDist: 4 }); };
    }), fabrica: true, log: true,
    trechos: { antes: [1.5, 2.99], queda: [2.99, 3.05], silencio: [3.06, 4.99], volta: [5.0, 5.3], depois: [5.5, 8] },
  },
  // ---- eventos isolados (todas as camadas contínuas mudas)
  'ev:takeoff': evento('takeoff', { type: 'takeoff' }),
  'ev:turn-fraca': evento('turn fraca', { type: 'turn', power: 0.2, dir: 1 }),
  'ev:turn-forte': evento('turn forte', { type: 'turn', power: 1, dir: 1 }),
  'ev:launch': evento('launch', { type: 'launch' }),
  'ev:land-limpo': evento('land limpo', { type: 'land', quality: 0.95 }),
  'ev:land-ruim': evento('land ruim', { type: 'land', quality: 0.15 }),
  'ev:tubeIn': evento('tubeIn', { type: 'tubeIn' }),
  'ev:tubeOut': evento('tubeOut limpo, 3 s de tubo', { type: 'tubeOut', time: 3, clean: true }, { dur: 3.2 }),
  'ev:floaterIn': evento('floaterIn', { type: 'floaterIn' }),
  'ev:floaterOut': evento('floaterOut', { type: 'floaterOut' }),
  'ev:wipeout': evento('wipeout (só o impacto)', { type: 'wipeout', cause: 'labio' }),
  'ev:trick-comum': evento('trick comum', { type: 'trick', id: 'cutback', name: 'Cutback', family: 'cutback', points: 300, quality: 0.4 }),
  'ev:trick-boa': evento('trick boa', { type: 'trick', id: 'snap', name: 'Snap', family: 'snap', points: 500, quality: 0.65 }),
  'ev:trick-excelente': evento('trick excelente', { type: 'trick', id: 'aereo', name: 'Aéreo', family: 'aereo', points: 1400, quality: 0.95 }, { dur: 3 }),
  // formato real do placar (src/sim/scoring.js): a cavada que prepara, a manobra repetida (o placar paga 10 pts) e a suja
  'ev:trick-cavada': evento('cavada (prepara a manobra: nota de apoio)', { type: 'trick', id: 'cavada', name: 'Cavada', family: 'cavada', points: 120, quality: 0.9, crit: 0.8, repeat: 1, count: 1 }, { dur: 1.6 }),
  'ev:trick-repetida': evento('manobra repetida pela 4ª vez (10 pts)', { type: 'trick', id: 'roundhouse', name: 'Roundhouse', family: 'cutback', points: 10, quality: 0.73, crit: 0.5, repeat: 0.25, count: 4 }, { dur: 1.6 }),
  'ev:trick-suja': evento('manobra suja (aéreo mal pousado)', { type: 'trick', id: 'aereo', name: 'Aéreo', family: 'aereo', points: 900, quality: 0.9, crit: 0.5, repeat: 1, count: 1, dirty: true }, { dur: 1.6 }),
  'ev:cavada-e-manobra': evento('cavada e manobra no MESMO quadro (as duas têm de soar)', [
    { type: 'trick', id: 'cavada', name: 'Cavada', family: 'cavada', points: 120, quality: 0.9, repeat: 1, count: 1 },
    { type: 'trick', id: 'snap', name: 'Snap', family: 'snap', points: 500, quality: 0.65, repeat: 1, count: 1 }], { dur: 1.8 }),
  'ev:manobra-duplicada': evento('a mesma manobra duas vezes no mesmo quadro (toca uma só)', [
    { type: 'trick', id: 'snap', name: 'Snap', family: 'snap', points: 500, quality: 0.65, repeat: 1, count: 1 },
    { type: 'trick', id: 'snap', name: 'Snap', family: 'snap', points: 500, quality: 0.65, repeat: 1, count: 1 }], { dur: 1.8 }),
  'ev:combo-2': evento('combo x2', { type: 'combo', mult: 2 }),
  'ev:combo-5': evento('combo x5', [{ type: 'combo', mult: 4 }, { type: 'combo', mult: 5 }]),
  'ev:end': evento('end', { type: 'end', reason: 'saida' }),
  'ev:ui-tap': evento('ui:tap', { type: 'ui:tap' }, { dur: 1 }),
  'ev:ui-confirm': evento('ui:confirm', { type: 'ui:confirm' }, { dur: 1.6 }),
  'ev:ui-back': evento('ui:back', { type: 'ui:back' }, { dur: 1.6 }),
  'ev:ui-record': evento('ui:record', { type: 'ui:record' }, { dur: 3.4 }),
  'ev:ui-countdown': evento('ui:countdown 3', { type: 'ui:countdown', n: 3 }, { dur: 1.6 }),
  'ev:ui-countdown-ja': evento('ui:countdown já', { type: 'ui:countdown', n: 0 }, { dur: 2.2 }),
  'ev:pump': evento('pump', { type: 'pump', quality: 0.8, gain: 1 }, { dur: 1.4 }),
  'ev:lip': evento('lip (batida no lábio)', { type: 'lip', quality: 0.9, late: 0.2 }, { dur: 2 }),
  'ev:grab': evento('grab', { type: 'grab' }, { dur: 1 }),
  'ev:land-perdido': evento('land com qualidade 0 (a pancada fica para o wipeout)', { type: 'land', quality: 0, airHeight: 1.5 }, { dur: 1.4 }),
  'ev:floaterOut-sujo': evento('floaterOut sem controle', { type: 'floaterOut', clean: false, quality: 0 }),
  'ev:combo-fechado': evento('combo fechado x3 (4 manobras)', { type: 'combo', banked: true, mult: 3, count: 4, points: 4200 }, { dur: 3.2 }),
  'ev:combo-fechado-simples': evento('combo fechado de uma manobra', { type: 'combo', banked: true, mult: 1, count: 1, points: 400 }, { dur: 2.4 }),
  'ev:combo-perdido': evento('combo perdido', { type: 'combo', banked: false, mult: 3, count: 4, points: 0 }, { dur: 1.2 }),
  'ev:ui-open': evento('ui:open', { type: 'ui:open' }, { dur: 1.4 }),
  'ev:ui-error': evento('ui:error', { type: 'ui:error' }, { dur: 1.2 }),
  'ev:ui-level': evento('ui:level', { type: 'ui:level' }, { dur: 2.6 }),
  // ---- afinação do retorno musical
  'manobras-em-serie': {
    ...evento('cinco manobras comuns seguidas no mesmo combo (o grau sobe)', [0, 1, 2, 3, 4].map(() => ({ type: 'trick', quality: 0.4, points: 300 })), { passo: 0.6, dur: 3.6, faixa: 'arrebentacao' }),
    trechos: { n1: [0.25, 0.8], n2: [0.85, 1.4], n3: [1.45, 2.0], n4: [2.05, 2.6], n5: [2.65, 3.2] },
  },
  ...Object.fromEntries(FAIXAS.map((f) => ['tom:' + f.id, evento('manobra comum com "' + f.nome + '" tocando (nota = tônica de ' + f.tom + ')', { type: 'trick', quality: 0.4, points: 300 }, { faixa: f.id, dur: 1.4 })])),
  // ---- interface pelos nomes do jogo
  'ui-nomes': {
    ...evento('audio.ui() com cada nome', ['toque', 'abrir', 'voltar', 'confirmar', 'erro', 'nivel', 'recorde', 'contagem'].map((n) => (a) => a.ui(n, n === 'contagem' ? 3 : undefined)), { passo: 0.8, dur: 7, cena: 'menu' }),
    trechos: Object.fromEntries(['toque', 'abrir', 'voltar', 'confirmar', 'erro', 'nivel', 'recorde', 'contagem'].map((n, i) => [n, [0.25 + i * 0.8, 0.25 + i * 0.8 + 0.7]])),
  },
  // ---- volumes independentes (música, efeitos, ambiente)
  ...Object.fromEntries([['vol-tudo', { music: 0, sfx: 1, ambience: 1 }], ['vol-so-ambiente', { music: 0, sfx: 0, ambience: 1 }], ['vol-so-efeitos', { music: 0, sfx: 1, ambience: 0 }], ['vol-nada', { music: 0, sfx: 0, ambience: 0 }]].map(([nome, vol]) => [nome, {
    desc: 'curva forte perto do curl + eventos, volumes ' + JSON.stringify(vol), dur: 6,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(vol); },
    quadro: (() => {
      const ag = agenda([[3, (a) => { a.onEvent({ type: 'turn', power: 0.9, dir: 1 }); a.ui('confirmar'); }]]);
      return (a, t) => { ag(a, t); return E({ speed: 10, rail: 0.8, gforce: 2.2, curlDist: 4, phi: 0.2, sig: 0.9 }); };
    }), fabrica: true,
    trechos: { estavel: [1.5, 2.95], evento: [3, 3.8] },
  }])),
  'vol-posicional': {
    desc: 'forma posicional antiga setVolumes(0, 0): efeitos e ambiente calados', dur: 3,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 0); },
    quadro: () => E({ speed: 10, rail: 0.8, gforce: 2.2, curlDist: 4 }),
    trechos: { estavel: [1, 3] },
  },
  // ---- por onda: nada pode ficar preso
  'oceano-onda': { desc: 'só o mar, na cena de onda, sem surfista', dur: 8, prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 1); }, quadro: () => null, trechos: { estavel: [1.5, 8], solto: [4.2, 5.95] } },
  'endRide': {
    desc: 'tubo fundo com borda; endRide() aos 3 s com o jogo ainda mandando o mesmo estado; startRide() aos 6 s', dur: 9,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 1); a.startRide({ side: -1, wave: { height: 1.8 } }); },
    quadro: (() => {
      const ag = agenda([[3, (a) => a.endRide()], [6, (a) => a.startRide({ side: 1, wave: { height: 1.8 } })]]);
      return (a, t) => { ag(a, t); return E({ speed: 10, rail: 0.9, gforce: 2.5, covered: true, tubeDepth: 0.8, curlDist: 2, phi: 0.4, sig: 1 }); };
    }), fabrica: true,
    trechos: { tubo: [1.5, 2.95], soltando: [2.99, 3.6], solto: [4.2, 5.95], volta: [7.5, 9] },
  },
  'reinicio-na-queda': {
    desc: 'debaixo d\'água; aos 3 s o jogador reinicia (endRide + startRide) e volta a planar', dur: 7,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(0, 1); a.startRide({ side: -1, wave: { height: 1.5 } }); },
    quadro: (() => {
      const ag = agenda([[3, (a) => { a.endRide(); a.startRide({ side: -1, wave: { height: 1.5 } }); }]]);
      return (a, t) => { ag(a, t); return t < 3 ? E({ phase: 'wipeout', speed: 2, curlDist: -1, inFoam: true }) : E({ speed: 9, rail: 0.3, gforce: 1.4, curlDist: 8, phi: -0.3 }); };
    }), fabrica: true,
    trechos: { submerso: [1.5, 2.95], troca: [2.99, 3.6], face: [4.5, 7] },
  },
  'resultado-com-estado': {
    desc: 'cena resultado com o jogo ainda mandando estado de tubo e eventos do mundo (devem ser ignorados)', dur: 6,
    prepara: (a) => { a.setScene('resultado'); a.setVolumes(0, 1); },
    quadro: (() => {
      const ag = agenda([[3, (a) => { a.onEvent({ type: 'wipeout', cause: 'labio' }); a.onEvent({ type: 'turn', power: 1, dir: 1 }); }]]);
      return (a, t) => { ag(a, t); return E({ speed: 10, rail: 0.9, gforce: 2.5, covered: true, tubeDepth: 0.8, curlDist: 2 }); };
    }), fabrica: true,
    trechos: { estavel: [1.5, 2.95], evento: [3, 4] },
  },
  'oceano-resultado': { desc: 'só o mar, na cena de resultado', dur: 6, prepara: (a) => { a.setScene('resultado'); a.setVolumes(0, 1); }, quadro: () => null, trechos: { estavel: [1.5, 2.95], evento: [3, 4] } },
  'lado-direita': fixo('startRide com side −1 (direita): curl à direita da tela', E({ curlDist: 12, phi: -0.3, sig: 0.8, side: 1 }), { solo: ['onda'], ride: { side: -1, wave: { height: 1.5 } } }),
  'lado-esquerda': fixo('startRide com side +1 (esquerda): curl à esquerda da tela', E({ curlDist: 12, phi: -0.3, sig: 0.8, side: -1 }), { solo: ['onda'], ride: { side: 1, wave: { height: 1.5 } } }),
  'onda-pequena': fixo('onda de 0,6 m, curl em cima', E({ curlDist: 1.5, phi: 0.6, sig: 1 }), { solo: ['onda'], ride: { side: -1, wave: { height: 0.6 } } }),
  'onda-grande': fixo('onda de 3 m, curl em cima', E({ curlDist: 1.5, phi: 0.6, sig: 1 }), { solo: ['onda'], ride: { side: -1, wave: { height: 3 } } }),
  // ---- replay: o mundo soa, o retorno de manobra/combo não
  'replay-manobra': evento('replay: trick excelente + combo fechado (devem ficar mudos)', [{ type: 'trick', quality: 0.95, points: 1400 }, { type: 'combo', banked: true, mult: 3, count: 4, points: 4200 }], { cena: 'replay', dur: 2 }),
  'replay-curva': evento('replay: turn forte (deve soar)', { type: 'turn', power: 1, dir: 1 }, { cena: 'replay', dur: 2 }),
  // ---- música reagindo às cenas
  'musica-cenas': {
    // "Sol na Varanda": a introdução vai até 8,1 s; as cenas só mudam depois, já no verso (16 s em diante)
    desc: 'a mesma faixa em menu → onda → tubo → pausa → resultado', dur: 40,
    prepara: (a) => { a.setScene('menu'); a.setVolumes(1, 0); a.music.play('sol-na-varanda'); },
    quadro: (() => {
      const ag = agenda([[16, (a) => a.setScene('onda')], [28, (a) => a.setScene('pausa')], [33, (a) => a.setScene('resultado')]]);
      return (a, t) => { ag(a, t); if (t >= 16 && t < 28) return E({ covered: t >= 22, tubeDepth: 0.7, speed: 9 }); return null; };
    }), fabrica: true, fps: 30,
    trechos: { menu: [9, 16], onda: [17.5, 22], tubo: [23.5, 28], pausa: [29.5, 33], resultado: [34.5, 40] },
  },
  // ---- pior caso de mixagem
  'mix-cheio': {
    desc: 'tudo ao mesmo tempo: música cheia, tubo, cuspe, manobra excelente, curva forte e queda', dur: 8,
    prepara: (a) => { a.setScene('onda'); a.setVolumes(1, 1); a.music.play('batuque-do-farol'); },
    quadro: (() => {
      const tudo = (a) => {
        a.onEvent({ type: 'tubeOut', time: 5, clean: true }); a.onEvent({ type: 'trick', quality: 1, points: 2000 }); a.onEvent({ type: 'combo', banked: true, mult: 6, count: 8, points: 20000 });
        a.onEvent({ type: 'turn', power: 1, dir: 1 }); a.onEvent({ type: 'land', quality: 0.1 }); a.onEvent({ type: 'wipeout' }); a.onEvent({ type: 'ui:record' });
      };
      const ag = agenda([[3, tudo], [3.5, tudo], [5, tudo]]);
      return (a, t) => { ag(a, t); return E({ speed: 14, rail: 1, gforce: 4, slide: 1, covered: t < 5, tubeDepth: 0.3, curlDist: 0.5, phi: 0.8, sig: 1, inFoam: true, phase: t > 5.5 ? 'wipeout' : 'face' }); };
    }), fabrica: true, fps: 30,
    trechos: { tudo: [0.5, 8], pancada: [3, 4.2] },
  },
  // ---- amostras para um humano ouvir (exportadas em WAV por tests/e2e/audio-amostras.cjs)
  'amostra-eventos': {
    desc: 'os eventos da simulação em fila, um por segundo, sobre uma face calma', dur: 20,
    prepara: (a) => { a.setVolumes({ music: 0, sfx: 1, ambience: 0.5 }); a.startRide({ side: -1, wave: { height: 1.5 } }); a.setScene('onda'); },
    quadro: (() => {
      const fila = [
        { type: 'takeoff' }, { type: 'turn', power: 0.3, dir: 1 }, { type: 'turn', power: 1, dir: -1 }, { type: 'pump', quality: 0.8 }, { type: 'lip', quality: 0.9, late: 0.2 },
        { type: 'launch' }, { type: 'land', quality: 0.95, airHeight: 1.6 }, { type: 'land', quality: 0.15, airHeight: 1.2 }, { type: 'tubeIn' }, { type: 'tubeOut', time: 3.5, clean: true },
        { type: 'floaterIn' }, { type: 'floaterOut', clean: true }, { type: 'trick', quality: 0.4, points: 300 }, { type: 'trick', quality: 0.7, points: 700 },
        { type: 'trick', quality: 0.95, points: 1500 }, { type: 'combo', banked: true, mult: 3, count: 3, points: 5000 }, { type: 'combo', banked: false }, { type: 'wipeout', cause: 'labio', speed: 9 },
      ];
      const ag = agenda(fila.map((e, i) => [1 + i, (a) => a.onEvent(e)]));
      return (a, t) => { ag(a, t); return E({ speed: 8, rail: 0.1, gforce: 1.1, curlDist: 10, phi: -0.4 }); };
    }), fabrica: true,
    trechos: { tudo: [0.5, 20] },
  },
  // ---- demonstração para ouvir
  'amostra-celular': {
    desc: 'rodada 2: face → tubo (4 s) → cuspe e manobra → face → queda com combo perdido → submerso; sem música, volumes padrão', dur: 14.6,
    prepara: (a) => { a.setVolumes({ music: 0, sfx: 0.9, ambience: 0.8 }); a.startRide({ side: -1, wave: { height: 1.8 } }); a.setScene('onda'); },
    quadro: (() => {
      const ev = (t, e) => [t, (a) => a.onEvent({ t, ...e })];
      const ag = agenda([
        ev(1.4, { type: 'turn', power: 0.7, dir: 1 }),
        ev(3.0, { type: 'tubeIn' }), ev(7.0, { type: 'tubeOut', time: 4, clean: true }),
        ev(7.05, { type: 'trick', id: 'tubo', name: 'Tubo', family: 'tubo', points: 1470, quality: 0.72, crit: 0.9, repeat: 1, count: 1, time: 4 }),
        ev(8.3, { type: 'turn', power: 0.9, dir: -1 }),
        ev(9.5, { type: 'wipeout', cause: 'lip', speed: 9 }), ev(9.5, { type: 'combo', banked: false, points: 2205, mult: 1.5, count: 1 }),
        [13, (a) => { a.onEvent({ type: 'end', reason: 'wipeout' }); a.endRide(); a.setScene('resultado'); }],
      ]);
      const curva = (t, t0, forca) => { const x = (t - t0) / 0.9; return x > 0 && x < 1 ? Math.sin(Math.PI * x) * forca : 0; };
      return (a, t) => {
        ag(a, t);
        if (t >= 13) return null;
        if (t >= 9.5) return E({ phase: 'wipeout', speed: 2, curlDist: -1, inFoam: true });
        const tubo = t >= 3 && t < 7, rail = curva(t, 1.3, 0.7) - curva(t, 8.2, 0.9);
        return E({ speed: tubo ? 11 : 9.5, rail: tubo ? 0.15 : rail, gforce: 1 + Math.abs(rail) * 2, curlDist: tubo ? 2 : 6, covered: tubo, tubeDepth: tubo ? Math.min(0.85, (t - 3) * 0.45) : 0, phi: tubo ? 0.4 : -0.3, sig: 1 });
      };
    }), fabrica: true,
    trechos: { face: [1.8, 2.95], tubo: [4.2, 6.95], saida: [7, 8], impacto: [9.5, 10.1], submerso: [10.6, 12.95], tudo: [0.3, 14.3] },
  },
  'demo-onda': {
    desc: 'uma onda inteira encenada, com música: drop, curvas, tubo, cuspe, aéreo, pouso, queda', dur: 24,
    // volumes padrão do jogo (música 60%, efeitos 90%, mar e vento 80%) e o mesmo ciclo de chamadas do jogo
    prepara: (a) => { a.setVolumes({ music: 0.6, sfx: 0.9, ambience: 0.8 }); a.startRide({ side: -1, wave: { height: 1.8 } }); a.setScene('onda'); a.music.play('arrebentacao'); },
    quadro: (() => {
      const ev = (t, e) => [t, (a) => a.onEvent({ t, ...e })];
      const ag = agenda([
        ev(1.0, { type: 'takeoff' }),
        ev(3.2, { type: 'turn', power: 0.5, dir: 1 }), ev(4.6, { type: 'turn', power: 0.9, dir: -1 }), ev(4.7, { type: 'trick', quality: 0.5, points: 400 }),
        ev(6.2, { type: 'turn', power: 1, dir: 1 }), ev(6.3, { type: 'trick', quality: 0.75, points: 800 }),
        ev(8.0, { type: 'tubeIn' }), ev(12.0, { type: 'tubeOut', time: 4, clean: true }), ev(12.1, { type: 'trick', quality: 0.97, points: 1800 }),
        ev(13.3, { type: 'combo', banked: true, mult: 3, count: 3, points: 9000 }),
        ev(14.5, { type: 'launch' }), ev(15.7, { type: 'land', quality: 0.9, airTime: 1.2, airHeight: 1.8 }), ev(15.75, { type: 'trick', quality: 0.9, points: 1500 }),
        ev(17.2, { type: 'turn', power: 0.8, dir: -1 }),
        ev(18.5, { type: 'wipeout', cause: 'labio', speed: 9 }), ev(18.6, { type: 'combo', banked: false, mult: 1, count: 1, points: 0 }),
        [22, (a) => { a.onEvent({ type: 'end', reason: 'wipeout' }); a.endRide(); a.setScene('resultado'); }],
      ]);
      const curva = (t, t0, forca) => { const x = (t - t0) / 0.9; return x > 0 && x < 1 ? Math.sin(Math.PI * x) * forca : 0; };
      return (a, t) => {
        ag(a, t);
        if (t < 1 || t >= 22) return null;
        if (t >= 18.5) return E({ phase: 'wipeout', speed: 2, curlDist: -1, inFoam: true });
        const tubo = t >= 8 && t < 12, ar = t >= 14.5 && t < 15.7;
        const rail = curva(t, 3, 0.5) - curva(t, 4.4, 0.9) + curva(t, 6, 1) - curva(t, 17, 0.8);
        return E({
          phase: t < 2.2 ? 'drop' : ar ? 'air' : 'face', speed: t < 2.2 ? 4 + (t - 1) * 5 : tubo ? 11 : 9 + Math.sin(t * 1.3),
          rail: ar ? 0 : rail, gforce: ar ? 0 : 1 + Math.abs(rail) * 2, slide: Math.abs(curva(t, 6.2, 0.6)),
          curlDist: tubo ? 2 : 6 + 4 * Math.sin(t * 0.7), covered: tubo, tubeDepth: tubo ? Math.min(0.8, (t - 8) * 0.35) : 0, phi: tubo ? 0.5 : -0.4, sig: 0.9,
        });
      };
    }), fabrica: true,
    trechos: { tudo: [0.5, 24] },
  },
};
// Pior caso do retorno musical, com eventos no formato real do placar: três manobras excelentes de famílias
// diferentes em 2 s (cada uma com a sua cavada 70 ms antes) e o combo fechando logo depois; e a rajada (três em 0,3 s).
const tres = (dt) => {
  const fam = [['snap', 'Snap'], ['aereo', 'Aéreo'], ['tubo', 'Tubo']], l = [];
  fam.forEach(([family, name], i) => {
    l.push([0.25 + i * dt, (a) => a.onEvent({ type: 'trick', t: i * dt, id: 'cavada', name: 'Cavada', family: 'cavada', points: 120, quality: 0.9, crit: 0.8, repeat: 1, count: 1 })]);
    l.push([0.25 + i * dt + 0.07, (a) => a.onEvent({ type: 'trick', t: i * dt + 0.07, id: family, name, family, points: 1500, quality: 0.95, crit: 0.9, repeat: 1, count: 1 })]);
  });
  l.push([0.25 + 2 * dt + 0.6, (a) => a.onEvent({ type: 'combo', t: 2 * dt + 0.6, banked: true, points: 11250, mult: 2.5, count: 3 })]);
  return l;
};
for (const [nome, dt] of [['ev:tres-em-2s', 0.7], ['ev:tres-em-rajada', 0.1]]) {
  ROTEIROS[nome] = {
    desc: 'três manobras excelentes ' + (dt > 0.3 ? 'em 2 s' : 'em 0,3 s') + ' (com cavadas) e o combo fechando', dur: 5.2, fabrica: true,
    prepara: (a) => { a.setScene('onda'); a.setVolumes({ music: 0.0001, sfx: 1, ambience: 1 }); solo(a, []); a.music.play('arrebentacao'); },
    quadro: () => { const ag = agenda(tres(dt)); return (a, t) => { ag(a, t); return null; }; },
    trechos: { antes: [0, 0.24], som: [0.25, 5.1] },
  };
}
for (const f of FAIXAS) ROTEIROS['faixa:' + f.id] = faixaInteira(f.id);
// O chiado de vinil de "Areia Morna" é feito de estalos de propósito: esta variante cala só esse canal,
// para provar que todos os estalos detectados na faixa vêm dele (e de nenhum outro lugar).
ROTEIROS['areia-morna-sem-chiado'] = {
  ...faixaInteira('areia-morna'), desc: 'Areia Morna com o canal de chiado de vinil calado', dur: 40, porCompasso: null,
  prepara: (a) => { a.setScene('menu'); a.setVolumes(1, 0); a.music.play('areia-morna'); a.debug.grafo.mus.atual.canais.chiado.nivel.gain.value = 0; },
  trechos: { tudo: [0.2, 40] },
};
ROTEIROS['areia-morna-com-chiado'] = { ...faixaInteira('areia-morna'), desc: 'Areia Morna, mesmos 40 s, com o chiado', dur: 40, porCompasso: null, trechos: { tudo: [0.2, 40] } };

/** Roda um roteiro e devolve as medições (e, se pedido, um WAV em base64 do trecho [wav.t0, wav.t1]). */
export async function medir(nome, o = {}) {
  const r = ROTEIROS[nome];
  if (!r) throw new Error('roteiro desconhecido: ' + nome);
  const t0 = performance.now();
  const quadro = r.fabrica ? r.quadro() : r.quadro;
  const res = await renderOffline({ dur: o.dur || r.dur, sr: o.sr || 44100, fps: r.fps || 60, prepara: r.prepara, quadro, log: !!r.log });
  const { L, R, sr, audio } = res;
  const out = { nome, desc: r.desc, dur: L.length / sr, renderMs: Math.round(performance.now() - t0), trechos: {} };
  out.total = estatisticas(L, R, sr, 0, L.length / sr);
  for (const k in r.trechos || {}) out.trechos[k] = estatisticas(L, R, sr, r.trechos[k][0], Math.min(r.trechos[k][1], L.length / sr));
  let cel = null;
  if (o.celular) {
    // a mesma saída ouvida em fone (estéreo, faixa inteira) e pelo modelo de alto-falante de celular
    cel = modeloCelular(L, R, sr, 450);
    const cel7 = modeloCelular(L, R, sr, 700);
    const kF = [pesoK(L, sr), pesoK(R, sr)], kc = pesoK(cel, sr), kc7 = pesoK(cel7, sr);
    const um = (t0, t1) => {
      const fone = nivelK(kF, sr, t0, t1), c = nivelK([kc, kc], sr, t0, t1), c7 = nivelK([kc7, kc7], sr, t0, t1);
      const e = estatisticas(cel, cel, sr, t0, t1);
      return {
        fone, celular: { ...c, rmsDb: e.rmsDb, picoDb: e.picoDb, centroide: e.centroide, bandas: e.bandas, crista: e.crista, f13: e.f13,
          eco43: o.eco ? autocorrelacao(cel, sr, t0, t1, 0.043) : undefined, eco79: o.eco ? autocorrelacao(cel, sr, t0, t1, 0.079) : undefined },
        perda: { lk: +(fone.lk - c.lk).toFixed(2), m: +(fone.m - c.m).toFixed(2) },
        perda700: { lk: +(fone.lk - c7.lk).toFixed(2), m: +(fone.m - c7.m).toFixed(2) },
      };
    };
    out.total.voz = um(0, L.length / sr);
    for (const k in r.trechos || {}) out.trechos[k].voz = um(r.trechos[k][0], Math.min(r.trechos[k][1], L.length / sr));
  }
  if (r.janelas) out.janelas = rmsJanelas(L, R, sr, r.janelas, 1);
  if (r.porCompasso) {
    const pc = r.porCompasso;
    out.compassos = [];
    for (let c = 0; c < pc.n; c++) {
      const a = pc.t0 + c * pc.compasso, b = a + pc.compasso;
      if (b > L.length / sr) break;
      const jan = rmsJanelas(L, R, sr, pc.compasso, a, b + 1e-6);
      out.compassos.push(jan[0]);
    }
    out.secoes = pc.secoes.map((s) => {
      const v = out.compassos.slice(s.c0, s.c0 + s.n);
      const st = estatisticas(L, R, sr, pc.t0 + s.c0 * pc.compasso, pc.t0 + (s.c0 + s.n) * pc.compasso);
      return { nome: s.nome, compassos: s.n, rmsDb: st.rmsDb, picoDb: st.picoDb, centroide: st.centroide, min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null };
    });
    // a volta: os compassos depois do fim têm de ter som (a faixa repete)
    const fim = pc.t0 + pc.n * pc.compasso;
    if (fim + 2 < L.length / sr) out.repeticao = estatisticas(L, R, sr, fim + 0.5, Math.min(L.length / sr, fim + 5));
  }
  const g = audio.debug.grafo;
  out.motor = { vozesMusicaMax: g.mus.maxVozes, vozesEfeitosMax: g.evs.maxAtivos, reancoras: g.mus.reancoras, rendersTardios: g.mus.rendersTardios, erros: { ...audio.debug.erros } };
  if (r.log && g.mus.log) out.log = o.comLog ? g.mus.log : { notas: g.mus.log.length };
  if (r.faixa && g.mus.log) {
    // pontualidade do agendador na primeira passada: hora marcada de cada nota − hora da partitura tem de ser constante
    const evs = partitura(r.faixa).eventos, lg = g.mus.log;
    let ancora = null, desvio = 0, n = 0;
    for (let i = 0; i < lg.length && i < evs.length && lg[i].volta === 0; i++) {
      const d = lg[i].t - evs[i].t;
      if (ancora == null) ancora = d;
      desvio = Math.max(desvio, Math.abs(d - ancora)); n++;
    }
    out.agenda = { notas: n, notasNaPartitura: evs.length, desvioMaxMs: +(desvio * 1000).toFixed(4) };
  }
  // roteiros com simulação por dentro (robô) contam o que aconteceu: eventos reais, o que soou, vozes por quadro
  if (quadro && quadro.relato) out.relato = quadro.relato({ L, R, sr, audio, nivel: (a, b) => estatisticas(L, R, sr, Math.max(0, a), Math.min(b, L.length / sr)) });
  if (o.wav) {
    const w = o.wav === true ? {} : o.wav;
    out.wav = base64(wav16(L, R, sr, w.t0 || 0, w.t1 == null ? L.length / sr : w.t1));
    if (w.celular) { const c = cel || modeloCelular(L, R, sr, 450); out.wavCelular = base64(wav16(c, c, sr, w.t0 || 0, w.t1 == null ? L.length / sr : w.t1)); }
  }
  return out;
}

export { validarDetector };
