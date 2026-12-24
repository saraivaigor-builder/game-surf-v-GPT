// Gerenciador de entrada do MARÉ ALTA: toque, mouse, teclado e gamepad → Intent.
//
//   const input = new InputManager(surfaceEl, { getState, getSide, getAxes, settings, pauseButtonEl });
//   input.intent()                 // Intent atual, quantizado; chame a cada passo da simulação
//   input.on('pause' | 'freeze' | 'thaw' | 'layout' | 'firstTouch' | 'gesture', cb)
//   input.setEnabled(bool); input.reset(); input.setScheme(id); input.updateSettings({...})
//   input.debug()
//
// Garantias (testadas em tests/e2e/input-*.cjs):
//  - 'pause' só sai de três lugares: toque que começa e termina no botão de pausa, Esc/P, Start.
//  - blur, focus, resize, orientationchange, touchcancel e visibilitychange nunca emitem 'pause'.
//  - O Intent muda no mesmo quadro do evento de toque: não há filtro nem suavização no dedo. (O que
//    acompanha devagar é só a leitura dos eixos da câmera, para a câmera não mexer na prancha.)
//  - steerX/steerY sempre em [−1, 1], múltiplos de 1/127, módulo ≤ 1.
import { Emitter } from './emitter.js';
import { makeIntent, neutral, quantize } from './intent.js';
import { DEFAULT_SETTINGS, SCHEMES, mergeSettings } from './settings.js';
import { TouchLayer, now } from './touch.js';
import { installGuards } from './guard.js';
import { PauseCommand } from './pause.js';
import { Lifecycle } from './lifecycle.js';
import { Keyboard } from './keyboard.js';
import { GamepadInput } from './gamepad.js';
import { TouchFeedback } from './feedback.js';
import { SCHEME_INFO, createScheme } from './schemes/index.js';
import { effectiveRadius } from './schemes/common.js';
import { copyAxes, detAxes, fixedAxes, followAxes, makeAxes, readAxes } from './axes.js';

export { DEFAULT_SETTINGS, SCHEMES, SCHEME_INFO };
export { makeIntent, packIntent, unpackIntent, quantize, STEER_STEPS } from './intent.js';

/** @typedef {import('./intent.js').Intent} Intent */

export class InputManager {
  /**
   * @param {HTMLElement} surface elemento dedicado ao jogo (o canvas ou um div vazio por cima dele).
   *        Não coloque menus dentro dele: tudo que nasce ali é gesto de jogo e nunca vira clique.
   * @param {object} [o]
   * @param {() => object|null} [o.getState] SurferState atual (ride.state) ou null fora da onda
   * @param {() => number} [o.getSide] sinal de +s na tela: +1 se descer a linha aparece indo para a
   *        direita, −1 para a esquerda. Com a câmera padrão é o `side` da onda. Sem isso, usa state.side.
   * @param {() => ({line:{x:number,y:number}, up:{x:number,y:number}}|null)} [o.getAxes] direção NA TELA
   *        (x para a direita, y para CIMA; qualquer comprimento) de "descer a linha" e de "subir a face"
   *        no ponto do surfista, com a câmera atual: exatamente o que view.faceAxesOnScreen() devolve.
   *        Pode devolver null (sem onda, câmera indefinida). É chamada no início de cada gesto e uma vez
   *        por intent() enquanto um dedo dirige; pode devolver sempre o mesmo objeto. Com ela o Direção
   *        (toque e mouse) leva o surfista para onde o polegar aponta com qualquer câmera. Sem ela, com
   *        null ou com eixos quase paralelos vale a câmera lateral dada por getSide().
   * @param {object} [o.settings] ver settings.js
   * @param {HTMLElement} [o.pauseButtonEl]
   * @param {boolean} [o.feedback] false = não cria a camada de retorno visual
   * @param {HTMLElement} [o.feedbackParent] onde pendurar a camada (padrão: document.body)
   * @param {number} [o.feedbackZIndex]
   */
  constructor(surface, o = {}) {
    if (!surface) throw new Error('InputManager: falta o elemento da superfície de jogo');
    this.surface = surface;
    const win = this._win = o.win || window;
    const doc = this._doc = o.doc || document;
    this._getState = typeof o.getState === 'function' ? o.getState : null;
    this._getSide = typeof o.getSide === 'function' ? o.getSide : null;
    this._getAxes = typeof o.getAxes === 'function' ? o.getAxes : null;
    this._cam = makeAxes();              // última leitura válida dos eixos da câmera
    this._axesT = 0;
    this.settings = mergeSettings(DEFAULT_SETTINGS, o.settings);
    this.enabled = true;
    this.frozen = false;
    this.counts = { pause: 0, freeze: 0, thaw: 0, layout: 0 };

    this._emitter = new Emitter();
    this._intent = makeIntent();
    this._raw = makeIntent();
    this._kb = { x: 0, y: 0, action: false };
    this._gp = { x: 0, y: 0, action: false };
    /** @type {import('./schemes/common.js').SchemeEnv} */
    this._env = { side: 1, now: 0, radius: 64, air: false, hand: 1 };
    this._air = false;
    this._firstTouch = false;
    this._scheme = createScheme(this.settings.scheme);
    this._measure();

    const activity = (device) => (kind) => this._activity(device, kind);
    this._pause = new PauseCommand((source) => this._emitPause(source), { win });
    this._touch = new TouchLayer(surface, {
      win,
      roleFor: (x, y, fingers, button) => this._roleFor(x, y, fingers, button),
      ignoreTarget: (t) => this._pause.owns(t),
      hooks: {
        down: (f) => {
          this._measure();
          const state = this._state(), env = this._stamp(state);
          this._seedAxes(f, state);
          this._scheme.down(f, this.settings, env);
        },
        move: (f) => this._scheme.move(f, this.settings, this._stamp()),
        up: (f, cancelled) => { if (this._scheme.up) this._scheme.up(f, this.settings, this._stamp(), cancelled); },
      },
      onActivity: (kind, device) => this._activity(device, kind),
      onChange: () => this._renderFeedback(),
    });
    this._guards = installGuards(surface, {
      win, doc,
      isEnabled: () => this.enabled,
      isPauseTarget: (t) => this._pause.owns(t),
      lastTouchEnd: () => Math.max(this._touch.lastEnd, this._pause.lastEnd),
    });
    this._keyboard = new Keyboard({ win, onPause: (s) => this._emitPause(s), isEnabled: () => this.enabled, onActivity: activity('keyboard') });
    this._gamepad = new GamepadInput({ win, onPause: (s) => this._emitPause(s), onActivity: activity('gamepad') });
    this._life = new Lifecycle({
      win, doc,
      onFreeze: (reason) => this._freeze(reason),
      onThaw: (reason) => this._thaw(reason),
      onLayout: (info) => this._layout(info),
      onBlur: () => { this._keyboard.clear(); this._touch.releaseMouse(); },
    });
    this.frozen = this._life.frozen;
    this._feedback = o.feedback === false ? null : new TouchFeedback({ doc, parent: o.feedbackParent, zIndex: o.feedbackZIndex });
    if (this._feedback) this._feedback.setVisible(this.settings.feedback);
    this._pause.attach(o.pauseButtonEl || null);
  }

  // ───────────────────────── API ─────────────────────────

  /**
   * Intent atual, já quantizado. Sem alocação: devolve sempre o mesmo objeto (ou preenche `out`).
   * Copie os campos se for guardar (replay).
   * @param {Intent} [out]
   * @returns {Intent}
   */
  intent(out = this._intent) {
    if (!this.enabled || this.frozen) return neutral(out);
    const state = this._getState ? this._getState() : null;
    const env = this._stamp(state);
    const air = !!state && state.phase === 'air';
    env.air = air;
    if (air !== this._air) {
      this._air = air;
      if (this.settings.airRecenter) {            // decolou ou pousou: o gesto recomeça do zero
        this._recenter(true, state);
        this._keyboard.markStale();
        this._gamepad.markStale();
      }
    }
    const fingers = this._touch.fingers;
    this._trackAxes(fingers, state, env, air);
    const raw = this._scheme.map(fingers, state, this.settings, env, this._raw);
    let x = raw.steerX, y = raw.steerY, action = raw.action;

    const kb = this._keyboard.read(env, this.settings, this._kb);
    const gp = this._gamepad.read(env, this.settings, this._gp);
    action = action || kb.action || gp.action;
    // Prioridade: dedo de direção na tela > teclado > gamepad > descanso do esquema.
    if (!this._steering(fingers)) {
      if (kb.x !== 0 || kb.y !== 0) { x = kb.x; y = kb.y; }
      else if (gp.x !== 0 || gp.y !== 0) { x = gp.x; y = gp.y; }
    }
    return quantize(out, x, y, action);
  }

  /** @returns {() => void} função que remove o ouvinte */
  on(type, cb) { return this._emitter.on(type, cb); }
  off(type, cb) { this._emitter.off(type, cb); }

  /**
   * Liga/desliga os comandos de jogo. Desligado: intent() é neutro e os cliques voltam a funcionar
   * nos menus. A pausa (botão, Esc/P, Start) continua sendo emitida: o app decide o que fazer.
   * Ao ligar, o gesto de cada dedo que já está na tela recomeça do ponto onde ele está.
   */
  setEnabled(v) {
    v = !!v;
    if (v === this.enabled) return;
    this.enabled = v;
    if (v) this._fresh(false);
    this._renderFeedback();
  }

  /**
   * Nova onda: zera centros flutuantes, memória de toque duplo e travas de decolagem/pouso.
   * Dedos na tela continuam valendo (recomeçar é imediato). Com `hard`, tudo o que está pressionado
   * é ignorado até o jogador mexer o dedo ou tocar de novo.
   */
  reset(hard = false) {
    this._fresh(hard);
    this._renderFeedback();
  }

  setScheme(id) {
    if (!SCHEMES.includes(id)) return false;
    if (id !== this.settings.scheme || this._scheme.id !== id) {
      this.settings.scheme = id;
      this._scheme = createScheme(id);
      for (const f of this._touch.fingers) { f.mode = ''; f.stale = false; }
      this._recenter(false, this._state());
    }
    this._renderFeedback();
    return true;
  }

  updateSettings(patch) {
    const next = mergeSettings(this.settings, patch);
    const scheme = next.scheme;
    next.scheme = this.settings.scheme;
    const axes = next.screenAxes !== this.settings.screenAxes;
    this.settings = next;
    this._measure();
    if (axes) this._recenter(false, this._state());   // muda o sentido do arrasto: o gesto recomeça
    if (scheme !== next.scheme) this.setScheme(scheme);
    if (this._feedback) this._feedback.setVisible(next.feedback);
    this._renderFeedback();
    return this.settings;
  }

  /** Troca o botão de pausa (se a UI recriar o HUD). */
  setPauseButton(el) { this._pause.attach(el || null); }

  /** Estado para a bancada e para os testes. Aloca: não chame no laço do jogo. */
  debug() {
    const i = this._intent;
    return {
      scheme: this.settings.scheme,
      enabled: this.enabled,
      frozen: this.frozen,
      side: this._stamp().side,
      hand: this._env.hand,
      screenAxes: !!this._getAxes && this.settings.screenAxes,
      radius: this._env.radius,
      air: this._air,
      intent: { steerX: i.steerX, steerY: i.steerY, action: i.action },
      fingers: this._touch.fingers.map((f) => ({
        id: f.id, touch: f.touch, role: f.role, x: f.x, y: f.y, x0: f.x0, y0: f.y0,
        mode: f.mode, dormant: f.dormant, stale: f.stale, axes: f.axes ? { ...f.axes } : null,
      })),
      keys: [...this._keyboard.down],
      gamepad: { connected: this._gamepad.connected, x: this._gamepad.x, y: this._gamepad.y, action: this._gamepad.action },
      pausePressed: this._pause.pressed,
      counts: { ...this.counts, ...this._touch.counts, ...this._guards.stats },
    };
  }

  destroy() {
    this._touch.destroy();
    this._guards.destroy();
    this._pause.detach();
    this._keyboard.destroy();
    this._gamepad.destroy();
    this._life.destroy();
    if (this._feedback) this._feedback.destroy();
    this._emitter.clear();
  }

  // ───────────────────────── interno ─────────────────────────

  _state() { return this._getState ? this._getState() : null; }

  /** Eixos da câmera agora → this._cam. false = sem getAxes, desligado, fora da onda ou eixos inválidos. */
  _sampleAxes(state) {
    if (!this._getAxes || !this.settings.screenAxes) return false;
    if (this._getState && !state) return false;
    return readAxes(this._getAxes(), this._cam);
  }

  /**
   * Início de gesto (toque, despertar, recentragem): o vetor do arrasto é zero, então os eixos do dedo
   * podem assumir a câmera de uma vez sem mexer no comando. No ar os eixos são fixos — horizontal =
   * giro, para baixo = flip — porque não há tempo de ler a câmera na janela do flip e ela se mexe no voo.
   */
  _seedAxes(f, state) {
    if (f.role !== 'steer') return;
    if (!this._getAxes || !this.settings.screenAxes) { f.axes = null; return; }
    const b = f.axes || (f.axes = makeAxes());
    const air = !!state && state.phase === 'air';
    if (!air && this._sampleAxes(state)) copyAxes(b, this._cam);
    else fixedAxes(this._env.side, b);
  }

  /**
   * Com o dedo na tela, os eixos do gesto acompanham a câmera devagar (settings.axesTau): a respiração
   * da câmera e a troca para a câmera do tubo não dão tranco na prancha. No ar não acompanham.
   */
  _trackAxes(fingers, state, env, air) {
    const dt = (env.now - this._axesT) / 1000;
    this._axesT = env.now;
    env.hand = env.side;
    if (!this._getAxes) return;
    let f = null;
    for (let i = 0; i < fingers.length && !f; i++) if (fingers[i].role === 'steer' && !fingers[i].dormant) f = fingers[i];
    if (!f || !this._sampleAxes(state)) return;
    env.hand = detAxes(this._cam) < 0 ? -1 : 1;
    if (air || !f.axes) return;
    const tau = this.settings.axesTau;
    followAxes(f.axes, this._cam, tau > 0 ? 1 - Math.exp(-(dt > 0.1 ? 0.1 : dt > 0 ? dt : 0) / tau) : 1);
  }

  /** Recentra todos os dedos e refaz os eixos de cada gesto. */
  _recenter(stale, state) {
    this._touch.recenter(stale);
    this._stamp(state);
    for (const f of this._touch.fingers) this._seedAxes(f, state);
  }

  _stamp(state) {
    const env = this._env;
    env.now = now();
    if (this._getSide) env.side = this._getSide() < 0 ? -1 : 1;
    else if (state) env.side = state.side < 0 ? -1 : 1;
    return env;
  }

  _measure() {
    const r = this.surface.getBoundingClientRect ? this.surface.getBoundingClientRect() : null;
    const w = (r && r.width) || this._win.innerWidth || 390;
    const h = (r && r.height) || this._win.innerHeight || 844;
    this._env.radius = effectiveRadius(this.settings, w, h);
  }

  _steering(fingers) {
    for (let i = 0; i < fingers.length; i++) if (fingers[i].role === 'steer' && !fingers[i].dormant) return true;
    return false;
  }

  _roleFor(x, y, fingers, button) {
    const has = (role) => fingers.some((f) => f.role === role);
    const take = (role) => (has(role) ? 'extra' : role);
    if (button === 0) return take('steer');          // mouse: esquerdo dirige, direito é ação
    if (button === 2) return take('action');
    if (this.settings.roles === 'lados') {
      const r = this.surface.getBoundingClientRect();
      const left = x < r.left + r.width / 2;
      return take(left === this.settings.leftHanded ? 'steer' : 'action');
    }
    return !has('steer') ? 'steer' : take('action');
  }

  _fresh(hard) {
    const state = this._getState ? this._getState() : null;
    this._air = !!state && state.phase === 'air';
    this._env.air = this._air;
    if (this._scheme.reset) this._scheme.reset();
    for (const f of this._touch.fingers) { f.stale = false; f.mode = ''; f.t0 = now(); }
    this._recenter(false, state);
    this._gamepad.clearStale();
    if (hard) { this._touch.setDormant(); this._keyboard.clear(); }
    else this._keyboard.clearStale();
  }

  _activity(device, kind) {
    if (kind === 'start' && !this._firstTouch) {
      this._firstTouch = true;
      this._emitter.emit('firstTouch', { device });
    }
    // 'gesture' marca os instantes que o WebKit aceita como ativação do usuário (fim do toque,
    // tecla, botão do mouse): é onde o áudio deve tentar destravar até conseguir.
    if (device === 'gamepad') return;
    if (kind === 'end' || device === 'keyboard' || device === 'mouse') this._emitter.emit('gesture', { device });
  }

  _emitPause(source) {
    this.counts.pause++;
    this._emitter.emit('pause', { source });
  }

  _freeze(reason) {
    this.frozen = true;
    this.counts.freeze++;
    this._touch.setDormant();          // o touchend pode nunca chegar: dedos só voltam se derem sinal de vida
    this._touch.releaseMouse();
    this._keyboard.clear();
    this._renderFeedback();
    this._emitter.emit('freeze', { reason });
  }

  _thaw(reason) {
    this.frozen = false;
    this.counts.thaw++;
    this._emitter.emit('thaw', { reason });
  }

  _layout(info) {
    this.counts.layout++;
    this._measure();
    // Só a rotação muda as coordenadas dos dedos. Um resize comum (barra de endereço, webview que
    // dispara resize à toa) não pode engolir movimento: o dedo segue comandando sem interrupção.
    if (info.rotated) this._touch.markRebase();
    this._emitter.emit('layout', info);
  }

  _renderFeedback() {
    if (!this._feedback) return;
    const show = this.enabled && !this.frozen && this.settings.feedback;
    this._feedback.render(show ? this._touch.fingers : NONE, this._scheme.feedback, this._env.radius);
  }
}

const NONE = [];
