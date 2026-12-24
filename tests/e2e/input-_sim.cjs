'use strict';
// Bancada sem navegador: o InputManager de verdade (camada de toque, esquemas, recentragem de
// decolagem/pouso, quantização) ligado ao simulador de verdade (src/sim), com um DOM de mentira do
// tamanho exato do que o módulo usa. Os "jogadores" abaixo mexem dedos em coordenadas de TELA, como
// uma pessoa: é o teste de que o contrato Intent ↔ física fecha, nos dois lados da onda.
// O relógio do módulo (performance.now) é trocado pelo tempo da simulação, para o teste ser
// determinístico e rodar mais rápido que o tempo real.

const W = 852, H = 393;                       // iPhone 15 em paisagem (px CSS); surf({ screen: [w, h] }) troca
const clock = { t: 1000 };

function node() {
  const L = {};
  return {
    L,
    addEventListener(type, fn) { (L[type] || (L[type] = [])).push(fn); },
    removeEventListener() {},
    fire(type, e) { for (const fn of L[type] || []) fn(e); },
  };
}

function makeDom(w = W, h = H) {
  const surface = Object.assign(node(), {
    nodeType: 1, style: {},
    contains(t) { return t === surface; },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h }),
  });
  const win = Object.assign(node(), {
    innerWidth: w, innerHeight: h, screen: {}, navigator: { getGamepads: () => [] },
    performance: { now: () => clock.t }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  });
  const doc = Object.assign(node(), { visibilityState: 'visible', hidden: false, body: {} });
  return { surface, win, doc };
}

/** Dedos de mentira: disparam os mesmos eventos de toque que o navegador entregaria à superfície. */
class Hand {
  constructor(surface) { this.surface = surface; this.live = new Map(); }
  _ev(type, id) {
    const touches = [...this.live.values()];
    const changed = id == null ? touches : [this.live.get(id) || this._last];
    this.surface.fire(type, { type, cancelable: true, preventDefault() {}, stopPropagation() {}, changedTouches: changed, touches });
  }
  has(id) { return this.live.has(id); }
  down(id, x, y) { this.live.set(id, { identifier: id, clientX: x, clientY: y, target: this.surface }); this._ev('touchstart', id); }
  move(id, x, y) { const t = this.live.get(id); if (!t) return; t.clientX = x; t.clientY = y; this._ev('touchmove', id); }
  up(id) { const t = this.live.get(id); if (!t) return; this._last = t; this.live.delete(id); this._ev('touchend', id); }
  /** Encosta se preciso e leva o dedo até (x, y). */
  put(id, x, y) { if (this.live.has(id)) this.move(id, x, y); else { this.down(id, x, y); } }
  upAll() { for (const id of [...this.live.keys()]) this.up(id); }
}

let mods = null;
async function load() {
  if (mods) return mods;
  const [ride, wave, consts, input] = await Promise.all([
    import('../../src/sim/ride.js'), import('../../src/sim/wave.js'), import('../../src/sim/constants.js'), import('../../src/input/index.js'),
  ]);
  mods = { Ride: ride.Ride, DT: ride.DT, makeWaveSpec: wave.makeWaveSpec, PEAKS: consts.PEAKS, K: consts.K, InputManager: input.InputManager };
  return mods;
}

const DEG = Math.PI / 180;

/** Eixos da face na tela, como view.faceAxesOnScreen(): ângulos em graus, 0° = direita, 90° = cima. */
function axesOf(lineDeg, upDeg) {
  return { line: { x: Math.cos(lineDeg * DEG), y: Math.sin(lineDeg * DEG) }, up: { x: Math.cos(upDeg * DEG), y: Math.sin(upDeg * DEG) } };
}
/** Câmeras medidas pela direção no jogo integrado (ver docs/relatorios/controles.md, seção 4). */
const CAMERAS = {
  paisagemDireita: { side: -1, line: 179, up: [88, 88] },
  retratoDireita: { side: -1, line: 150, up: [31, 39] },
  ipadRetratoEsquerda: { side: 1, line: 29, up: [142, 149] },
};
/**
 * Retrato, como a direção mediu numa direita: linha a 150°, "subir" entre 31° e 39°. Com `breathe` a câmera
 * respira nessa faixa (período de 2,6 s). A esquerda é o espelho exato (x trocado de sinal).
 */
function portraitAxes(side, breathe = true) {
  const out = axesOf(0, 90), m = side < 0 ? 1 : -1;
  return (t) => {
    const up = (35 + (breathe ? 4 * Math.sin(t * 2 * Math.PI / 2.6) : 0)) * DEG, line = 150 * DEG;
    out.line.x = m * Math.cos(line); out.line.y = Math.sin(line); out.up.x = m * Math.cos(up); out.up.y = Math.sin(up);
    return out;
  };
}

/**
 * Retrato como a câmera de verdade se comporta (sonda do jogo integrado, 24/12 02:21 UTC): "subir a face"
 * gira na tela conforme a posição do surfista — no pé da onda a tangente deita, perto do lábio fica em pé.
 * `lo`/`hi` = ângulo de "subir" numa direita em u ≤ 0,1 e em u ≥ 0,9. Medido, espelhado para a direita:
 * iPhone ≈ 12° → 47°; iPad ≈ 20° → 74°. A linha fica a 150°. A esquerda é o espelho exato.
 * A função recebe (t, estado do surfista), como surf() entrega.
 */
function swingAxes(side, lo = 12, hi = 47) {
  const out = axesOf(0, 90), m = side < 0 ? 1 : -1, line = 150 * DEG;
  return (t, st) => {
    const u = st ? st.u : 0.5, k = u <= 0.1 ? 0 : u >= 0.9 ? 1 : (u - 0.1) / 0.8;
    const up = (lo + k * (hi - lo)) * DEG;
    out.line.x = m * Math.cos(line); out.line.y = Math.sin(line); out.up.x = m * Math.cos(up); out.up.y = Math.sin(up);
    return out;
  };
}

function makeRide(M, o) {
  return new M.Ride({ wave: M.makeWaveSpec(M.PEAKS[o.peak || 'parede'], o.seed || 7), seed: o.seed || 7, side: o.side || 1, assist: o.assist == null ? 0.5 : o.assist, K: o.K });
}

/**
 * Surfa uma onda inteira com um jogador roteirizado.
 * @param {object} o
 * @param {'direcao'|'borda'|'umtoque'} o.scheme
 * @param {1|-1} [o.side]   lado da onda na tela (o simulador é o mesmo; só a tela espelha)
 * @param {(ctx:object) => void} o.player  chamado a ~60 Hz com { hand, st, t, side, R, cx, cy, mem, axes }
 * @param {string} [o.peak] @param {number} [o.seed] @param {number} [o.assist] @param {number} [o.maxTime]
 * @param {object} [o.settings]
 * @param {(t:number, st:object) => object|null} [o.axes] câmera: eixos da face na tela no instante t, com o
 *        estado do surfista (vai para getAxes e para ctx.axes, que é o que o jogador "vê"). Sem isso o
 *        gerenciador não recebe getAxes.
 * @param {boolean} [o.blind] com o.axes: o jogador vê a câmera, mas o gerenciador NÃO recebe getAxes
 *        (é o defeito de antes: gesto de retrato lido como câmera lateral)
 * @param {[number, number]} [o.thumb] onde o polegar que dirige encosta, em fração da tela (padrão 0,5 × 0,6)
 * @param {[number, number]} [o.second] onde o segundo dedo encosta, em fração da tela (padrão 0,15 × 0,7)
 * @param {[number, number]} [o.screen] tamanho da tela em px CSS (padrão 852 × 393, paisagem)
 * @param {object} [o.K] constantes da física para esta onda (só para experimentos; o padrão é o K do jogo)
 * @param {boolean} [o.invert] o jogador dirige na água com o polegar espelhado na vertical (para "inverter vertical")
 */
async function surf(o) {
  const M = await load();
  const realNow = performance.now;
  performance.now = () => clock.t;             // o módulo de input passa a viver no tempo da simulação
  clock.t = 1000;                              // cada onda começa no mesmo instante: o resultado não depende da ordem das corridas
  try {
    const side = o.side || 1;
    const [sw, sh] = o.screen || [W, H];
    const dom = makeDom(sw, sh);
    const ride = makeRide(M, o);
    const thumb = o.thumb || [0.5, 0.6], second = o.second || [0.15, 0.7];
    const ctx = { hand: null, st: ride.state, t: 0, side, R: 0, W: sw, H: sh, cx: sw * thumb[0], cy: sh * thumb[1], x2: sw * second[0], y2: sh * second[1], mem: {}, input: null, axes: null, K: o.K || M.K, invert: !!o.invert };
    const cam = o.axes ? () => o.axes(ctx.t, ctx.st) : null;
    const input = new M.InputManager(dom.surface, {
      win: dom.win, doc: dom.doc, feedback: false,
      getState: () => ride.state, getSide: () => side, getAxes: cam && !o.blind ? cam : undefined,
      settings: { scheme: o.scheme, ...(o.settings || {}) },
    });
    const hand = new Hand(dom.surface);
    const R = input.debug().radius;
    ctx.hand = hand; ctx.R = R; ctx.input = input; ctx.axes = cam;
    const events = [], counts = {}, trace = [];
    const rec = { x: [], y: [], a: [], launches: [] };   // o Intent de cada passo: dá para refazer a onda sem o módulo
    let n = 0, uMin = 9, uMax = -9, crossings = 0, zone = 0, flicks = 0, airSteps = 0, maxSpin = 0;
    // "Gesto brusco" pelo critério da física (constantes lidas de K), medido no Intent que o JOGADOR produziu:
    // a direção mudou mais que SNAP_FLICK_COS em ~90 ms, com pressão cheia. (O sinalizador interno do
    // simulador não serve: no fim da onda ele mesmo troca o comando para endireitar para a praia.)
    const look = ride.surfer && ride.surfer.inHist ? ride.surfer.inHist.length >> 1 : 11;
    const pressK = M.K.SNAP_PRESS == null ? 0.85 : M.K.SNAP_PRESS, cosK = M.K.SNAP_FLICK_COS == null ? 0.45 : M.K.SNAP_FLICK_COS;
    const maxSteps = Math.round((o.maxTime || 60) / M.DT);
    while (!ride.done && n < maxSteps) {
      clock.t += M.DT * 1000;
      ctx.t = n * M.DT;
      if (n % 2 === 0) o.player(ctx);
      const it = input.intent();
      rec.x.push(it.steerX); rec.y.push(it.steerY); rec.a.push(it.action);
      if (n >= look && (ride.state.phase === 'face' || ride.state.phase === 'drop')) {
        const ox = rec.x[n - look], oy = rec.y[n - look], om = Math.hypot(ox, oy), im = Math.hypot(it.steerX, it.steerY);
        if (im >= pressK && om >= 0.6 && ox * it.steerX + oy * it.steerY < om * im * cosK) flicks++;
      }
      ride.step(it);
      const st = ride.state;
      if (st.phase === 'face') {
        if (st.u < uMin) uMin = st.u; if (st.u > uMax) uMax = st.u;
        const z = st.u > 0.62 ? 1 : st.u < 0.42 ? -1 : 0;
        if (z !== 0 && z !== zone) { if (zone !== 0) crossings++; zone = z; }
      } else if (st.phase === 'air') { airSteps++; if (Math.abs(st.spin) > maxSpin) maxSpin = Math.abs(st.spin); }
      if (o.trace && n % o.trace === 0) trace.push({ t: +ctx.t.toFixed(2), ph: st.phase, u: +st.u.toFixed(2), hd: +(st.heading * 57.3).toFixed(0), x: it.steerX, y: it.steerY, a: it.action });
      for (const ev of ride.drainEvents()) { counts[ev.type] = (counts[ev.type] || 0) + 1; events.push(ev); if (ev.type === 'launch') rec.launches.push(n); }
      n++;
    }
    hand.upAll();
    input.destroy();
    return {
      time: n * M.DT, done: ride.done, stats: ride.stats, counts, events, trace, rec,
      uMin, uMax, crossings, flicks, airTime: airSteps * M.DT, maxSpin, phase: ride.state.phase, R,
    };
  } finally { performance.now = realNow; }
}

/**
 * Oráculo do backflip, sem conhecer a regra da física: refaz a onda `o` com o Intent gravado em `rec`
 * até a decolagem número `k` e, a partir dali, entrega o comando ideal direto ao simulador — neutro por
 * `delay` segundos e depois "para baixo" cheio, com o segundo dedo (`action`) apertado junto. Devolve se
 * a física iniciou o flip nesse voo.
 * O teste do gesto vira: "sempre que a física aceita o comando ideal atrasado, os dedos também conseguem".
 * Com `action = false` o oráculo puxa SEM o segundo dedo: é a pergunta "a física daria flip só com o
 * polegar?" (só dá se o salto saiu carregado: o Intent gravado até a decolagem é refeito igual).
 */
async function oracleFlip(o, rec, k, delay = 0.15, action = true) {
  const M = await load();
  const ride = makeRide(M, o);
  const at = rec.launches[k];
  const it = { steerX: 0, steerY: 0, action: false };
  for (let n = 0; n <= at; n++) { it.steerX = rec.x[n]; it.steerY = rec.y[n]; it.action = rec.a[n]; ride.step(it); }
  ride.drainEvents();
  it.steerX = 0; it.action = false;
  for (let n = 1; n < 6 / M.DT && !ride.done; n++) {
    const on = n * M.DT >= delay;
    it.steerY = on ? -1 : 0; it.action = on && action;
    ride.step(it);
    for (const ev of ride.drainEvents()) {
      if (ev.type === 'flipStart') return true;
      if (ev.type === 'land' || ev.type === 'wipeout') return false;
    }
  }
  return false;
}

/**
 * Decolagens de uma corrida, com o veredito do oráculo: { pred, can (a física aceitava o flip com o
 * comando ideal), flip (o gesto disparou), warn (saiu o aviso "sem altura para o flip"), quality (do pouso) }.
 * `action` = o comando ideal do oráculo inclui o segundo dedo (padrão) ou não.
 */
async function flights(o, r, delay, action = true) {
  const out = [];
  let cur = null, k = 0;
  for (const e of r.events) {
    if (e.type === 'launch') { cur = { pred: e.pred, charge: e.charge || 0, can: false, flip: false, warn: false, quality: null, k: k++ }; out.push(cur); }
    else if (e.type === 'flipStart' && cur) cur.flip = true;
    else if (e.type === 'warn' && e.kind === 'flip' && cur) cur.warn = true;
    else if (e.type === 'land') { if (cur) cur.quality = e.quality; cur = null; }
  }
  for (const f of out) f.can = await oracleFlip(o, r.rec, f.k, delay, action);
  return out;
}

/**
 * Gerenciador de verdade sobre o DOM de mentira, sem simulador: o teste escreve o estado e o relógio.
 * @returns {{input, hand, state, clock, tick:(ms:number)=>object, close:()=>void, R:number}}
 */
async function bench(o = {}) {
  const M = await load();
  const realNow = performance.now;
  performance.now = () => clock.t;
  clock.t = 1000;
  const dom = makeDom();
  const state = { phase: 'face', side: o.side || 1, u: 0.5, heading: 0, ...(o.state || {}) };
  const input = new M.InputManager(dom.surface, {
    win: dom.win, doc: dom.doc, feedback: false,
    getState: () => (state.none ? null : state), getSide: () => state.side, getAxes: o.getAxes,
    settings: { scheme: 'direcao', ...(o.settings || {}) },
  });
  const hand = new Hand(dom.surface);
  return {
    input, hand, state, clock, R: input.debug().radius,
    /** Avança o relógio e lê o Intent (cópia). */
    tick(ms = 1000 / 60) { clock.t += ms; const it = input.intent(); return { steerX: it.steerX, steerY: it.steerY, action: it.action }; },
    close() { hand.upAll(); input.destroy(); performance.now = realNow; },
  };
}

// ───────────────────────── jogadores (decidem em coordenadas de tela) ─────────────────────────

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/** Sobe quando está baixo, desce quando está alto (histerese). Devolve +1 (subir) ou −1 (descer). */
function wave2(ctx, lo = 0.36, hi = 0.7) {
  const m = ctx.mem;
  if (m.dir == null) m.dir = -1;
  if (ctx.st.u < lo) m.dir = 1; else if (ctx.st.u > hi) m.dir = -1;
  return m.dir;
}

/** Direção: o polegar aponta para onde quer ir, girando aos poucos (8 rad/s, como um polegar rolando). */
function thumbTo(ctx, ang, mag = 1.05) {
  const m = ctx.mem;
  if (m.ang == null) m.ang = ang;
  const d = wrap(ang - m.ang), mx = 8 / 60;
  m.ang += d > mx ? mx : d < -mx ? -mx : d;
  if (!ctx.hand.has(1)) ctx.hand.down(1, ctx.cx, ctx.cy);
  const c = ctx.input.debug().fingers.find((f) => f.id === 1);
  const x0 = c ? c.x0 : ctx.cx, y0 = c ? c.y0 : ctx.cy;
  // ctx.invert: o jogador ligou "inverter vertical" e dirige na água com o polegar espelhado na vertical
  ctx.hand.move(1, x0 + ctx.side * Math.cos(m.ang) * ctx.R * mag, y0 - (ctx.invert ? -1 : 1) * Math.sin(m.ang) * ctx.R * mag);
}

/**
 * Direção com a câmera que o jogador vê (ctx.axes): o polegar aponta, NA TELA, para onde o rumo `ang`
 * (espaço da face) aparece — cos·linha + sen·subir — e gira aos poucos no ângulo de tela (8 rad/s).
 * É o gesto de quem olha a onda e arrasta para onde quer ir; não sabe nada do mapeamento.
 */
function screenThumbTo(ctx, ang, mag = 1.05, rate = 8) {
  const m = ctx.mem, ax = ctx.axes();
  const mir = ctx.side < 0 ? 1 : -1;        // a conta é feita no espelho da direita: os dois lados dão dedos espelhados
  const c = Math.cos(ang), s = Math.sin(ang);
  const want = Math.atan2(c * ax.line.y + s * ax.up.y, mir * (c * ax.line.x + s * ax.up.x));   // ângulo na tela, y para cima
  if (m.scr == null) m.scr = want;
  const d = wrap(want - m.scr), mx = rate / 60;
  m.scr += d > mx ? mx : d < -mx ? -mx : d;
  if (!ctx.hand.has(1)) ctx.hand.down(1, ctx.cx, ctx.cy);
  const f = ctx.input.debug().fingers.find((g) => g.id === 1);
  const x0 = f ? f.x0 : ctx.cx, y0 = f ? f.y0 : ctx.cy;
  ctx.hand.move(1, x0 + mir * Math.cos(m.scr) * ctx.R * mag, y0 - Math.sin(m.scr) * ctx.R * mag);
}

/**
 * Borda: leva o rumo até `want` arrastando para o lado certo; perto do rumo, volta ao centro.
 * O polegar anda a no máximo 600 px/s (um arrasto firme, não um tranco): no Borda, inverter o lado é
 * inverter 180° o comando, e um tranco de ponta a ponta o simulador lê como gesto brusco (snap).
 */
function bordaTo(ctx, want, tol) {
  const e = wrap(want - ctx.st.heading);
  if (!ctx.hand.has(1)) ctx.hand.down(1, ctx.cx, ctx.cy);
  const c = ctx.input.debug().fingers.find((f) => f.id === 1);
  const k = Math.abs(e) < tol ? 0 : Math.min(1, Math.abs(e) / (30 * DEG));
  // girar no sentido anti-horário do espaço da face (rumo crescente) = arrasto para −side na tela
  const target = c.x0 - ctx.side * Math.sign(e) * k * ctx.R * 1.02;
  const step = 600 / 60, d = target - c.x;
  ctx.hand.move(1, c.x + (d > step ? step : d < -step ? -step : d), ctx.cy);
}

const players = {
  /** Nunca toca na tela. */
  parado() {},

  direcao(ctx) {
    if (ctx.st.phase !== 'face' && ctx.st.phase !== 'drop') return;
    thumbTo(ctx, wave2(ctx) * 38 * DEG);
  },

  /** Direção olhando a tela: alterna "para a frente e para a crista" com "para a frente e para a base". */
  direcaoTela(ctx) {
    if (ctx.st.phase !== 'face' && ctx.st.phase !== 'drop') return;
    screenThumbTo(ctx, wave2(ctx) * 38 * DEG);
  },

  /** Borda: arrasta para o lado que gira a prancha na direção do rumo desejado; no rumo, volta ao centro. */
  borda(ctx) {
    if (ctx.st.phase !== 'face' && ctx.st.phase !== 'drop') return;
    bordaTo(ctx, wave2(ctx) * 38 * DEG, 5 * DEG);
  },

  /** Um toque: segura até chegar perto do topo; solta até a descida acabar (chegou embaixo ou parou de descer). */
  umtoque(ctx) {
    const st = ctx.st, m = ctx.mem;
    if (st.phase !== 'face' && st.phase !== 'drop') { if (ctx.hand.has(1) && st.phase !== 'air') ctx.hand.up(1); return; }
    if (m.since == null) m.since = 9;
    m.since += 1 / 60;
    if (ctx.hand.has(1)) {
      if (st.u > 0.66) { ctx.hand.up(1); m.since = 0; }
    } else if (st.u < 0.34 || (m.since > 0.5 && st.vu > -0.25)) ctx.hand.down(1, ctx.cx, ctx.cy);
  },
};

/**
 * Polegar "de olho": alterna sempre entre as mesmas duas direções DA TELA — onde a crista e a base aparecem
 * com o surfista no meio da face —, como quem olha a onda e não faz conta. A câmera `cam` pode girar os
 * eixos à vontade por baixo; o polegar não acompanha.
 */
function eyePlayer(cam) {
  const r = cam(0, { u: 0.5 }), ref = { line: { x: r.line.x, y: r.line.y }, up: { x: r.up.x, y: r.up.y } };
  return (ctx) => {
    if (ctx.st.phase !== 'face' && ctx.st.phase !== 'drop') return;
    const real = ctx.axes;
    ctx.axes = () => ref;
    try { screenThumbTo(ctx, wave2(ctx) * 38 * DEG); } finally { ctx.axes = real; }
  };
}

// ───────────────────────── aéreos ─────────────────────────

/**
 * Tempo, desde a decolagem, que o polegar do roteiro espera antes de puxar o flip: a física só aceita o
 * gesto que nasce no ar (K.FLIP_ARM; 0 se a constante não existir). `pull` = duração do puxão, em s.
 */
const flipWait = (K) => (K && K.FLIP_ARM > 0 ? K.FLIP_ARM : 0);
const FLIP_PULL = 0.1;
/** Quanto o segundo dedo fica na tela no gesto do flip, em s (um aperto, não um agarrão até o chão). */
const FLIP_HOLD2 = 0.3;

/**
 * Quando o SEGUNDO DEDO encosta, em segundos desde a decolagem, em cada jeito de fazer o flip:
 *   'junto'  (padrão) no instante em que o polegar começa a puxar;
 *   'antes'  logo depois de sair do lábio, antes do puxão;
 *   'depois' o polegar chega embaixo primeiro e o segundo dedo encosta 80 ms depois;
 *   'nunca'  não encosta (o puxão sozinho: só é flip se o salto saiu carregado).
 */
function secondAt(o, K) {
  const wait = o.wait == null ? flipWait(K) : o.wait, pull = o.pull || FLIP_PULL;
  switch (o.second || 'junto') {
    case 'antes': return 0.02;
    case 'depois': return wait + pull + 0.08;
    case 'nunca': return Infinity;
    default: return wait;
  }
}

/**
 * No ar. `ctx.mem.flip` = { wait, pull, second, hold2 } ajusta o gesto do flip (tempos em s).
 *   'flip'  o gesto do backflip com dois dedos: segundo dedo na tela (por `hold2` segundos) + polegar um raio
 *           para baixo (para a borda de baixo do aparelho) em ~100 ms, depois de a física aceitar o gesto.
 *   'puxa'  o mesmo puxão do polegar, sem segundo dedo nenhum. Só é flip se o salto saiu carregado.
 *   'puxa-cima' o puxão para CIMA (quem liga "inverter vertical" e acha que o flip inverte junto: não inverte).
 *   'sacode' polegar para todo lado dentro do raio, sem segundo dedo (quem se assusta no ar).
 *   'giro' arrasta de lado; 'giro-solta' arrasta e solta a tempo; 'grab' encosta o 2º dedo e não puxa;
 *   'grab-giro' 2º dedo + arrasto de lado. Qualquer outra coisa: não faz nada no ar.
 * O dedo nunca sai da tela: perto da borda ele para a 4 px dela, como um dedo de verdade.
 */
function airMove(ctx, what) {
  const m = ctx.mem, st = ctx.st;
  if (st.phase !== 'air') { m.air = null; if (ctx.hand.has(2) && !m.hold2) ctx.hand.up(2); return false; }
  if (!m.air) {
    const f = ctx.input.debug().fingers.find((g) => g.id === 1);
    m.air = { x: f ? f.x : ctx.cx, y: f ? f.y : ctx.cy, n: 0, t0: ctx.t, seed: 7, two: null };
    if (!f && what !== 'nada-solto') ctx.hand.down(1, ctx.cx, ctx.cy);
    if (m.hold2) { m.hold2 = false; if (what !== 'grab' && what !== 'grab-giro' && ctx.hand.has(2)) ctx.hand.up(2); }   // segundo dedo que vinha da face: solta ao sair do lábio
    // O gesto começa no quadro seguinte: quem vê a prancha sair do lábio ainda não mexeu o dedo, e o
    // gerenciador recentra o gesto na primeira leitura depois da decolagem.
    return true;
  }
  const k = Math.min(1, ++m.air.n / 6), since = ctx.t - m.air.t0;
  const go = (x, y) => ctx.hand.move(1, Math.max(4, Math.min(ctx.W - 4, x)), Math.max(4, Math.min(ctx.H - 4, y)));
  if (what === 'flip' || what === 'puxa' || what === 'puxa-cima') {
    const o = m.flip || {}, wait = o.wait == null ? flipWait(ctx.K) : o.wait, pull = o.pull || FLIP_PULL;
    const e = since - wait;
    go(m.air.x, m.air.y + (what === 'puxa-cima' ? -1 : 1) * (e <= 0 ? 0 : Math.min(1, (e + 1 / 60) / pull)) * ctx.R);
    if (what === 'flip') {
      if (m.air.two == null && since + 1e-9 >= secondAt(o, ctx.K)) { ctx.hand.down(2, ctx.x2, ctx.y2); m.air.two = since; }
      else if (m.air.two != null && ctx.hand.has(2) && since - m.air.two >= (o.hold2 || FLIP_HOLD2)) ctx.hand.up(2);
    }
  }
  else if (what === 'sacode') {
    const r = () => { m.air.seed = (Math.imul(m.air.seed, 1664525) + 1013904223) >>> 0; return m.air.seed / 4294967296; };
    go(m.air.x + (2 * r() - 1) * 1.2 * ctx.R, m.air.y + (2 * r() - 1) * 1.2 * ctx.R);
  }
  else if (what === 'giro') go(m.air.x + ctx.side * k * ctx.R, m.air.y);
  else if (what === 'giro-solta') { if (m.air.n < 22) go(m.air.x + ctx.side * k * ctx.R, m.air.y); else if (ctx.hand.has(1)) ctx.hand.up(1); }
  else if (what === 'grab') { if (!ctx.hand.has(2)) ctx.hand.down(2, ctx.x2, ctx.y2); }
  else if (what === 'grab-giro') { if (!ctx.hand.has(2)) ctx.hand.down(2, ctx.x2, ctx.y2); go(m.air.x + ctx.side * k * ctx.R, m.air.y); }
  return true;
}

/**
 * Bomba por `t0` segundos, sobe para o lábio e decola; no ar faz `what`. Depois de pousar levanta o dedo,
 * bomba por mais `rest` segundos e tenta de novo — como uma pessoa faria. (Ficar apontando para cima no
 * lábio sem velocidade trava e derruba, em qualquer esquema.)
 * `scheme` = 'direcao' | 'borda' | 'umtoque' | 'direcaoTela' (Direção olhando a câmera de ctx.axes).
 * `o.takeoff` = como decola:
 *   'um'        só o dedo de direção, subindo a `o.climb` graus da linha (padrão 66). Com assistência a física
 *               exige subida em diagonal, sustentada e com velocidade; no Borda isso não existe (o comando do
 *               Borda aponta 90° à frente do bico), então o voo de um dedo do Borda só sai sem assistência.
 *   'carregado' (padrão) o salto carregado: o segundo dedo encosta na subida (u > o.chargeU, padrão 0,5) e
 *               solta chegando ao lábio (u > o.releaseU, padrão 0,86). Decola sempre, nos três esquemas, e
 *               deixa o flip armado para o polegar sozinho.
 *   'dois'      o segundo dedo encosta na subida e fica até sair do lábio.
 * `o.flip` = { wait, pull, second, hold2 } do gesto do flip (ver airMove).
 * `o.tapBefore` = com takeoff 'um': o segundo dedo dá um aperto de 0,25 s na face, `tapBefore` segundos antes
 *            de o roteiro começar a subir para o lábio (agachar na face sem ser salto).
 */
function aerialist(scheme, what, o = {}) {
  const t0 = o.t0 == null ? 5 : o.t0, rest = o.rest == null ? 2.5 : o.rest, flip = o.flip || null;
  const takeoff = o.takeoff || 'carregado', climb = (o.climb == null ? 66 : o.climb) * DEG;
  const chargeU = o.chargeU == null ? 0.5 : o.chargeU, releaseU = o.releaseU == null ? 0.86 : o.releaseU;
  return (ctx) => {
    const st = ctx.st, m = ctx.mem;
    if (flip) m.flip = flip;
    if (airMove(ctx, what)) { m.flew = true; return; }
    if (st.phase !== 'face' && st.phase !== 'drop') return;
    if (m.flew) {                                             // acabou de pousar
      m.flew = false; m.go = null; m.next = ctx.t + rest; m.dir = null; m.ang = null; m.scr = null; m.since = null; m.sprung = false; m.hold2 = false; m.tap = null;
      if (ctx.hand.has(1)) ctx.hand.up(1);
      if (ctx.hand.has(2)) ctx.hand.up(2);
      return;
    }
    if (m.go == null && ctx.t >= (m.next || t0) && st.u < 0.4 && !(o.tapBefore != null && takeoff === 'um' && (m.tap == null || ctx.t - m.tap < o.tapBefore))) {
      m.go = 1;
      if (scheme === 'umtoque' && ctx.hand.has(1)) { ctx.hand.up(1); return; }   // toque novo para subir
    }
    if (o.tapBefore != null && takeoff === 'um') {
      if (m.tap == null && !m.go && ctx.t >= (m.next || t0) - o.tapBefore) { ctx.hand.down(2, ctx.x2, ctx.y2); m.tap = ctx.t; }
      else if (m.tap != null && ctx.hand.has(2) && ctx.t - m.tap >= 0.25) ctx.hand.up(2);
    }
    if (!m.go) return players[scheme](ctx);
    if (takeoff !== 'um' && !m.sprung) {
      if (!ctx.hand.has(2)) { if (st.u > chargeU) { ctx.hand.down(2, ctx.x2, ctx.y2); m.hold2 = true; } }
      else if (takeoff === 'carregado' && st.u > releaseU) { ctx.hand.up(2); m.hold2 = false; m.sprung = true; }
    }
    if (scheme === 'direcao') thumbTo(ctx, climb);
    else if (scheme === 'direcaoTela') screenThumbTo(ctx, climb);
    else if (scheme === 'umtoque') { if (!ctx.hand.has(1)) ctx.hand.down(1, ctx.cx, ctx.cy); }
    else bordaTo(ctx, climb, 4 * DEG);
  };
}

/**
 * A batida que virou decolagem (Direção): o segundo dedo encosta na subida (`style` 'carregado' = solta chegando
 * ao lábio; 'segurado' = fica) e, `lead` segundos antes de a prancha chegar ao lábio, o polegar vira de "para
 * cima" para "para baixo" (um raio abaixo do centro, em `dur` s) e fica lá — o gesto de sempre de quem quer
 * bater no lábio e voltar. Com o segundo dedo a prancha decola assim mesmo. `log.flicks` conta as viradas e
 * `log.flown` as que terminaram em voo.
 */
function lateTopTurn(lead, style = 'carregado', log = { flicks: 0, flown: 0 }, dur = 0.15) {
  return (ctx) => {
    const st = ctx.st, m = ctx.mem;
    const f = ctx.input.debug().fingers.find((g) => g.id === 1);
    if (m.flick != null && f) { const k = Math.min(1, (ctx.t - m.flick) / dur); ctx.hand.move(1, m.fx, m.fy0 + k * (m.fy1 - m.fy0)); }
    if (st.phase === 'air') { if (!m.flew && m.flick != null) log.flown++; m.flew = true; return; }
    if (st.phase !== 'face' && st.phase !== 'drop') return;
    const again = (wait) => { m.go = null; m.next = ctx.t + wait; m.dir = null; m.ang = null; m.flick = null; m.sprung = false; ctx.hand.upAll(); };
    if (m.flew) { m.flew = false; again(2.5); return; }
    if (m.flick != null) { if (ctx.t - m.flick > 1.2) again(2); return; }       // não decolou: foi só uma batida
    if (m.go == null && ctx.t >= (m.next || 5) && st.u < 0.4) m.go = 1;
    if (!m.go) return players.direcao(ctx);
    if (!m.sprung) {
      if (!ctx.hand.has(2)) { if (st.u > 0.5) ctx.hand.down(2, ctx.x2, ctx.y2); }
      else if (style === 'carregado' && st.u > 0.86) { ctx.hand.up(2); m.sprung = true; }
    }
    if (st.lipIn < lead && f) { m.flick = ctx.t; m.fx = f.x; m.fy0 = f.y; m.fy1 = f.y0 + ctx.R; log.flicks++; return; }
    thumbTo(ctx, 66 * DEG);
  };
}

/**
 * Atraso do comando ideal do oráculo: o instante em que o gesto do roteiro fica completo (polegar embaixo
 * e segundo dedo na tela, o que vier por último), com folga.
 */
function oracleDelay(K, o = {}) {
  const done = (o.wait == null ? flipWait(K) : o.wait) + (o.pull || FLIP_PULL), two = secondAt(o, K);
  return Math.max(done, Number.isFinite(two) ? two : 0) + 0.05;
}

/** Toques ao acaso (para o teste de que apertar sem critério não compensa). */
function masher(seed = 5) {
  let s = seed >>> 0;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  return (ctx) => {
    if (r() < 0.045) { if (ctx.hand.has(1)) ctx.hand.up(1); else ctx.hand.down(1, W * (0.2 + 0.6 * r()), H * (0.4 + 0.5 * r())); }
    else if (ctx.hand.has(1) && r() < 0.3) ctx.hand.move(1, W * (0.2 + 0.6 * r()), H * (0.4 + 0.5 * r()));
    if (r() < 0.02) { if (ctx.hand.has(2)) ctx.hand.up(2); else ctx.hand.down(2, W * r(), H * (0.4 + 0.5 * r())); }
  };
}

module.exports = {
  surf, bench, players, aerialist, lateTopTurn, airMove, flights, oracleFlip, oracleDelay, flipWait, secondAt, masher, thumbTo, screenThumbTo, bordaTo, wave2, wrap,
  axesOf, portraitAxes, swingAxes, eyePlayer, CAMERAS, DEG, W, H, FLIP_PULL, FLIP_HOLD2, load,
};
