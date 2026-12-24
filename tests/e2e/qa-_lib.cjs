// QA do MARÉ ALTA — utilidades comuns dos testes tests/e2e/qa-*.cjs.
//
// Tudo aqui roda em Chromium headless (Playwright) com toque e tamanho de tela EMULADOS e GL por software.
// Não é aparelho físico, não é Safari, não é WebKit. Os testes medem regras e estados do jogo, não sensação.
//
// Uso nos testes:
//   const qa = require('./qa-_lib.cjs');
//   const t = qa.suite('nome');                      // coletor de verificações
//   const s = await qa.open({ viewport, device, userAgent, storage, coach });
//   await s.tapK('surfar'); await s.until((g) => g.state === 'surf');
//   t.check(cond, 'rótulo', { bug: 'QA-07', detail: '...' });
//   await s.close(); t.finish();                     // imprime o resumo e sai com código ≠ 0 se houve falha
const { chromium, devices } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const PORT = +(process.argv.slice(2).find((a) => /^\d{4,5}$/.test(a)) || process.env.QA_PORT || 5192);
const BASE = `http://localhost:${PORT}/`;
const ROOT = path.resolve(__dirname, '..', '..');
const SHOTS = path.join(ROOT, 'docs', 'capturas');
const KEY = 'mare-alta:v3';
const FLAGS = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')));

/** Ruído conhecido do GL por software do Chromium headless: não é do jogo. */
const NOISE = [/GL Driver Message/i, /GPU stall due to ReadPixels/i, /WebGL.*software/i, /Automatic fallback to software WebGL/i];

/**
 * Abre a página real do jogo.
 * @param {object} [o]
 * @param {{width:number,height:number}} [o.viewport] padrão 844×390 (telefone deitado)
 * @param {string} [o.device] nome de um descritor do Playwright (ex.: 'iPhone 13'); vence `viewport`
 * @param {string} [o.userAgent] agente de usuário (navegador interno)
 * @param {object|string|null} [o.storage] valor inicial de localStorage['mare-alta:v3'] (objeto → JSON; string → cru)
 * @param {string} [o.initScript] código extra injetado antes do jogo carregar
 * @param {boolean} [o.coach] false = marca o treinador da primeira onda como já visto depois de abrir
 * @param {boolean} [o.touch] padrão true
 * @param {number} [o.dpr] densidade (padrão 1: o GL por software é lento)
 * @param {'abertura'|'inicio'} [o.at] onde parar (padrão 'inicio', entrando por toque real em "abrir")
 */
async function open(o = {}) {
  const browser = o.browser || await chromium.launch();
  let ctxOpts;
  if (o.device) {
    const d = devices[o.device];
    if (!d) throw new Error(`descritor desconhecido: ${o.device}`);
    ctxOpts = { ...d, deviceScaleFactor: o.dpr ?? 1 };
    if (o.viewport) ctxOpts.viewport = o.viewport;
  } else {
    ctxOpts = { viewport: o.viewport || { width: 844, height: 390 }, deviceScaleFactor: o.dpr ?? 1, hasTouch: o.touch !== false, isMobile: o.touch !== false };
  }
  if (o.userAgent) ctxOpts.userAgent = o.userAgent;
  if (o.timezoneId) ctxOpts.timezoneId = o.timezoneId;
  const ctx = await browser.newContext(ctxOpts);
  if (o.storage !== undefined) {
    const raw = o.storage === null ? null : typeof o.storage === 'string' ? o.storage : JSON.stringify(o.storage);
    await ctx.addInitScript(([k, v]) => { try { if (!sessionStorage.getItem('__qa_seeded')) { sessionStorage.setItem('__qa_seeded', '1'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } } catch { /* sem storage */ } }, [KEY, raw]);
  }
  if (o.initScript) await ctx.addInitScript(o.initScript);
  const page = await ctx.newPage();
  const s = new Session(browser, ctx, page, o);
  await s.load(o.at || 'inicio');
  return s;
}

class Session {
  constructor(browser, ctx, page, o) {
    this.browser = browser; this.ctx = ctx; this.page = page; this.o = o;
    this.errors = []; this.warnings = []; this.requests = []; this.noise = 0;
    this.viewport = page.viewportSize();
    page.on('pageerror', (e) => this.errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      const type = m.type(); if (type !== 'error' && type !== 'warning') return;
      const text = m.text();
      if (NOISE.some((r) => r.test(text))) { this.noise++; return; }
      (type === 'error' ? this.errors : this.warnings).push(`console.${type}: ${text.slice(0, 240)}`);
    });
    page.on('requestfailed', (r) => this.errors.push(`requisição falhou: ${r.url()}`));
    page.on('response', (r) => { if (r.status() >= 400) this.errors.push(`HTTP ${r.status()}: ${r.url()}`); });
    page.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) this.requests.push(u); });
  }

  async load(at = 'inicio') {
    const { page } = this;
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForFunction(() => window.__game && window.__game.state === 'abertura', null, { timeout: 90000 });
    this.cdp = await this.ctx.newCDPSession(page);
    if (at === 'abertura') return;
    await this.tapK('abrir');
    await this.until((g) => g.state === 'inicio');
    if (this.o.coach === false) await page.evaluate(() => { window.__game.profile.seen.coach = true; });
  }

  /** Recarrega a página (mesmo contexto: o localStorage fica). */
  async reload(at = 'inicio') {
    await this.page.reload({ waitUntil: 'domcontentloaded' });
    await this.page.waitForFunction(() => window.__game && window.__game.state === 'abertura', null, { timeout: 90000 });
    this.cdp = await this.ctx.newCDPSession(this.page);
    if (at === 'abertura') return;
    await this.tapK('abrir');
    await this.until((g) => g.state === 'inicio');
    if (this.o.coach === false) await this.page.evaluate(() => { window.__game.profile.seen.coach = true; });
  }

  // ───────────── leitura ─────────────
  dbg() { return this.page.evaluate(() => window.__game.debug()); }
  ev(fn, arg) { return this.page.evaluate(fn, arg); }
  state() { return this.page.evaluate(() => window.__game.state); }
  until(fn, timeout = 30000, arg) { return this.page.waitForFunction(`(${fn.toString()})(window.__game, ${JSON.stringify(arg ?? null)})`, null, { timeout }); }
  sleep(ms) { return this.page.waitForTimeout(ms); }
  /** Texto visível da interface (telas, HUD, sobreposições, avisos). */
  text() { return this.page.evaluate(() => { const ui = document.getElementById('ui'); return ui ? ui.innerText : ''; }); }
  /** Chaves data-k dos botões visíveis agora. */
  keys() { return this.page.evaluate(() => [...document.querySelectorAll('#ui [data-k]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]')).map((e) => e.dataset.k)); }
  storage() { return this.page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return '__invalido__'; } }, KEY); }

  // ───────────── toque real ─────────────
  /** Toques crus por CDP (eventos confiáveis). pts: [[x, y, id?], ...] */
  touch(type, pts = []) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p[0]), y: Math.round(p[1]), id: p[2] ?? i + 1 })) });
  }
  async tapXY(x, y, hold = 0) { await this.touch('touchStart', [[x, y]]); if (hold) await this.sleep(hold); await this.touch('touchEnd', []); }

  /**
   * Toque real no botão `[data-k="k"]` visível. Espera a tela armar (a interface ignora o gesto que começa
   * antes) e confere se o botão está de fato sob o dedo. Devolve false se não achou o botão.
   */
  async tapK(k, { timeout = 8000, scroll = true } = {}) {
    const sel = `#ui [data-k="${k}"]`;
    const t0 = Date.now();
    let box = null;
    while (Date.now() - t0 < timeout) {
      box = await this.page.evaluate(([sel, scroll]) => {
        const ui = document.getElementById('ui');
        if (ui.dataset.armando) return null;
        const els = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !e.closest('[inert]') && getComputedStyle(e).visibility !== 'hidden');
        const el = els[0];
        if (!el) return null;
        if (scroll) el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        return { x, y, w: r.width, h: r.height, hit: !!hit && (hit === el || el.contains(hit)), disabled: el.disabled || el.getAttribute('aria-disabled') === 'true' };
      }, [sel, scroll]);
      if (box && box.hit) break;
      await this.sleep(60);
    }
    if (!box || !box.hit) return false;
    await this.sleep(230);                       // ARM_MS = 160 ms: só vale o gesto que começa depois
    await this.touch('touchStart', [[box.x, box.y]]);
    await this.sleep(30);
    await this.touch('touchEnd', []);
    await this.sleep(40);
    return true;
  }

  /** Toque real em `k` e espera o predicado; tenta de novo se a tela ainda não tinha armado. */
  async go(k, pred, { tries = 3, timeout = 25000, arg } = {}) {
    const holds = () => this.page.evaluate(`(${pred.toString()})(window.__game, ${JSON.stringify(arg ?? null)})`).catch(() => false);
    let last = null;
    for (let i = 0; i < tries; i++) {
      const ok = await this.tapK(k);
      if (!ok) {
        if (await holds()) return true;
        last = new Error(`botão "${k}" não está visível/tocável (estado ${await this.state()}; botões: ${(await this.keys()).join(', ')})`);
        await this.sleep(300); continue;
      }
      try { await this.until(pred, timeout, arg); return true; } catch (e) {
        if (await holds()) return true;
        last = new Error(`toque em "${k}" não levou ao estado esperado em ${timeout / 1000} s (estado ${await this.state()})`);
      }
    }
    throw last;
  }

  // ───────────── simulação ─────────────
  /** Liga um robô da simulação no lugar do toque (game.autopilot). nome nulo desliga. */
  bot(name, opts) {
    return this.page.evaluate(([name, opts]) => {
      const g = window.__game;
      if (!name) { g.autopilot = null; return; }
      const f = g.bots(name, opts || undefined);
      g.autopilot = (st, ride) => f(st, ride);
    }, [name, opts || null]);
  }
  /** Adianta a simulação até a onda ao vivo terminar e a tela de resultado abrir (ou `max` segundos de onda). */
  async finishWave(max = 80) {
    await this.page.evaluate((max) => { const g = window.__game; for (let i = 0; i < max * 2 && g.state === 'surf' && !g.count; i++) g.advance(60); }, max);
    return this.state();
  }
  /** Adianta n passos (120 = 1 s de onda). */
  advance(n) { return this.page.evaluate((n) => { window.__game.advance(n); }, n); }
  wave() {
    return this.page.evaluate(() => {
      const g = window.__game, r = g.run; if (!r) return null;
      const s = r.ride.state, sc = r.ride.score || {};
      return { kind: r.kind, t: s.t, phase: s.phase, done: r.ride.done, u: s.u, sPos: s.s, speed: s.speed, points: sc.points || 0, pending: sc.pending || 0, nota: sc.nota || 0, tricks: (sc.tricks || []).length, beach: r.meta.beachId, side: r.meta.side, seed: r.meta.seed, cond: r.meta.cond, board: r.meta.boardId, diff: r.meta.difficulty };
    });
  }
  result() { return this.page.evaluate(() => { const d = window.__game._resultData; return d ? JSON.parse(JSON.stringify(d)) : null; }); }

  /** Esconde/mostra a página como o navegador faz ao ir para o segundo plano (o headless não muda sozinho). */
  visibility(hidden) {
    return this.page.evaluate((hidden) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  }

  async shot(name) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const file = path.join(SHOTS, `qa-${name}.png`);
    await this.page.screenshot({ path: file });
    return file;
  }

  /** Erros e avisos acumulados desde a última chamada. */
  drain() { const e = this.errors.splice(0), w = this.warnings.splice(0); return { errors: e, warnings: w }; }

  async close() { try { await this.ctx.close(); } catch { /* já fechou */ } if (!this.o.browser) { try { await this.browser.close(); } catch { /* já fechou */ } } }
}

// ───────────── coletor de verificações ─────────────

function suite(name) {
  const rows = [];
  const t0 = Date.now();
  const verbose = FLAGS.has('--verboso');
  return {
    name, rows,
    /** @param {boolean} pass @param {string} label @param {{bug?:string, detail?:string, info?:boolean}} [o] */
    check(pass, label, o = {}) {
      rows.push({ pass: !!pass, label, bug: o.bug || null, detail: o.detail || '' });
      if (!pass) console.log(` FALHA ${o.bug ? `[${o.bug}] ` : ''}${label}${o.detail ? `\n        ${String(o.detail).split('\n').slice(0, 6).join('\n        ')}` : ''}`);
      else if (verbose) console.log(`  ok   ${label}${o.detail ? ` — ${o.detail}` : ''}`);
      return !!pass;
    },
    /** Registro informativo (não conta como verificação). */
    note(text) { console.log(`  nota ${text}`); },
    /** Envolve um bloco: exceção vira falha, e o teste segue. */
    async step(label, fn) {
      try { await fn(); } catch (e) { rows.push({ pass: false, label: `${label}: exceção`, bug: null, detail: e.message }); console.log(` FALHA ${label}: exceção — ${String(e.message).split('\n').slice(0, 4).join(' | ')}`); }
    },
    finish() {
      const fails = rows.filter((r) => !r.pass);
      const bugs = [...new Set(fails.map((r) => r.bug).filter(Boolean))];
      console.log(`${fails.length ? 'FALHOU' : 'ok    '} ${name}: ${rows.length - fails.length}/${rows.length} verificações em ${((Date.now() - t0) / 1000).toFixed(0)} s${bugs.length ? ` — bugs: ${bugs.join(', ')}` : ''} (Chromium headless, toque e tela emulados; não é aparelho físico)`);
      process.exit(fails.length ? 1 : 0);
    },
  };
}

/** PRNG determinístico para os testes (mulberry32). */
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const BEACH_IDS = ['cacimba', 'boldro', 'bode', 'conceicao', 'maresias', 'itamambuca', 'camburi', 'felix', 'praia-grande', 'arpoador', 'prainha', 'grumari', 'macumba', 'itauna'];

module.exports = { open, suite, rng, devices, chromium, PORT, BASE, ROOT, SHOTS, KEY, FLAGS, BEACH_IDS };
