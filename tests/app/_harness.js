// Jogo sem navegador: o Game de verdade (src/app/game.js) com render, áudio, controles e interface de
// mentira que só anotam o que receberam. Serve para testar em Node o que antes só o navegador mostrava:
// progressão, modos, lições, pausa, textos que o app manda para a interface.
import { storage } from '../../src/core/storage.js';
import { Profile } from '../../src/app/profile.js';
import { Game } from '../../src/app/game.js';
import { makeBot } from '../../src/sim/bots.js';

export const KEY = 'mare-alta:v3';

/**
 * localStorage de mentira. `value`: texto cru já salvo, objeto (vira JSON) ou undefined (vazio).
 * `full`: setItem lança QuotaExceededError (armazenamento cheio).
 */
export function fakeStorage(value, { full = false } = {}) {
  const data = new Map();
  if (value !== undefined) data.set(KEY, typeof value === 'string' ? value : JSON.stringify(value));
  return {
    data, writes: 0,
    getItem(k) { return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { if (full) { const e = new Error('cheio'); e.name = 'QuotaExceededError'; throw e; } this.writes++; data.set(k, String(v)); },
    removeItem(k) { data.delete(k); },
  };
}

/** Troca o localStorage global e faz o módulo de armazenamento ler de novo. `ls` nulo = navegador sem localStorage. */
export function installStorage(ls) {
  Object.defineProperty(globalThis, 'localStorage', { value: ls || undefined, configurable: true, writable: true });
  storage.reload();
  return ls;
}

/** localStorage cujo acesso lança (Safari com cookies bloqueados, webview restrito). */
export function installThrowingStorage() {
  Object.defineProperty(globalThis, 'localStorage', { get() { const e = new Error('acesso negado'); e.name = 'SecurityError'; throw e; }, configurable: true });
  storage.reload();
}

/** Monta o jogo com o que estiver no localStorage instalado. Devolve o jogo e tudo o que os módulos de mentira anotaram. */
/**
 * @param {object} [o] @param {boolean} [o.start]
 * @param {number} [o.seed] semente da sessão: fixa por padrão, para as ondas sorteadas serem as mesmas em toda execução do teste
 */
export function makeGame({ start = true, seed = 20261224 } = {}) {
  const log = { camera: [], updates: [], toasts: [], hud: [], shows: [], overlays: [], audio: [], rafs: 0, cancels: 0 };
  globalThis.requestAnimationFrame = () => { log.rafs++; return log.rafs; };
  globalThis.cancelAnimationFrame = () => { log.cancels++; };
  const nop = () => {};
  const view = {
    setBeach: nop, setRide: nop, onEvent: nop, resize: nop, setOptions: nop, nextReplayCamera: nop,
    setCamera(mode, opts) { log.camera.push({ mode, opts: opts || null }); },
    update(dt, raw) { log.updates.push({ dt, raw }); },
  };
  const audio = {
    unlock: nop, ui: nop, setScene: nop, startRide: nop, endRide: nop, onEvent: nop, frame: nop, setVolumes: nop,
    suspend(reason) { log.audio.push(`suspend:${reason}`); }, resume(reason) { log.audio.push(`resume:${reason}`); },
    music: { play: nop, list: () => [], pick: () => 'faixa' },
  };
  const intent = { steerX: 0, steerY: 0, action: false };
  const input = {
    handlers: {}, enabled: false, intentValue: intent, counts: { pause: 0, freeze: 0 },
    on(ev, fn) { this.handlers[ev] = fn; }, emit(ev) { if (this.handlers[ev]) this.handlers[ev](); },
    setEnabled(v) { this.enabled = v; }, reset: nop, setPauseButton: nop, updateSettings: nop,
    intent() { return this.enabled ? this.intentValue : { steerX: 0, steerY: 0, action: false }; },
  };
  const ui = {
    current: null, data: null, over: null, overData: null,
    show(name, data) { this.current = name; this.data = data; log.shows.push({ name, data }); },
    hide() { this.current = null; },
    overlay(name, data) { this.over = name || null; this.overData = data || null; log.overlays.push({ name: name || null, data: data || null, t: game && game.run ? game.run.ride.state.t : 0 }); },
    patch(data) { this.data = data; }, resize: nop,
    toast(text, kind) { log.toasts.push({ text, kind }); },
    hud: { frame: null, opts: null, pauseButton: null, show(o) { this.opts = o; }, hide: nop, update(f) { this.frame = f; }, onEvent(ev) { log.hud.push(ev); } },
    replay: { update: nop },
  };
  const profile = new Profile();
  let game = null;
  game = new Game({ view, audio, input, ui, profile, makeBot: null });
  game._sessionSeed = seed >>> 0;
  game.bots = makeBot;
  if (start) { game.start(); game.action('abrir'); }
  return { game, profile, view, audio, input, ui, log };
}

/** Liga um robô da simulação no lugar do toque (nulo: desliga; o "toque" passa a ser input.intentValue). */
export function bot(game, name, opts) {
  if (!name) { game.autopilot = null; return; }
  const f = makeBot(name, opts);
  game.autopilot = (st, ride) => f(st, ride);
}

/** Avança a onda em andamento até ela acabar (tela de resultado ou de bateria). Devolve os dados do resultado. */
export function ride(game, maxSeconds = 90) {
  for (let i = 0; i < maxSeconds && game.state === 'surf'; i++) game.advance(120);
  return game.state === 'resultado' ? game._resultData : null;
}

/** Uma onda inteira com o robô `name` (nulo = ninguém toca na tela) no contexto atual. */
export function wave(game, name, opts) {
  bot(game, name, opts);
  const r = ride(game);
  game.autopilot = null;
  return r;
}
