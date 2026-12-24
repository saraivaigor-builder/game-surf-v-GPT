'use strict';
// Apoio dos testes de controles. Chromium headless com emulação de iPhone/iPad (hasTouch, isMobile)
// e multitoque real pela sessão CDP (Input.dispatchTouchEvent). NÃO é Safari nem aparelho físico.
//
// Semântica do CDP verificada neste ambiente:
//   touchStart [pontos]  → ids novos encostam          touchMove [pontos] → só os listados se movem
//   touchEnd   [pontos]  → os listados levantam; [] levanta todos
//   touchCancel []       → cancela todos (não aceita lista)
// O identificador do Touch na página é o próprio id passado ao CDP.
const { chromium, devices } = require('playwright');

const BASE = process.env.INPUT_BENCH || 'http://localhost:5182/dev/input.html';
const SCHEMES = ['direcao', 'borda', 'umtoque'];
const DEVICES = {
  'iPhone 15 retrato': devices['iPhone 15'],
  'iPhone 15 paisagem': devices['iPhone 15 landscape'],
  'iPhone SE retrato': devices['iPhone SE'],
  'iPad (gen 7) retrato': devices['iPad (gen 7)'],
  'iPad (gen 7) paisagem': devices['iPad (gen 7) landscape'],
};
const DEVICE_NAMES = Object.keys(DEVICES);
const STEP = 1 / 127;

let browserPromise = null;
function getBrowser() { return (browserPromise = browserPromise || chromium.launch()); }
async function closeBrowser() { if (browserPromise) { const b = await browserPromise; browserPromise = null; await b.close(); } }

class Touches {
  constructor(cdp) { this.cdp = cdp; this.points = new Map(); }
  _pt(id) { const p = this.points.get(id); return { id, x: p.x, y: p.y, radiusX: 11, radiusY: 11, force: 1 }; }
  _all() { return [...this.points.keys()].map((id) => this._pt(id)); }
  async down(id, x, y) {
    this.points.set(id, { x, y });
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: this._all() });
  }
  async move(id, x, y) {
    this.points.set(id, { x, y });
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [this._pt(id)] });
  }
  /** Move vários dedos no mesmo evento: { id: [x, y], ... } */
  async moveMany(map) {
    const pts = [];
    for (const k of Object.keys(map)) { const id = Number(k); this.points.set(id, { x: map[k][0], y: map[k][1] }); pts.push(this._pt(id)); }
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts });
  }
  async up(id) {
    const pt = this._pt(id);
    this.points.delete(id);
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [pt] });
  }
  async upAll() {
    this.points.clear();
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  async cancelAll() {
    this.points.clear();
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  }
  /** Arrasto em linha reta, em `steps` eventos. `gap` ms entre eventos (0 = flick). */
  async drag(id, x0, y0, x1, y1, steps = 8, gap = 0, page = null) {
    if (!this.points.has(id)) await this.down(id, x0, y0);
    for (let i = 1; i <= steps; i++) {
      await this.move(id, x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps);
      if (gap && page) await page.waitForTimeout(gap);
    }
  }
}

/**
 * Abre a bancada num contexto que emula o aparelho.
 * @param {string|object|null} deviceName chave de DEVICES, um descritor do Playwright ({ viewport, hasTouch,
 *        isMobile, deviceScaleFactor… }) para uma tela que não está na lista, ou null para desktop (sem toque)
 * @param {object} [params] parâmetros de URL da bancada
 */
async function openBench(deviceName, params = {}) {
  const browser = await getBrowser();
  let options = { viewport: { width: 1280, height: 720 } };
  if (deviceName) {
    const { defaultBrowserType, ...desc } = typeof deviceName === 'string' ? DEVICES[deviceName] : deviceName;   // descritor é de WebKit; roda em Chromium
    options = desc;
  }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const qs = new URLSearchParams(params).toString();
  await page.goto(`${BASE}${qs ? `?${qs}` : ''}`);
  await page.waitForFunction(() => !!window.__input);
  const cdp = await context.newCDPSession(page);
  const touch = new Touches(cdp);
  // touchcancel não é cancelável: o Chromium devolve o comando do CDP sem esperar a página tratar o
  // evento. Sem esta espera, a leitura seguinte às vezes chegava antes do touchcancel.
  const rawCancel = touch.cancelAll.bind(touch);
  touch.cancelAll = async () => {
    const seen = page.evaluate(() => new Promise((resolve) => {
      const done = () => { window.removeEventListener('touchcancel', done, true); setTimeout(resolve, 0); };
      window.addEventListener('touchcancel', done, true);
      setTimeout(done, 1500);
    }));
    await page.evaluate(() => 0);                            // o listener acima já está instalado
    await rawCancel();
    await seen;
  };
  const bench = {
    context, page, cdp, touch, errors,
    snap: () => page.evaluate(() => window.__input.snapshot()),
    size: () => page.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight })),
    pauseRect: () => page.evaluate(() => { const r = document.getElementById('pause').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }),
    /** Escreve no surfista de bancada (use com static=1). */
    setMock: (patch) => page.evaluate((p) => { Object.assign(window.__input.surfer, p); window.__input.syncFwd(); }, patch),
    wait: (ms) => page.waitForTimeout(ms),
    close: () => context.close(),
  };
  return bench;
}

/** Evento de toque sintético para UM dedo (o CDP só cancela todos de uma vez). */
async function syntheticTouch(page, type, changedIds, liveIds) {
  await page.evaluate(({ type, changedIds, liveIds }) => {
    const surface = document.getElementById('surface');
    const fingers = window.__input.manager.debug().fingers;
    const mk = (id) => {
      const f = fingers.find((x) => x.id === id) || { x: 50, y: 300 };
      return new Touch({ identifier: id, target: surface, clientX: f.x, clientY: f.y, pageX: f.x, pageY: f.y, screenX: f.x, screenY: f.y });
    };
    const live = liveIds.map(mk);
    surface.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: type !== 'touchcancel', changedTouches: changedIds.map(mk), touches: live, targetTouches: live }));
  }, { type, changedIds, liveIds });
}

const isQuantized = (v) => typeof v === 'number' && v >= -1 && v <= 1 && Math.abs(v * 127 - Math.round(v * 127)) < 1e-9;
function checkIntent(assert, it, label = '') {
  assert.ok(isQuantized(it.steerX), `${label} steerX fora da grade de 1/127: ${it.steerX}`);
  assert.ok(isQuantized(it.steerY), `${label} steerY fora da grade de 1/127: ${it.steerY}`);
  assert.ok(it.steerX * it.steerX + it.steerY * it.steerY <= 1 + 1e-9, `${label} módulo maior que 1`);
  assert.equal(typeof it.action, 'boolean', `${label} action não é booleano`);
}
const isNeutral = (it) => it.steerX === 0 && it.steerY === 0 && it.action === false;

/** Mesma conta do módulo, para conferir valores exatos nos testes. */
function expectedMagnitude(dist, radius, deadZone = 0.1, curve = 1.35) {
  const d = dist / radius;
  if (d <= deadZone) return 0;
  return Math.pow(Math.min(1, (d - deadZone) / (1 - deadZone)), curve);
}
const quant = (v) => (Math.round(Math.max(-1, Math.min(1, v)) * 127) || 0) / 127;

/** PRNG determinístico para as baterias aleatórias. */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

module.exports = { BASE, SCHEMES, DEVICES, DEVICE_NAMES, STEP, getBrowser, closeBrowser, openBench, syntheticTouch, isQuantized, checkIntent, isNeutral, expectedMagnitude, quant, rng, Touches };
