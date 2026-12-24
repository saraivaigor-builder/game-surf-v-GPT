// Motor de áudio do MARÉ ALTA. Tudo sintetizado em tempo real com Web Audio API: sem arquivos,
// sem amostras externas, sem rede.
//
//   const audio = createAudio();
//   audio.unlock()                              dentro de um gesto do usuário; idempotente
//   audio.setVolumes({ music, sfx, ambience })  0..1 cada; chave ausente fica como está
//   audio.setVolumes(musica, efeitos, ambiente) forma posicional (sem o 3º, "efeitos" vale para os dois)
//                                               música | efeitos = prancha, borda, manobras, pouso, queda, interface |
//                                               ambiente = mar, onda, vento, tubo, debaixo d'água. Curva: ganho = v (linear)
//   audio.setScene('menu'|'onda'|'resultado'|'pausa'|'replay')     audio.scenes lista as cenas
//   audio.startRide(ride) / audio.endRide()     começo e fim de cada onda (zera/solta o que é por onda)
//   audio.frame(state, dtReal)                  por quadro, com o SurferState (ou null fora da onda)
//   audio.onEvent(ev)                           eventos da simulação, de pontuação e de interface
//   audio.ui('toque'|'abrir'|'voltar'|'confirmar'|'erro'|'nivel'|'recorde'|'contagem', dados?)
//   audio.music.play(id) / next() / stop() / list() / current() / pick(momento, beachId)
//   audio.suspend() / audio.resume()            app em segundo plano: silêncio imediato, sem estalo
//   audio.setStereo(v)                          lado da TELA em que o curl aparece: +1 direita, −1 esquerda, null = pelo lado da onda
//   audio.getState() / audio.dispose()
//
// Regra da casa: áudio nunca derruba o jogo. Todo método público é protegido; se o aparelho
// bloquear o som (chave de silencioso, webview, política de autoplay), o jogo segue mudo.
import { clamp } from '../core/math.js';
import { BEACHES } from '../data/beaches.js';
import { rngFn } from './dsp.js';
import { renderNoise, renderBubbles } from './timbres.js';
import { Camadas } from './camadas.js';
import { Eventos, UI_NOMES } from './eventos.js';
import { Musica } from './musica.js';
import { FAIXAS } from './faixas.js';

/** Por cena: nível da música, passa-baixa da música (0 = aberto), nível do mundo, e se o surfista soa. */
const CENAS = {
  menu: { musica: 1.0, musLP: 0, mundo: 0.85, onda: false },
  onda: { musica: 0.6, musLP: 9000, mundo: 1.0, onda: true },
  replay: { musica: 0.75, musLP: 12000, mundo: 0.95, onda: true },
  resultado: { musica: 0.9, musLP: 0, mundo: 0.75, onda: false },
  pausa: { musica: 0.3, musLP: 1500, mundo: 0.1, onda: true },
};

/** Compressor do master. `pos` desfaz o ganho automático do nó (+3,33 dB medidos no Chromium com estes valores). */
/**
 * Curva dos controles de volume (0..1 → ganho): linear em amplitude. 100% = 0 dB, 80% ≈ −1,9 dB, 60% ≈ −4,4 dB,
 * 50% = −6 dB, 25% = −12 dB, 0 = silêncio. A mixagem foi calibrada nos padrões do jogo (música 60%, efeitos 90%,
 * mar e vento 80%), que dão ≈ −19 a −20 dBFS RMS com tudo tocando; em 100% o limitador segura o teto.
 */
const curva = (v) => v;
const COMP = { threshold: -12, knee: 10, ratio: 4, attack: 0.004, release: 0.2, pos: 1.0 };

/** Trilha sugerida: cada região tem um par de faixas (as praias alternam entre elas) e uma faixa de menu. */
const PARES = { noronha: ['batuque-do-farol', 'mare-mansa'], rj: ['arrebentacao', 'sol-na-varanda'], sp: ['mare-mansa', 'areia-morna'] };
const MENU = { noronha: 'batuque-do-farol', rj: 'sol-na-varanda', sp: 'areia-morna' };
const MOMENTOS = { menu: 'menu', inicio: 'menu', surf: 'surf', onda: 'surf', replay: 'surf', resultado: 'resultado', result: 'resultado' };

/** Eventos que não são "do mundo": passam mesmo fora da onda. */
const ehRetorno = (tipo) => tipo === 'trick' || tipo === 'combo' || tipo.slice(0, 3) === 'ui:';

const relogio = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function curvaSuave() {
  // limitador de segurança: linear até 0,5; joelho de tanh; teto absoluto de 0,83 (−1,6 dBFS)
  const n = 2049, c = new Float32Array(n), a = 0.39;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, ax = Math.abs(x);
    c[i] = Math.sign(x) * (ax <= 0.5 ? ax : 0.5 + a * Math.tanh((ax - 0.5) / a));
  }
  return c;
}

function hashTexto(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/**
 * Faixa sugerida para um momento ('menu' | 'surf' | 'resultado') numa praia. Determinístico por praia.
 * Noronha → samba-reggae/reggae; RJ → surf rock/indie; SP → reggae/lo-fi. Aceita id de praia ou de região.
 */
export function pickTrack(momento, beachId) {
  const m = MOMENTOS[momento] || 'menu', id = beachId == null ? '' : String(beachId);
  const praia = BEACHES.find((b) => b.id === id);
  const reg = praia ? praia.region : PARES[id] ? id : null;
  if (!reg) {
    if (m === 'menu') return 'sol-na-varanda';
    if (m === 'resultado') return 'areia-morna';
    return id ? FAIXAS[hashTexto(id) % FAIXAS.length].id : 'arrebentacao';
  }
  if (m === 'menu') return MENU[reg];
  const k = praia ? BEACHES.filter((b) => b.region === reg).indexOf(praia) % 2 : 0;
  return PARES[reg][m === 'surf' ? k : 1 - k];
}

/**
 * @param {{context?:BaseAudioContext, seed?:number, autoGestos?:boolean, log?:boolean}} [opts]
 *   context: contexto injetado (OfflineAudioContext na medição). Com ele o grafo nasce pronto e não há temporizadores.
 */
export function createAudio(opts = {}) {
  const injetado = !!opts.context;
  const rnd = rngFn(opts.seed || 20261224);
  let ctx = opts.context || null;
  let G = null;                       // grafo montado
  let cena = 'menu';
  let volM = 0.6, volE = 0.9, volA = 0.8;   // os mesmos padrões do perfil do jogo
  let querFaixa = null, querTocar = false;
  let desbloqueado = false, falhou = false, mudo = false;
  const suspensos = new Set();
  let timer = null, tSusp = null;
  let dormiu = false, ultAcorda = 0;   // o contexto foi suspenso por ordem do próprio motor (ver vigia)
  let acum = 0, ultFrame = 0, temEstado = false, ultFase = null;
  let porta = 'livre';                // 'livre' (ninguém chamou startRide), 'onda', 'fechada' (depois de endRide)
  let ladoOnda = null, ladoFixo = null, porte = 0.5;
  const erros = {};
  const ouvintes = [];

  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  function seguro(nome, fn, padrao) {
    return (...args) => {
      try { return fn(...args); } catch (e) {
        if (!erros[nome]) { erros[nome] = String(e && e.message || e); if (dev && typeof console !== 'undefined') console.warn('[áudio] ' + nome + ':', e); }
        return padrao;
      }
    };
  }
  /** O surfista soa agora? Fora da onda (menu, resultado, depois de endRide) estados e eventos do mundo são ignorados. */
  const surfando = () => porta !== 'fechada' && (CENAS[cena] || CENAS.menu).onda !== false;
  const lado = () => (ladoFixo != null ? ladoFixo : ladoOnda);

  // ------------------------------------------------------------ grafo
  function monta() {
    const sr = ctx.sampleRate;
    const topo = Math.min(19000, sr * 0.43);
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const bq = (tipo, f, q = 0.707) => { const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = q; return b; };
    const temPan = typeof ctx.createStereoPanner === 'function';
    const makePan = (v = 0) => { if (!temPan) return g(1); const p = ctx.createStereoPanner(); p.pan.value = v; return p; };

    // master: soma → compressor → compensação → limitador suave → saída (rampa de suspend)
    const soma = g(1);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = COMP.threshold; comp.knee.value = COMP.knee; comp.ratio.value = COMP.ratio;
    comp.attack.value = COMP.attack; comp.release.value = COMP.release;
    const pos = g(COMP.pos);
    const clip = ctx.createWaveShaper(); clip.curve = curvaSuave();
    const saida = g(1);
    soma.connect(comp); comp.connect(pos); pos.connect(clip); clip.connect(saida); saida.connect(ctx.destination);

    // música: entrada → passa-baixa (cena/tubo) → nível de cena → volume
    const musIn = g(1), musLP = bq('lowpass', topo, 0.6), musCena = g(CENAS[cena].musica), musVol = g(curva(volM));
    musIn.connect(musLP); musLP.connect(musCena); musCena.connect(musVol); musVol.connect(soma);

    // mundo: tudo o que passa pelo filtro do tubo/água; direto: o que não passa (ronco do lábio, impactos).
    // Os volumes de ambiente e de efeitos entram antes do filtro, cada um na sua barra.
    const mundo = g(1), lp1 = bq('lowpass', topo), lp2 = bq('lowpass', topo), mundoPos = g(1), direto = g(1);
    const corta = bq('highpass', 38, 0.7), mundoCena = g(CENAS[cena].mundo);
    mundo.connect(lp1); lp1.connect(lp2); lp2.connect(mundoPos); mundoPos.connect(corta); direto.connect(corta);
    corta.connect(mundoCena); mundoCena.connect(soma);
    const ambMundo = g(curva(volA)), ambDireto = g(curva(volA)), sfxMundo = g(curva(volE)), sfxDireto = g(curva(volE));
    ambMundo.connect(mundo); sfxMundo.connect(mundo); ambDireto.connect(direto); sfxDireto.connect(direto);
    const ui = g(0.9), uiVol = g(curva(volE)); ui.connect(uiVol); uiVol.connect(soma);

    // ruídos-base (gerados aqui, uma vez)
    const mk = (chs) => { const b = ctx.createBuffer(chs.length, chs[0].length, sr); chs.forEach((c, i) => b.getChannelData(i).set(c)); return b; };
    const br = renderNoise(sr, 'white', 2.2, 101), ro = renderNoise(sr, 'pink', 4.2, 202), ma = renderNoise(sr, 'brown', 5.3, 303);
    // as bolhas (o buffer mais caro, ~40 ms de síntese) só fazem falta na primeira queda: em tempo real ficam para
    // logo depois do gesto, para o primeiro toque não travar a tela; na medição offline entram já, para ser determinístico
    const fazBolhas = () => mk([renderBubbles(sr, 3.6, 95)]);
    const ruidos = { brancoM: mk([br[0]]), rosaM: mk([ro[0]]), marromM: mk([ma[0]]), rosaS: mk(ro), marromS: mk(ma), bolhas: injetado ? fazBolhas() : null };

    const cam = new Camadas(ctx, ruidos, { amb: ambMundo, ambDireto, sfx: sfxMundo, direto, pos: mundoPos, lp1, lp2 }, makePan);
    if (!ruidos.bolhas && typeof setTimeout !== 'undefined') {
      setTimeout(() => { try { if (G && G.cam === cam) { ruidos.bolhas = fazBolhas(); cam.poeBolhas(ruidos.bolhas); } } catch (e) { erros.bolhas = String(e && e.message || e); } }, 350);
    }
    const mus = new Musica(ctx, musIn, { sync: injetado, makePan, log: !!opts.log });
    const evs = new Eventos(ctx, ruidos, { mundo: sfxMundo, direto: sfxDireto, ui }, makePan, () => mus.harmonia(), rnd);
    cam.mem.lado = lado(); cam.mem.porte = porte;
    if (lado() != null) evs.lado = lado();
    evs.semRetorno = cena === 'replay';
    G = { topo, soma, comp, pos, clip, saida, musIn, musLP, musCena, musVol, mundoCena, mundo, direto, ui,
      vols: { amb: [ambMundo, ambDireto], sfx: [sfxMundo, sfxDireto, uiVol] }, cam, mus, evs, ruidos,
      vMusLP: topo, vMusCena: CENAS[cena].musica };
  }

  function aplicaCena(tc = 0.35) {
    if (!G) return;
    const c = CENAS[cena] || CENAS.menu, t = ctx.currentTime;
    G.mundoCena.gain.setTargetAtTime(c.mundo, t, cena === 'pausa' ? 0.06 : 0.25);
    G.mus.setCena(cena, tc);
    G.evs.semRetorno = cena === 'replay';
    reageMusica(G.cam.ult, t, tc);
  }

  /** A música reage com discrição: recua na onda, abafa no tubo e debaixo d'água. */
  function reageMusica(a, t, tc) {
    const c = CENAS[cena] || CENAS.menu;
    let f = c.musLP || G.topo, m = c.musica;
    if (a && a.tubo > 0.01) { f = Math.exp(Math.log(f) + (Math.log(1100) - Math.log(f)) * a.tubo); m *= 1 - 0.15 * a.tubo; }
    if (a && a.sub) { f = 520; m *= 0.6; }
    if (Math.abs(f - G.vMusLP) > 0.01 * G.vMusLP) { G.vMusLP = f; G.musLP.frequency.setTargetAtTime(f, t, a && a.sub ? 0.06 : tc || 0.15); }
    if (Math.abs(m - G.vMusCena) > 0.004) { G.vMusCena = m; G.musCena.gain.setTargetAtTime(m, t, tc || 0.3); }
  }

  /** Solta as camadas do surfista de uma vez (tubo, borda, vento, submerso) e devolve a música ao normal. */
  function solta() {
    temEstado = false; ultFase = null; acum = 0;
    if (!G) return;
    const t = ctx.currentTime;
    reageMusica(G.cam.soltar(t), t);
  }

  // ------------------------------------------------------------ ciclo de vida
  function tentaRetomar() {
    if (!ctx || injetado || suspensos.size) return;
    if (ctx.state !== 'running') {
      try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* bloqueado: segue mudo */ }
    } else if (mudo) sobe();
  }

  function sobe() {
    if (!G || suspensos.size) return;
    const t = ctx.currentTime, s = G.saida.gain;
    try { s.cancelScheduledValues(t); s.setValueAtTime(mudo ? 0 : s.value, t); s.linearRampToValueAtTime(1, t + 0.09); } catch (e) { s.value = 1; }
    mudo = false;
    if (querTocar && volM > 0.001) G.mus.retomar();
  }

  function unlock() {
    if (injetado) { desbloqueado = true; return true; }
    if (falhou) return false;
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) { falhou = true; return false; }
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
      try { monta(); } catch (e) {
        falhou = true; erros.monta = String(e && e.message || e);
        try { ctx.close(); } catch (e2) { /* tanto faz */ }
        ctx = null; G = null;
        if (dev && typeof console !== 'undefined') console.warn('[áudio] sem som:', e);
        return false;
      }
      ctx.onstatechange = () => { if (ctx && ctx.state === 'running' && mudo && !suspensos.size) sobe(); };
      if (typeof setInterval !== 'undefined') timer = setInterval(vigia, 40);
      instalaOuvintes();
      if (querTocar) G.mus.play(querFaixa || undefined);
      if (volM <= 0.001) G.mus.pausar();
      aplicaCena(0.01);
    }
    desbloqueado = true;
    tentaRetomar();
    try {  // iOS antigo só libera de vez tocando algo dentro do gesto
      const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(0);
    } catch (e) { /* tanto faz */ }
    return true;
  }

  function instalaOuvintes() {
    if (opts.autoGestos === false || typeof window === 'undefined' || !window.addEventListener) return;
    const on = (alvo, tipo, fn) => { alvo.addEventListener(tipo, fn, { capture: true, passive: true }); ouvintes.push([alvo, tipo, fn]); };
    // qualquer gesto retoma um contexto interrompido (ligação, Siri, troca de app no iOS). Nunca pausa nada.
    const gesto = () => { if (desbloqueado) tentaRetomar(); };
    for (const tipo of ['pointerup', 'touchend', 'mouseup', 'keydown', 'click']) on(window, tipo, gesto);
    if (typeof document !== 'undefined') {
      // rede de segurança: aba oculta = silêncio, mesmo que o jogo esqueça de avisar
      on(document, 'visibilitychange', () => { if (document.hidden) suspend('oculto'); else resume('oculto'); });
      on(window, 'pagehide', () => suspend('oculto'));
      on(window, 'pageshow', () => { if (!document.hidden) resume('oculto'); });
    }
  }

  /** Temporizador de fundo: bombeia a trilha e solta as camadas se o jogo parar de mandar quadros. */
  function vigia() {
    if (!G || suspensos.size) return;
    try {
      // suspend() e resume() muito juntos: o ctx.suspend() pedido antes pode completar DEPOIS do resume().
      // Se o contexto dormiu por ordem nossa e ninguém mais quer silêncio, acorda de novo (no máximo 2×/s).
      if (dormiu && ctx.state !== 'running') {
        const agora = relogio();
        if (agora - ultAcorda > 500) { ultAcorda = agora; tentaRetomar(); }
      } else if (dormiu) dormiu = false;
      G.mus.tick();
      if (temEstado && relogio() - ultFrame > 320) solta();
    } catch (e) { erros.vigia = String(e && e.message || e); }
  }

  function suspend(motivo = 'app') {
    suspensos.add(typeof motivo === 'string' ? motivo : 'app');
    if (!G) return;
    const t = ctx.currentTime, s = G.saida.gain;
    try { s.cancelScheduledValues(t); s.setValueAtTime(mudo ? 0 : s.value, t); s.linearRampToValueAtTime(0, t + 0.014); } catch (e) { s.value = 0; }
    mudo = true;
    G.mus.pausar();
    if (!injetado && typeof setTimeout !== 'undefined') {
      clearTimeout(tSusp);
      tSusp = setTimeout(() => {
        if (!suspensos.size || !ctx || ctx.state !== 'running') return;
        try { dormiu = true; const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* segue */ }
      }, 45);
    }
  }

  function resume(motivo = 'app') {
    suspensos.delete(typeof motivo === 'string' ? motivo : 'app');
    if (suspensos.size || !G) return;
    if (!injetado) clearTimeout(tSusp);
    if (!injetado && ctx.state !== 'running') {
      try { const p = ctx.resume(); if (p && p.then) p.then(sobe, () => {}); else sobe(); } catch (e) { /* espera o próximo gesto */ }
    } else sobe();
  }

  // ------------------------------------------------------------ por onda e por quadro
  function startRide(ride) {
    porta = 'onda';
    ladoOnda = ride && typeof ride.side === 'number' ? (ride.side > 0 ? 1 : -1) : null;
    const w = ride && ride.wave;
    const h = w ? (typeof w.height === 'number' ? w.height : typeof w.H0 === 'number' ? w.H0 : w.spec && w.spec.height) : null;
    porte = typeof h === 'number' && isFinite(h) ? clamp((h - 0.6) / 2.4, 0, 1) : 0.5;
    temEstado = false; ultFase = null; acum = 0;
    if (!G) return;
    const t = ctx.currentTime;
    reageMusica(G.cam.novaOnda(lado(), porte, t), t);
    G.evs.novaOnda(lado());
  }

  function endRide() {
    porta = 'fechada';
    if (G) G.evs.novaOnda(null);
    solta();
  }

  function frame(state, dtReal) {
    if (!G) return;
    const dt = typeof dtReal === 'number' && dtReal > 0 && dtReal < 1 ? dtReal : 1 / 60;
    G.mus.tick();
    const st = state && surfando() ? state : null;
    if (st) ultFrame = relogio();
    const fase = st ? st.phase : null;
    acum += dt;
    if (acum < 0.019 && fase === ultFase) return;        // no máximo ~50 atualizações por segundo
    const t = ctx.currentTime;
    if (!st && !temEstado) { acum = 0; return; }         // fora da onda e já solto: nada a fazer
    if (!st) { solta(); return; }
    if (lado() == null && typeof st.side === 'number') G.evs.lado = st.side > 0 ? 1 : -1;
    const a = G.cam.frame(st, acum, t);
    reageMusica(a, t);
    acum = 0; ultFase = fase; temEstado = true;
  }

  function onEvent(ev) {
    if (!G || !ev || typeof ev.type !== 'string') return;
    if (!ehRetorno(ev.type) && !surfando()) return;
    G.evs.onEvent(ev);
  }

  function ui(nome, dados) {
    const tipo = UI_NOMES[nome] || (typeof nome === 'string' && nome.slice(0, 3) === 'ui:' ? nome : null);
    if (!tipo || !G) return;
    G.evs.onEvent(dados && typeof dados === 'object' ? { ...dados, type: tipo } : typeof dados === 'number' ? { type: tipo, n: dados } : { type: tipo });
  }

  function setScene(c) {
    if (!CENAS[c] || c === cena) return;
    cena = c;
    if (!G) return;
    if (!surfando()) solta();
    aplicaCena();
  }

  function setVolumes(a, b, c) {
    const v = (x) => (typeof x === 'number' && isFinite(x) ? clamp(x, 0, 1) : null);
    let m, e, amb;
    if (a && typeof a === 'object') {
      m = v(a.music != null ? a.music : a.musica); e = v(a.sfx != null ? a.sfx : a.efeitos); amb = v(a.ambience != null ? a.ambience : a.ambiente);
    } else { m = v(a); e = v(b); amb = c === undefined ? e : v(c); }
    if (m != null) volM = m;
    if (e != null) volE = e;
    if (amb != null) volA = amb;
    if (!G) return;
    const t = ctx.currentTime;
    G.musVol.gain.setTargetAtTime(curva(volM), t, 0.04);
    for (const n of G.vols.sfx) n.gain.setTargetAtTime(curva(volE), t, 0.04);
    for (const n of G.vols.amb) n.gain.setTargetAtTime(curva(volA), t, 0.04);
    if (volM <= 0.001) G.mus.pausar(); else if (querTocar && !suspensos.size) G.mus.retomar();
  }

  const music = {
    /** Toca a faixa. A mesma faixa já tocando continua de onde está (não reinicia). */
    play: seguro('music.play', (id) => {
      if (id != null && !FAIXAS.some((f) => f.id === id)) return false;
      if (id != null) querFaixa = id;
      querTocar = true;
      if (!G) return false;
      const ok = G.mus.play(querFaixa || undefined);
      if (volM <= 0.001 || suspensos.size) G.mus.pausar();
      return ok;
    }, false),
    next: seguro('music.next', () => {
      const i = FAIXAS.findIndex((f) => f.id === (G && G.mus.current() || querFaixa));
      const id = FAIXAS[(i + 1) % FAIXAS.length].id;
      music.play(id);
      return id;
    }, null),
    stop: seguro('music.stop', () => { querTocar = false; if (G) G.mus.stop(); }),
    list: seguro('music.list', () => FAIXAS.map((f) => ({
      id: f.id, name: f.nome, nome: f.nome, style: f.estilo, estilo: f.estilo, bpm: f.bpm, tom: f.tom, duracao: f.compassos * 240 / f.bpm,
    })), []),
    current: seguro('music.current', () => (G && G.mus.current()) || querFaixa, null),
    pick: seguro('music.pick', pickTrack, 'sol-na-varanda'),
  };

  function getState() {
    return {
      contexto: ctx ? ctx.state : 'nenhum', desbloqueado, falhou, cena, suspenso: suspensos.size > 0, mudo, onda: porta, surfando: surfando(),
      volumes: { music: volM, sfx: volE, ambience: volA }, faixa: music.current(), tocando: !!(G && G.mus.tocando),
      taxa: ctx ? ctx.sampleRate : 0, vozesMusica: G ? G.mus.vozes : 0, vozesEfeitos: G ? G.evs.ativos : 0,
      pendentes: G ? G.mus.pendentes() : 0, erros: { ...erros },
    };
  }

  function dispose() {
    if (timer) clearInterval(timer);
    clearTimeout(tSusp);
    for (const [alvo, tipo, fn] of ouvintes) alvo.removeEventListener(tipo, fn, { capture: true });
    ouvintes.length = 0;
    if (G) { G.cam.parar(); G.mus.stop(); }
    if (ctx && !injetado && ctx.close) { try { ctx.close(); } catch (e) { /* tanto faz */ } }
    G = null; if (!injetado) ctx = null;
  }

  if (injetado) { monta(); desbloqueado = true; }

  return {
    scenes: Object.keys(CENAS),
    unlock: seguro('unlock', unlock, false),
    setVolumes: seguro('setVolumes', setVolumes),
    setScene: seguro('setScene', setScene),
    startRide: seguro('startRide', startRide),
    endRide: seguro('endRide', endRide),
    frame: seguro('frame', frame),
    onEvent: seguro('onEvent', onEvent),
    ui: seguro('ui', ui),
    music,
    suspend: seguro('suspend', suspend),
    resume: seguro('resume', resume),
    getState: seguro('getState', getState, {}),
    /**
     * Lado da tela em que a onda quebra: +1 = curl à direita, −1 = à esquerda, null = automático.
     * O motor já acerta sozinho pelo `ride.side` / `state.side` (curl em −side); isto só fixa à mão.
     */
    setStereo: seguro('setStereo', (s) => {
      ladoFixo = typeof s === 'number' && s !== 0 ? (s > 0 ? -1 : 1) : null;
      if (G) { G.cam.mem.lado = lado(); if (lado() != null) G.evs.lado = lado(); }
    }),
    dispose: seguro('dispose', dispose),
    /** Bancada e testes: acesso ao grafo. Não usar no jogo. */
    debug: { get ctx() { return ctx; }, get grafo() { return G; }, trim: seguro('trim', (nome, v) => { if (G) G.cam.trim(nome, v); }), erros },
  };
}

export const CENAS_AUDIO = Object.keys(CENAS);
